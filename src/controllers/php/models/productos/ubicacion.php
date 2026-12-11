<?php

function Normalizar_Parametros_Filtros_Ubicacion(array $params = []): array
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

    $idSucursal = $params['sucursal_id'] ?? ($params['id_sucursal'] ?? 0);
    if (is_array($idSucursal)) {
        $idSucursal = $idSucursal[0] ?? 0;
    }
    $idSucursalInt = (int) $idSucursal;
    if ($idSucursalInt > 0) {
        $params['sucursal_id'] = $idSucursalInt;
        $params['id_sucursal'] = $idSucursalInt;
    }

    return $params;
}

function Obtener_Productos_Vista_Ubicacion(PDO $pdo, array $params = []): array
{
    $params = Normalizar_Parametros_Filtros_Ubicacion($params);
    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $params);
    $sucursalId = (int) ($ctx['sucursalId'] ?? 0);
    $where = $ctx['where'] ?? [];
    $bindParams = $ctx['bindParams'] ?? [];

    $filtroSucursalSql = '';
    if ($sucursalId > 0) {
        $bindParams[':ubic_sucursal_id'] = $sucursalId;
        $filtroSucursalSql = " AND ps2.ID_Sucursal = :ubic_sucursal_id";
    }

    $joinsSql = implode("\n", [
        $ctx['joinsBase'],
        "LEFT JOIN producto_sucursales ps ON ps.ID = (
            SELECT ps2.ID
            FROM producto_sucursales ps2
            WHERE ps2.ID_Producto = p.ID
              AND ps2.Habilitado = 1{$filtroSucursalSql}
            ORDER BY ps2.ID ASC
            LIMIT 1
        )",
        "LEFT JOIN sucursales s ON s.ID = ps.ID_Sucursal"
    ]);

    $expUbicacion = "NULLIF(TRIM(COALESCE(ps.Ubicacion, '')), '')";
    $expSucursal  = "COALESCE(s.nombre, '')";

    $ordenSql = Resolver_Orden_Productos($params, [
        'Sucursal'  => $expSucursal,
        'Ubicacion' => $expUbicacion
    ]);

    $whereSql = implode(' AND ', $where);
    $sqlIds = "SELECT DISTINCT p.ID
               FROM productos p
               {$joinsSql}
               WHERE {$whereSql}
               ORDER BY p.ID DESC";

    $stmtIds = $pdo->prepare($sqlIds);
    foreach ($bindParams as $ph => $val) {
        if (str_contains($sqlIds, $ph)) {
            $stmtIds->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmtIds->execute();

    $todosLosIds = array_map('intval', $stmtIds->fetchAll(PDO::FETCH_COLUMN) ?: []);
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
        ps.ID_Sucursal,
        {$expUbicacion} AS Ubicacion_Sucursal,
        {$expSucursal} AS Sucursal_Nombre
    ";

    $filas = Ejecutar_Filas_Productos(
        $pdo,
        $joinsSql,
        $selectVista,
        $where,
        $bindParams,
        $ordenSql,
        (int) $paginacion['limite'],
        (int) $paginacion['offset']
    );

    $datos = array_map(function (array $fila) use ($sucursalId): array {
        $ubicacion = trim((string) ($fila['Ubicacion_Sucursal'] ?? ''));
        $idSucursal = isset($fila['ID_Sucursal']) && $fila['ID_Sucursal'] !== null
            ? (int) $fila['ID_Sucursal']
            : ($sucursalId > 0 ? $sucursalId : null);

        return Mapear_Producto_Base($fila) + [
            'ID_Sucursal'        => $idSucursal,
            'Sucursal_Nombre'    => trim((string) ($fila['Sucursal_Nombre'] ?? '')),
            'Ubicacion_Sucursal' => $ubicacion
        ];
    }, $filas);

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