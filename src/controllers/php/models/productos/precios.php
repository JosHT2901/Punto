<?php

/**
 * Vista de Precios:
 * - Aplica a todas las sucursales (ignora sucursal_id en el filtro de productos).
 * - Muestra todas las presentaciones configuradas en producto_precios_presentaciones.
 */
function Normalizar_Parametros_Filtros_Precios(array $params = []): array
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

    $rango = $params['rango_precio'] ?? ($params['f-rango-precio'] ?? '');
    if (is_array($rango)) {
        $rango = (string) ($rango[0] ?? '');
    }
    $params['rango_precio'] = trim((string) $rango);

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

    $params['ignorar_sucursal'] = true;

    return $params;
}

function Obtener_Productos_Vista_Precios(PDO $pdo, array $params = []): array
{
    $paramsPrecios = Normalizar_Parametros_Filtros_Precios($params);
    $rangoPrecio = $paramsPrecios['rango_precio'];

    // Evita que Preparar_Contexto_Consulta_Productos filtre por el mínimo del producto
    // cuando se evalúa cada presentación en ppp.precio_final
    $paramsContexto = $paramsPrecios;
    unset($paramsContexto['rango_precio'], $paramsContexto['f-rango-precio']);

    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $paramsContexto);

    $joinsSql = implode("\n", [
        $ctx['joinsBase'],
        "LEFT JOIN producto_precios_config ppc ON ppc.producto_id = p.ID",
        "LEFT JOIN producto_precios_presentaciones ppp ON ppp.precios_config_id = ppc.id"
    ]);

    $where = $ctx['where'];
    $bindParams = $ctx['bindParams'];

    if ($rangoPrecio !== '') {
        if ($rangoPrecio === '0-100') {
            $where[] = 'COALESCE(ppp.precio_final, 0) >= :precio_pres_min_0_100 AND COALESCE(ppp.precio_final, 0) <= :precio_pres_max_0_100';
            $bindParams[':precio_pres_min_0_100'] = 0.0;
            $bindParams[':precio_pres_max_0_100'] = 100.0;
        } elseif ($rangoPrecio === '100-300') {
            $where[] = 'COALESCE(ppp.precio_final, 0) > :precio_pres_min_100_300 AND COALESCE(ppp.precio_final, 0) <= :precio_pres_max_100_300';
            $bindParams[':precio_pres_min_100_300'] = 100.0;
            $bindParams[':precio_pres_max_100_300'] = 300.0;
        } elseif ($rangoPrecio === '300+') {
            $where[] = 'COALESCE(ppp.precio_final, 0) >= :precio_pres_min_300_mas';
            $bindParams[':precio_pres_min_300_mas'] = 300.0;
        }
    }

    $ordenBase = Resolver_Orden_Productos($paramsPrecios, [
        'Precio'       => 'COALESCE(ppp.precio_final, 0)',
        'Presentacion' => 'COALESCE(ppp.piezas, 1)'
    ]);

    $ordenFilasSql = $ordenBase . ', COALESCE(ppp.habilitado, 1) DESC, COALESCE(ppp.piezas, 1) ASC, COALESCE(ppp.id, 0) ASC';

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
        ppp.id AS Presentacion_ID,
        ppc.id AS precios_config_id,
        ppc.margen_general,
        ppc.permitir_decimales,
        ppp.clave AS Presentacion_Clave,
        ppp.nombre AS Presentacion_Nombre,
        ppp.piezas AS Presentacion_Piezas,
        ppp.unidad_base AS Presentacion_Unidad,
        ppp.codigo AS Presentacion_Codigo,
        ppp.codigo_personalizado AS Presentacion_Codigo_Personalizado,
        ppp.habilitado AS Presentacion_Habilitada,
        ppp.personalizado AS Presentacion_Personalizado,
        ppp.origen_edicion AS Presentacion_Origen_Edicion,
        ppp.tipo_monto_impuestos AS Presentacion_Tipo_Impuestos,
        ppp.costo_sin_impuesto,
        ppp.costo_con_impuesto,
        ppp.margen_pct,
        ppp.precio_sin_impuesto,
        ppp.impuesto,
        ppp.comision_tarjeta,
        ppp.comision_tarjeta_base,
        ppp.comision_tarjeta_iva,
        ppp.precio_final,
        ppp.ganancia,
        ppp.moneda_iso
    ";

    $filas = Ejecutar_Filas_Productos(
        $pdo,
        $joinsSql,
        $selectVista,
        $where,
        $bindParams,
        $ordenFilasSql,
        (int) $paginacion['limite'],
        (int) $paginacion['offset']
    );

    $puedeVerCosto = function_exists('TienePermiso') ? TienePermiso($pdo, 'ver_costo') : false;

    $datos = array_map(function (array $fila) use ($puedeVerCosto): array {
        $tienePrecio = $fila['precio_final'] !== null && $fila['precio_final'] !== '';
        $precioFinal = $tienePrecio ? (float) $fila['precio_final'] : 0.0;
        $costoImp    = isset($fila['costo_con_impuesto']) ? (float) $fila['costo_con_impuesto'] : 0.0;
        $ganancia    = isset($fila['ganancia']) ? (float) $fila['ganancia'] : 0.0;
        $margenPct   = ($fila['margen_pct'] !== null && $fila['margen_pct'] !== '')
            ? (float) $fila['margen_pct']
            : (float) ($fila['margen_general'] ?? 0);

        $piezas = max(1, (int) ($fila['Presentacion_Piezas'] ?? 1));
        $nombrePres = trim((string) ($fila['Presentacion_Nombre'] ?? ''));

        if ($nombrePres === '') {
            $nombrePres = !empty($fila['precios_config_id']) ? 'BASE' : 'Sin configurar';
        }

        $presentacionFmt = $piezas > 1 ? "{$nombrePres} ({$piezas})" : $nombrePres;

        $item = Mapear_Producto_Base($fila) + [
            'Presentacion_ID'                   => isset($fila['Presentacion_ID']) ? (int) $fila['Presentacion_ID'] : null,
            'Presentacion_Clave'                => $fila['Presentacion_Clave'] ?? '',
            'Presentacion_Nombre'               => $nombrePres,
            'Presentacion_Piezas'               => $piezas,
            'Presentacion_Unidad'               => $fila['Presentacion_Unidad'] ?? 'pieza',
            'Presentacion_Codigo'               => $fila['Presentacion_Codigo'] ?? '',
            'Presentacion_Codigo_Personalizado' => $fila['Presentacion_Codigo_Personalizado'] ?? '',
            'Presentacion_Fmt'                  => $presentacionFmt,
            'Presentacion_Habilitada'           => (int) ($fila['Presentacion_Habilitada'] ?? 1),
            'Presentacion_Personalizado'        => (int) ($fila['Presentacion_Personalizado'] ?? 0),
            'Presentacion_Origen_Edicion'       => $fila['Presentacion_Origen_Edicion'] ?? 'margen',
            'Presentacion_Tipo_Impuestos'       => $fila['Presentacion_Tipo_Impuestos'] ?? 'incluye',
            'Precio_Final'                      => $precioFinal,
            'Precio_Fmt'                        => '$' . number_format($precioFinal, 2),
            'Margen_Fmt'                        => number_format($margenPct, 2) . '%',
            'Ganancia_Fmt'                      => '$' . number_format($ganancia, 2),
            'Moneda_ISO'                        => $fila['moneda_iso'] ?? 'MXN'
        ];

        if ($puedeVerCosto) {
            $item['Costo_Sin_Impuesto_Fmt'] = '$' . number_format((float) ($fila['costo_sin_impuesto'] ?? 0), 2);
            $item['Costo_Fmt']              = '$' . number_format($costoImp, 2);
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