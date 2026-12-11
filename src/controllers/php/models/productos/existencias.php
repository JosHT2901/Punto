<?php

function Normalizar_Parametros_Filtros_Existencias(array $params = []): array
{
    if (isset($params['filtros']) && is_array($params['filtros'])) {
        $params = array_merge($params, $params['filtros']);
    }

    if (!isset($params['habilitado']) && isset($params['estado'])) {
        $estado = strtolower(trim((string) $params['estado']));
        if ($estado === 'activo' || $estado === '1') {
            $params['habilitado'] = 1;
        } elseif ($estado === 'inactivo' || $estado === '0') {
            $params['habilitado'] = 0;
        }
    }

    if (isset($params['existencias']) && is_array($params['existencias'])) {
        $params['existencias'] = (string) ($params['existencias'][0] ?? '');
    }

    if (isset($params['rango_precio']) && is_array($params['rango_precio'])) {
        $params['rango_precio'] = (string) ($params['rango_precio'][0] ?? '');
    }

    foreach (['categoria', 'marca'] as $campoMulti) {
        if (isset($params[$campoMulti])) {
            if (is_string($params[$campoMulti])) {
                $partes = array_filter(array_map('trim', explode(',', $params[$campoMulti])), static fn($v) => $v !== '');
                $params[$campoMulti] = array_values($partes);
            } elseif (!is_array($params[$campoMulti])) {
                $val = trim((string) $params[$campoMulti]);
                $params[$campoMulti] = $val !== '' ? [$val] : [];
            }
        }
    }

    $idSucursal = $params['sucursal_id'] ?? ($params['id_sucursal'] ?? ($_SESSION['id_sucursal'] ?? 0));
    if (is_array($idSucursal)) {
        $idSucursal = $idSucursal[0] ?? 0;
    }
    $idSucursalInt = (int) $idSucursal;
    $params['sucursal_id'] = $idSucursalInt > 0 ? (string) $idSucursalInt : '';
    $params['id_sucursal'] = $idSucursalInt;

    return $params;
}

function Formatear_Cantidad_Unidad_Existencia(float $cantidad, string $nombreUnidad): string
{
    $unidad = strtolower(trim($nombreUnidad) ?: 'pieza');
    $esEntero = abs($cantidad - round($cantidad)) < 0.0001;
    $numFmt = $esEntero
        ? (string) (int) round($cantidad)
        : rtrim(rtrim(number_format($cantidad, 4, '.', ''), '0'), '.');

    $esUno = $esEntero && (int) round($cantidad) === 1;
    $plural = ($esUno || str_ends_with($unidad, 's')) ? $unidad : "{$unidad}s";

    return "{$numFmt} {$plural}";
}

function Obtener_Productos_Vista_Existencias(PDO $pdo, array $params = []): array
{
    $params = Normalizar_Parametros_Filtros_Existencias($params);
    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $params);
    $idSucursal = (int) ($params['id_sucursal'] ?? 0);

    $joinsSql = implode("\n", [
        $ctx['joinsBase'],
        "LEFT JOIN producto_empaque_config pec ON pec.producto_id = p.ID",
        "LEFT JOIN producto_existencias pex ON pex.ID = (
            SELECT pex2.ID FROM producto_existencias pex2
            WHERE pex2.ID_Producto = p.ID AND pex2.Habilitado = 1
              " . ($idSucursal > 0 ? "AND pex2.ID_Sucursal = {$idSucursal}" : "") . "
            ORDER BY " . ($idSucursal > 0 ? "(pex2.ID_Sucursal = {$idSucursal}) DESC," : "") . " pex2.ID DESC LIMIT 1
        )"
    ]);

    $ordenSql = Resolver_Orden_Productos($params, [
        'Existencia_Actual' => 'COALESCE(pex.Existencia_Actual, pex.Existencia_Base, 0)',
        'Existencia_Base'   => 'COALESCE(pex.Existencia_Base, pex.Existencia_Actual, 0)',
        'Factor_Conversion' => 'COALESCE(pex.Factor_Conversion, 1)'
    ]);

    $whereSql = implode(' AND ', $ctx['where']);
    $sqlIds = "SELECT DISTINCT p.ID
               FROM productos p
               {$joinsSql}
               WHERE {$whereSql}
               ORDER BY p.ID DESC";

    $stmtIds = $pdo->prepare($sqlIds);
    foreach ($ctx['bindParams'] as $ph => $val) {
        if (str_contains($sqlIds, $ph)) {
            $stmtIds->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmtIds->execute();

    $todosLosIds = array_map('intval', $stmtIds->fetchAll(PDO::FETCH_COLUMN));
    $paginacion = function_exists('Obtener_Paginacion')
        ? Obtener_Paginacion(count($todosLosIds), (int) $ctx['pagina'], (int) $ctx['registrosPorPagina'])
        : [
            'total_registros'     => count($todosLosIds),
            'total_paginas'       => max(1, (int) ceil(count($todosLosIds) / max(1, (int) $ctx['registrosPorPagina']))),
            'pagina_actual'       => max(1, (int) $ctx['pagina']),
            'registros_por_p'     => max(1, (int) $ctx['registrosPorPagina']),
            'registros_en_pagina' => 0,
            'offset'              => (max(1, (int) $ctx['pagina']) - 1) * max(1, (int) $ctx['registrosPorPagina']),
            'limite'              => max(1, (int) $ctx['registrosPorPagina']),
            'desde'               => 0,
            'hasta'               => 0
        ];

    $selectVista = "
        COALESCE(NULLIF(TRIM(pec.unidad_base), ''), 'Pieza') AS Unidad_Base_Producto,
        COALESCE(NULLIF(TRIM(pex.Presentacion_Existencia), ''), COALESCE(NULLIF(TRIM(pec.unidad_base), ''), 'Pieza')) AS Presentacion_Existencia,
        COALESCE(NULLIF(pex.Factor_Conversion, 0), 1) AS Factor_Conversion,
        COALESCE(pex.Existencia_Inicial, 0) AS Existencia_Inicial_Raw,
        COALESCE(pex.Existencia_Base, COALESCE(pex.Existencia_Actual, 0)) AS Existencia_Base_Raw,
        COALESCE(pex.Existencia_Actual, COALESCE(pex.Existencia_Base, 0)) AS Existencia_Actual_Raw
    ";

    $filas = Ejecutar_Filas_Productos(
        $pdo,
        $joinsSql,
        $selectVista,
        $ctx['where'],
        $ctx['bindParams'],
        $ordenSql,
        (int) $paginacion['limite'],
        (int) $paginacion['offset']
    );

    $filasUnicas = [];
    foreach ($filas as $fila) {
        $idProd = (int) ($fila['ID'] ?? 0);
        if ($idProd > 0) {
            $filasUnicas[$idProd] ??= $fila;
        }
    }
    $filasUnicas = array_values($filasUnicas);

    $formatearNum = static function (float $val): string {
        $esEntero = abs($val - round($val)) < 0.0001;
        return $esEntero
            ? (string) (int) round($val)
            : rtrim(rtrim(number_format($val, 4, '.', ''), '0'), '.');
    };

    $datos = array_map(static function (array $fila) use ($formatearNum): array {
        $unidadBaseRaw = trim((string) ($fila['Unidad_Base_Producto'] ?? 'Pieza')) ?: 'Pieza';
        $unidadBaseFmt = ucfirst(strtolower($unidadBaseRaw));

        $presentacionRaw = trim((string) ($fila['Presentacion_Existencia'] ?? $unidadBaseFmt)) ?: $unidadBaseFmt;
        $presentacionFmt = ucfirst(strtolower($presentacionRaw));

        $factor = max(0.0001, (float) ($fila['Factor_Conversion'] ?? 1));
        $existenciaActual = max(0.0, (float) ($fila['Existencia_Actual_Raw'] ?? 0));
        $existenciaBase   = max(0.0, (float) ($fila['Existencia_Base_Raw'] ?? $existenciaActual));
        $existenciaInicial = max(0.0, (float) ($fila['Existencia_Inicial_Raw'] ?? 0));

        // 60 piezas / 2 piezas por caja = 30 cajas
        $cantidadEnPresentacion = round($existenciaActual / $factor, 4);

        $existenciaResumenFmt = $existenciaActual > 0
            ? Formatear_Cantidad_Unidad_Existencia($cantidadEnPresentacion, $presentacionFmt)
            : 'Sin existencias';

        $factorNumFmt = $formatearNum($factor);
        $factorConversionFmt = $factor > 1
            ? "{$factorNumFmt} " . (abs($factor - 1) < 0.0001 ? strtolower($unidadBaseFmt) : strtolower($unidadBaseFmt) . 's') . " / " . strtolower($presentacionFmt)
            : "1 a 1";

        $equivalenciaBaseFmt = Formatear_Cantidad_Unidad_Existencia($existenciaActual, $unidadBaseFmt)
            . ($factor > 1 ? " ({$factorNumFmt} por " . strtolower($presentacionFmt) . ")" : '');

        $estadoStock = $existenciaActual > 0 ? 'Disponible' : 'Sin stock';

        return Mapear_Producto_Base($fila) + [
            'Unidad_Base_Producto'    => $unidadBaseFmt,
            'Presentacion_Existencia' => $presentacionFmt,
            'Factor_Conversion'       => $factor,
            'Factor_Conversion_Fmt'   => $factorConversionFmt,
            'Existencia_Inicial'      => $existenciaInicial,
            'Existencia_Inicial_Fmt'  => $formatearNum($existenciaInicial),
            'Existencia_Base'         => $existenciaBase,
            'Existencia_Base_Fmt'     => $formatearNum($existenciaBase),
            'Existencia_Actual'       => $existenciaActual,
            'Existencia_Actual_Fmt'   => $formatearNum($existenciaActual),
            'Existencia_Resumen_Fmt'  => $existenciaResumenFmt,
            'Equivalencia_Base_Fmt'   => $equivalenciaBaseFmt,
            'Estado_Stock'            => $estadoStock
        ];
    }, $filasUnicas);

    $paginacion['registros_en_pagina'] = count($datos);
    if ((int) $paginacion['total_registros'] > 0) {
        $paginacion['desde'] = (int) $paginacion['offset'] + 1;
        $paginacion['hasta'] = min((int) $paginacion['offset'] + count($datos), (int) $paginacion['total_registros']);
    }

    return [
        'datos'         => $datos,
        'todos_los_ids' => $todosLosIds,
        'paginacion'    => $paginacion
    ];
}