<?php

function Normalizar_Parametros_Filtros_Fiscal(array $params = []): array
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

    unset(
        $params['sucursal_id'],
        $params['ID_Sucursal'],
        $params['sucursal'],
        $params['id_sucursal']
    );

    $params['todas_sucursales'] = true;
    $params['ignorar_sucursal'] = true;

    return $params;
}

/**
 * Obtiene toda la información del perfil fiscal (producto_fiscal) y su esquema
 * en impuestos_esquemas agrupada por ID_Producto (1 fila por producto).
 *
 * @return array<int, array<string, mixed>>
 */
function Obtener_Fiscal_Por_Productos(PDO $pdo, array $productoIds): array
{
    $idsNormalizados = array_values(array_unique(array_filter(
        array_map('intval', $productoIds),
        static fn(int $id): bool => $id > 0
    )));

    if (empty($idsNormalizados)) {
        return [];
    }

    $placeholders = implode(',', array_fill(0, count($idsNormalizados), '?'));

    $sql = "
        SELECT
            pf.ID AS Fiscal_ID,
            pf.ID_Producto,
            pf.Clave_SAT,
            pf.ID_Impuesto_Esquema,
            pf.Clave_Objeto_Impuesto,
            pf.Habilitado AS Fiscal_Habilitado,
            pf.Fecha_Registro,
            pf.Registrado_Por,
            pf.Ultima_Actualizacion,
            pf.Modificado_Por,
            ie.ID AS Esquema_ID,
            ie.nombre AS Esquema_Nombre,
            ie.tasa_iva,
            ie.tasa_ieps,
            ie.ieps_cuota_litro,
            ie.ieps_cuota_unidad,
            ie.retencion_isr,
            ie.retencion_iva,
            ie.estado AS Esquema_Estado,
            ie.fecha_alta AS Esquema_Fecha_Alta,
            ie.fecha_modificacion AS Esquema_Fecha_Modificacion,
            ie.creado_por AS Esquema_Creado_Por,
            ie.modificado_por AS Esquema_Modificado_Por
        FROM producto_fiscal pf
        INNER JOIN (
            SELECT ID_Producto, MAX(ID) AS Max_ID
            FROM producto_fiscal
            WHERE ID_Producto IN ({$placeholders})
            GROUP BY ID_Producto
        ) ultimo_pf
            ON ultimo_pf.ID_Producto = pf.ID_Producto
           AND ultimo_pf.Max_ID = pf.ID
        LEFT JOIN impuestos_esquemas ie
            ON ie.ID = pf.ID_Impuesto_Esquema
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($idsNormalizados);
    $filasFiscal = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];

    $fmtPct = static fn(float $val): string => rtrim(rtrim(number_format($val * 100, 2), '0'), '.') . '%';
    $fmtPesos = static fn(float $val): string => '$' . number_format($val, 2);

    $mapaFiscal = [];
    foreach ($filasFiscal as $filaFiscal) {
        $idProd = (int) $filaFiscal['ID_Producto'];
        $fiscalId = isset($filaFiscal['Fiscal_ID']) ? (int) $filaFiscal['Fiscal_ID'] : null;
        $claveSat = trim((string) ($filaFiscal['Clave_SAT'] ?? '01010101'));
        $objImp = trim((string) ($filaFiscal['Clave_Objeto_Impuesto'] ?? '02'));
        $idEsquema = (isset($filaFiscal['ID_Impuesto_Esquema']) && (int) $filaFiscal['ID_Impuesto_Esquema'] > 0)
            ? (int) $filaFiscal['ID_Impuesto_Esquema']
            : null;
        $esquemaId = (isset($filaFiscal['Esquema_ID']) && (int) $filaFiscal['Esquema_ID'] > 0)
            ? (int) $filaFiscal['Esquema_ID']
            : null;

        $esquemaNombre = trim((string) ($filaFiscal['Esquema_Nombre'] ?? ''));
        $esquemaEstado = strtolower(trim((string) ($filaFiscal['Esquema_Estado'] ?? '')));

        $tasaIva = (float) ($filaFiscal['tasa_iva'] ?? 0);
        $tasaIeps = (float) ($filaFiscal['tasa_ieps'] ?? 0);
        $cuotaLitro = (float) ($filaFiscal['ieps_cuota_litro'] ?? 0);
        $cuotaUnidad = (float) ($filaFiscal['ieps_cuota_unidad'] ?? 0);
        $retIsr = (float) ($filaFiscal['retencion_isr'] ?? 0);
        $retIva = (float) ($filaFiscal['retencion_iva'] ?? 0);

        $tasaIvaFmt = $fmtPct($tasaIva);
        $tasaIepsFmt = $fmtPct($tasaIeps);
        $cuotaLitroFmt = $fmtPesos($cuotaLitro) . '/L';
        $cuotaUnidadFmt = $fmtPesos($cuotaUnidad) . '/u';
        $retIsrFmt = $fmtPct($retIsr);
        $retIvaFmt = $fmtPct($retIva);

        $tasasFmt = [];
        if ($tasaIva > 0) {
            $tasasFmt[] = "IVA {$tasaIvaFmt}";
        }
        if ($tasaIeps > 0) {
            $tasasFmt[] = "IEPS {$tasaIepsFmt}";
        }
        if ($cuotaLitro > 0) {
            $tasasFmt[] = "IEPS {$cuotaLitroFmt}";
        }
        if ($cuotaUnidad > 0) {
            $tasasFmt[] = "IEPS {$cuotaUnidadFmt}";
        }
        if ($retIsr > 0) {
            $tasasFmt[] = "Ret. ISR {$retIsrFmt}";
        }
        if ($retIva > 0) {
            $tasasFmt[] = "Ret. IVA {$retIvaFmt}";
        }

        $etiquetaEsquema = $esquemaNombre !== ''
            ? $esquemaNombre
            : ($idEsquema !== null ? "Esquema #{$idEsquema}" : 'Sin esquema');

        if ($esquemaNombre !== '' && $esquemaEstado !== '' && $esquemaEstado !== 'activo') {
            $etiquetaEsquema .= " ({$esquemaEstado})";
        }

        $partesFmt = [
            "SAT: {$claveSat}",
            "ObjImp: {$objImp}",
            "Esquema: {$etiquetaEsquema}"
        ];
        if (!empty($tasasFmt)) {
            $partesFmt[] = implode(' · ', $tasasFmt);
        }

        $mapaFiscal[$idProd] = [
            'Fiscal_ID'                  => $fiscalId,
            'ID_Producto'                => $idProd,
            'Clave_SAT'                  => $claveSat !== '' ? $claveSat : '01010101',
            'ID_Impuesto_Esquema'        => $idEsquema,
            'Esquema_ID'                 => $esquemaId,
            'Esquema_Nombre'             => $esquemaNombre,
            'Esquema_Impuesto'           => $etiquetaEsquema,
            'Esquema_Estado'             => $esquemaEstado !== '' ? $esquemaEstado : null,
            'Clave_Objeto_Impuesto'      => $objImp !== '' ? $objImp : '02',
            'tasa_iva'                   => $tasaIva,
            'tasa_ieps'                  => $tasaIeps,
            'ieps_cuota_litro'           => $cuotaLitro,
            'ieps_cuota_unidad'          => $cuotaUnidad,
            'retencion_isr'              => $retIsr,
            'retencion_iva'              => $retIva,
            'Tasa_IVA_Fmt'               => $tasaIvaFmt,
            'Tasa_IEPS_Fmt'              => $tasaIepsFmt,
            'IEPS_Cuota_Litro_Fmt'       => $cuotaLitroFmt,
            'IEPS_Cuota_Unidad_Fmt'      => $cuotaUnidadFmt,
            'Retencion_ISR_Fmt'          => $retIsrFmt,
            'Retencion_IVA_Fmt'          => $retIvaFmt,
            'Impuestos_Resumen_Fmt'      => !empty($tasasFmt) ? implode(' · ', $tasasFmt) : 'Sin impuestos',
            'Fiscal_Habilitado'          => (int) ($filaFiscal['Fiscal_Habilitado'] ?? 1),
            'Estado_Fiscal'              => ((int) ($filaFiscal['Fiscal_Habilitado'] ?? 1) === 1) ? 'Activo' : 'Inactivo',
            'Fecha_Registro'             => $filaFiscal['Fecha_Registro'] ?? null,
            'Registrado_Por'             => isset($filaFiscal['Registrado_Por']) ? (int) $filaFiscal['Registrado_Por'] : null,
            'Ultima_Actualizacion'       => $filaFiscal['Ultima_Actualizacion'] ?? null,
            'Modificado_Por'             => isset($filaFiscal['Modificado_Por']) ? (int) $filaFiscal['Modificado_Por'] : null,
            'Esquema_Fecha_Alta'         => $filaFiscal['Esquema_Fecha_Alta'] ?? null,
            'Esquema_Fecha_Modificacion' => $filaFiscal['Esquema_Fecha_Modificacion'] ?? null,
            'Esquema_Creado_Por'         => isset($filaFiscal['Esquema_Creado_Por']) ? (int) $filaFiscal['Esquema_Creado_Por'] : null,
            'Esquema_Modificado_Por'     => isset($filaFiscal['Esquema_Modificado_Por']) ? (int) $filaFiscal['Esquema_Modificado_Por'] : null,
            'Fiscal_Fmt'                 => implode(' | ', $partesFmt)
        ];
    }

    return $mapaFiscal;
}

function Obtener_Productos_Vista_Fiscal(PDO $pdo, array $params = []): array
{
    $paramsNormalizados = Normalizar_Parametros_Filtros_Fiscal($params);

    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $paramsNormalizados);
    $joinsSql = $ctx['joinsBase'];
    $ordenSql = Resolver_Orden_Productos($paramsNormalizados);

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

    $todosLosIds = array_values(array_unique(array_map('strval', $stmtIds->fetchAll(PDO::FETCH_COLUMN) ?: [])));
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

    $filas = Ejecutar_Filas_Productos(
        $pdo,
        $joinsSql,
        'p.Descripcion',
        $ctx['where'],
        $ctx['bindParams'],
        $ordenSql,
        (int) $paginacion['limite'],
        (int) $paginacion['offset']
    );

    // Garantiza 1 fila única por ID de producto aunque los joins devuelvan varias filas
    $filasPorId = [];
    foreach ($filas as $fila) {
        $idProd = (int) ($fila['ID'] ?? 0);
        if ($idProd > 0 && !isset($filasPorId[$idProd])) {
            $filasPorId[$idProd] = $fila;
        }
    }
    $filasUnicas = array_values($filasPorId);

    $idsPagina = array_map(static fn(array $r): int => (int) $r['ID'], $filasUnicas);
    $fiscalPorProducto = Obtener_Fiscal_Por_Productos($pdo, $idsPagina);

    $datos = array_map(static function (array $fila) use ($fiscalPorProducto): array {
        $idProd = (int) $fila['ID'];
        $fiscal = $fiscalPorProducto[$idProd] ?? [
            'Fiscal_ID'                  => null,
            'ID_Producto'                => $idProd,
            'Clave_SAT'                  => '01010101',
            'ID_Impuesto_Esquema'        => null,
            'Esquema_ID'                 => null,
            'Esquema_Nombre'             => '',
            'Esquema_Impuesto'           => 'Sin esquema',
            'Esquema_Estado'             => null,
            'Clave_Objeto_Impuesto'      => '02',
            'tasa_iva'                   => 0.0,
            'tasa_ieps'                  => 0.0,
            'ieps_cuota_litro'           => 0.0,
            'ieps_cuota_unidad'          => 0.0,
            'retencion_isr'              => 0.0,
            'retencion_iva'              => 0.0,
            'Tasa_IVA_Fmt'               => '0%',
            'Tasa_IEPS_Fmt'              => '0%',
            'IEPS_Cuota_Litro_Fmt'       => '$0.00/L',
            'IEPS_Cuota_Unidad_Fmt'      => '$0.00/u',
            'Retencion_ISR_Fmt'          => '0%',
            'Retencion_IVA_Fmt'          => '0%',
            'Impuestos_Resumen_Fmt'      => 'Sin impuestos',
            'Fiscal_Habilitado'          => 0,
            'Estado_Fiscal'              => 'Sin configurar',
            'Fecha_Registro'             => null,
            'Registrado_Por'             => null,
            'Ultima_Actualizacion'       => null,
            'Modificado_Por'             => null,
            'Esquema_Fecha_Alta'         => null,
            'Esquema_Fecha_Modificacion' => null,
            'Esquema_Creado_Por'         => null,
            'Esquema_Modificado_Por'     => null,
            'Fiscal_Fmt'                 => 'SAT: 01010101 | ObjImp: 02 | Esquema: Sin esquema'
        ];

        return Mapear_Producto_Base($fila) + $fiscal + [
            'Fiscal_Detalle' => $fiscal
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