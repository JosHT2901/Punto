<?php

function Normalizar_Parametros_Filtros_Empaque(array $params = []): array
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

    unset($params['sucursal_id'], $params['id_sucursal']);

    return $params;
}

function Obtener_Productos_Vista_Empaque(PDO $pdo, array $params = []): array
{
    $params = Normalizar_Parametros_Filtros_Empaque($params);
    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $params);
    $joinsSql = implode("\n", [
        $ctx['joinsBase'],
        "LEFT JOIN producto_empaque_config pec ON pec.producto_id = p.ID",
        "LEFT JOIN producto_empaque_niveles pen ON pen.ID = (
            SELECT pen2.ID
            FROM producto_empaque_niveles pen2
            WHERE pen2.empaque_config_id = pec.id
            ORDER BY pen2.es_portada DESC, pen2.nivel ASC, pen2.ID ASC
            LIMIT 1
        )",
        "LEFT JOIN producto_precios_config ppc ON ppc.producto_id = p.ID",
        "LEFT JOIN producto_precios_presentaciones ppp ON ppp.ID = (
            SELECT ppp2.id
            FROM producto_precios_presentaciones ppp2
            WHERE ppp2.precios_config_id = ppc.id
              AND ppp2.habilitado = 1
              AND (
                  (pen.ID IS NOT NULL AND ppp2.empaque_nivel_id = pen.ID)
                  OR (pen.ID IS NULL AND ppp2.empaque_nivel_id IS NULL)
              )
            ORDER BY ppp2.id ASC
            LIMIT 1
        )",
        "LEFT JOIN producto_unidades_sat pus ON pus.ID = (
            SELECT pus2.ID
            FROM producto_unidades_sat pus2
            WHERE pus2.ID_Producto = p.ID
              AND pus2.Habilitado = 1
              AND (
                  (pen.ID IS NOT NULL AND pus2.ID_Producto_Empaque_Nivel = pen.ID)
                  OR (pen.ID IS NULL AND pus2.ID_Producto_Empaque_Nivel IS NULL)
              )
            ORDER BY pus2.ID ASC
            LIMIT 1
        )"
    ]);

    $ordenSql = Resolver_Orden_Productos($params, [
        'Unidad_Base'         => 'pec.unidad_base',
        'Piezas_Total'        => 'pen.piezas_total',
        'Clave_Unidad_SAT'    => 'pus.Clave_Unidad_SAT',
        'Codigo_Presentacion' => 'ppp.codigo'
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
        pec.unidad_base AS Unidad_Base_Empaque,
        pec.total_piezas_nivel_1,
        pen.ID AS Nivel_Empaque_ID,
        pen.nombre AS Nivel_Empaque_Nombre,
        pen.cantidad AS Nivel_Empaque_Cantidad,
        pen.piezas_total AS Nivel_Empaque_Piezas,
        pus.Clave_Unidad_SAT AS Clave_Unidad_SAT,
        pus.Nombre_Presentacion AS Nombre_Presentacion_SAT,
        ppp.nombre AS Nombre_Presentacion_Precio,
        ppp.codigo AS Codigo_Presentacion,
        ppp.codigo_personalizado AS Codigo_Personalizado_Presentacion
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

    // Deduplica filas por ID de producto si el contexto base genera múltiples filas
    $filasUnicas = [];
    foreach ($filas as $fila) {
        $idProd = (int) ($fila['ID'] ?? 0);
        if ($idProd > 0 && !isset($filasUnicas[$idProd])) {
            $filasUnicas[$idProd] = $fila;
        }
    }
    $filasUnicas = array_values($filasUnicas);

    // Consulta todas las presentaciones habilitadas (con su código y clave SAT) por producto en la página
    $idsPagina = array_values(array_filter(array_map(
        static fn(array $r): int => (int) ($r['ID'] ?? 0),
        $filasUnicas
    )));

    $presentacionesPorProducto = [];
    if (!empty($idsPagina)) {
        $placeholders = implode(',', array_fill(0, count($idsPagina), '?'));
        $sqlPres = "
            SELECT
                ppc.producto_id AS ID_Producto,
                ppp.id AS Presentacion_ID,
                ppp.empaque_nivel_id,
                ppp.clave,
                ppp.nombre,
                ppp.piezas,
                ppp.unidad_base,
                ppp.codigo,
                ppp.codigo_personalizado,
                pus.Clave_Unidad_SAT
            FROM producto_precios_config ppc
            INNER JOIN producto_precios_presentaciones ppp
                ON ppp.precios_config_id = ppc.id
            LEFT JOIN producto_unidades_sat pus
                ON pus.ID_Producto = ppc.producto_id
               AND pus.Habilitado = 1
               AND (
                   (ppp.empaque_nivel_id IS NOT NULL AND pus.ID_Producto_Empaque_Nivel = ppp.empaque_nivel_id)
                   OR (ppp.empaque_nivel_id IS NULL AND pus.ID_Producto_Empaque_Nivel IS NULL)
               )
            WHERE ppc.producto_id IN ({$placeholders})
              AND ppp.habilitado = 1
            ORDER BY ppp.piezas ASC, ppp.id ASC
        ";
        $stmtPres = $pdo->prepare($sqlPres);
        $stmtPres->execute($idsPagina);
        foreach ($stmtPres->fetchAll(PDO::FETCH_ASSOC) ?: [] as $rowPres) {
            $idP = (int) $rowPres['ID_Producto'];
            $codigoFinal = trim((string) ($rowPres['codigo_personalizado'] ?? ''));
            if ($codigoFinal === '') {
                $codigoFinal = trim((string) ($rowPres['codigo'] ?? ''));
            }
            $presentacionesPorProducto[$idP][] = [
                'id'                   => (int) $rowPres['Presentacion_ID'],
                'empaque_nivel_id'     => isset($rowPres['empaque_nivel_id']) ? (int) $rowPres['empaque_nivel_id'] : null,
                'clave'                => (string) ($rowPres['clave'] ?? ''),
                'nombre'               => (string) ($rowPres['nombre'] ?? ''),
                'piezas'               => (int) ($rowPres['piezas'] ?? 1),
                'unidad_base'          => (string) ($rowPres['unidad_base'] ?? 'pieza'),
                'codigo'               => $codigoFinal,
                'codigo_base'          => (string) ($rowPres['codigo'] ?? ''),
                'codigo_personalizado' => (string) ($rowPres['codigo_personalizado'] ?? ''),
                'clave_unidad_sat'     => trim((string) ($rowPres['Clave_Unidad_SAT'] ?? 'H87')) ?: 'H87'
            ];
        }
    }

    $datos = array_map(static function (array $fila) use ($presentacionesPorProducto): array {
        $idProd = (int) ($fila['ID'] ?? 0);
        $unidadBaseRaw = trim((string) ($fila['Unidad_Base_Empaque'] ?? 'PIEZA'));
        $unidadBaseLimpia = strtolower($unidadBaseRaw !== '' ? $unidadBaseRaw : 'pieza');
        $unidadBaseFmt = ucfirst($unidadBaseLimpia);

        $piezasNivel1 = max(0, (int) ($fila['total_piezas_nivel_1'] ?? 0));
        $nivelNombre  = trim((string) ($fila['Nivel_Empaque_Nombre'] ?? ''));
        $cantidadNiv  = max(0, (int) ($fila['Nivel_Empaque_Cantidad'] ?? 0));
        $piezasTotal  = max(0, (int) ($fila['Nivel_Empaque_Piezas'] ?? 0));

        $claveSat = trim((string) ($fila['Clave_Unidad_SAT'] ?? ''));
        if ($claveSat === '') {
            $claveSat = 'H87';
        }

        $codigoPres = trim((string) ($fila['Codigo_Personalizado_Presentacion'] ?? ''));
        if ($codigoPres === '') {
            $codigoPres = trim((string) ($fila['Codigo_Presentacion'] ?? ''));
        }

        $presentaciones = $presentacionesPorProducto[$idProd] ?? [];
        if ($codigoPres === '' && !empty($presentaciones)) {
            $codigoPres = (string) ($presentaciones[0]['codigo'] ?? '');
        }

        $codigosFmtList = [];
        foreach ($presentaciones as $pres) {
            $nomPres = trim((string) ($pres['nombre'] ?? ''));
            $codPresItem = trim((string) ($pres['codigo'] ?? ''));
            $satPresItem = trim((string) ($pres['clave_unidad_sat'] ?? ''));
            if ($nomPres !== '' || $codPresItem !== '') {
                $etiqueta = $nomPres !== '' ? $nomPres : 'Presentación';
                $extra = [];
                if ($codPresItem !== '') {
                    $extra[] = "Cód: {$codPresItem}";
                }
                if ($satPresItem !== '') {
                    $extra[] = "SAT: {$satPresItem}";
                }
                $codigosFmtList[] = !empty($extra) ? "{$etiqueta} (" . implode(' · ', $extra) . ')' : $etiqueta;
            }
        }

        $pluralBase = static function (int $cant) use ($unidadBaseLimpia): string {
            $etiqueta = $cant === 1
                ? $unidadBaseLimpia
                : ($unidadBaseLimpia . (str_ends_with($unidadBaseLimpia, 's') ? '' : 's'));
            return "{$cant} {$etiqueta}";
        };

        $nivelNombreFmt = $nivelNombre !== '' ? ucfirst(mb_strtolower($nivelNombre)) : 'Sin nivel';

        if ($nivelNombre !== '' && $piezasTotal > 0) {
            $presentacionFmt = "{$nivelNombreFmt} ({$pluralBase($piezasTotal)})";
        } elseif ($piezasNivel1 > 0) {
            $presentacionFmt = "Nivel 1 ({$pluralBase($piezasNivel1)})";
        } else {
            $presentacionFmt = "Solo {$unidadBaseFmt}";
        }

        $detalleEmpaqueFmt = $piezasTotal > 0
            ? ($cantidadNiv > 1
                ? "{$cantidadNiv} × {$nivelNombreFmt} = {$pluralBase($piezasTotal)}"
                : "{$nivelNombreFmt} de {$pluralBase($piezasTotal)}")
            : ($piezasNivel1 > 0
                ? "Contiene {$pluralBase($piezasNivel1)}"
                : "Venta por {$unidadBaseLimpia}");

        return Mapear_Producto_Base($fila) + [
            'Unidad_Base_Empaque'        => $unidadBaseFmt,
            'total_piezas_nivel_1'       => $piezasNivel1,
            'Piezas_Nivel_1_Fmt'         => $piezasNivel1 > 0 ? $pluralBase($piezasNivel1) : '—',
            'Nivel_Empaque_Nombre'       => $nivelNombreFmt,
            'Nivel_Empaque_Cantidad'     => $cantidadNiv,
            'Nivel_Empaque_Piezas'       => $piezasTotal,
            'Piezas_Total_Fmt'           => $piezasTotal > 0 ? $pluralBase($piezasTotal) : '—',
            'Clave_Unidad_SAT'           => $claveSat,
            'Codigo_Presentacion'        => $codigoPres !== '' ? $codigoPres : '—',
            'Presentaciones_Codigos'     => $presentaciones,
            'Codigos_Presentaciones_Fmt' => !empty($codigosFmtList) ? implode(' | ', $codigosFmtList) : ($codigoPres !== '' ? $codigoPres : '—'),
            'Empaque_Resumen_Fmt'        => $presentacionFmt,
            'Empaque_Detalle_Fmt'        => $detalleEmpaqueFmt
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