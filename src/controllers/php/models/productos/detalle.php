<?php

function Normalizar_Parametros_Filtros_Detalle(array $params = []): array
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

function Obtener_Productos_Vista_Detalle(PDO $pdo, array $params = []): array
{
    $params = Normalizar_Parametros_Filtros_Detalle($params);
    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $params);
    $joinsSql = $ctx['joinsBase'];
    $ordenSql = Resolver_Orden_Productos($params);

    $whereSql = implode(' AND ', $ctx['where']);
    $sqlIds = "SELECT DISTINCT p.ID
               FROM productos p
               {$joinsSql}
               WHERE {$whereSql}
               ORDER BY {$ordenSql}";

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

    $atributosPorProducto = Obtener_Atributos_Por_Productos(
        $pdo,
        array_map(static fn(array $r): int => (int) $r['ID'], $filas)
    );
    $puedeVerCosto = function_exists('TienePermiso') ? TienePermiso($pdo, 'ver_costo') : false;

    $datos = array_map(static function (array $fila) use ($atributosPorProducto, $puedeVerCosto): array {
        $idProd = (int) $fila['ID'];
        $listaAttr = $atributosPorProducto[$idProd] ?? [];

        $item = Mapear_Producto_Base($fila) + [
            'Descripcion'       => $fila['Descripcion'] ?? '',
            'Atributos_Detalle' => $listaAttr,
            'Atributos_Fmt'     => !empty($listaAttr) ? implode(' | ', $listaAttr) : 'Sin atributos'
        ];

        if ($puedeVerCosto && isset($fila['costo_con_impuesto'])) {
            $item['Costo_Fmt'] = '$' . number_format((float) $fila['costo_con_impuesto'], 2);
        }

        return $item;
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