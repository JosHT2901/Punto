<?php

/**
 * Sección 5 (Costos): Guarda el costo base en `producto_costos` y las presentaciones
 * prorrateadas en `producto_costo_presentaciones`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Costos(array $datos): array
{
    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    $idRaw = $datos['ID_Producto']
        ?? $datos['id_producto']
        ?? $datos['producto_id']
        ?? $datos['ID']
        ?? $datos['id']
        ?? 0;
    $idProducto = (is_numeric($idRaw) && (int)$idRaw > 0) ? (int)$idRaw : 0;

    if ($idProducto <= 0) {
        JsonResponse::error('No se encontró un ID de producto válido para guardar los costos.', ['campo' => 'ID_Producto'], 422);
    }

    $costos = is_array($datos['costos'] ?? null) ? $datos['costos'] : [];
    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    $presentacionCompraRaw = trim((string)(
        $costos['Presentacion_Compra']
        ?? $costos['presentacion_compra']
        ?? $datos['Presentacion_Compra']
        ?? $datos['presentacion_compra']
        ?? 'base_pieza'
    ));
    $presentacionCompra = $presentacionCompraRaw !== ''
        ? mb_substr($presentacionCompraRaw, 0, 100, 'UTF-8')
        : 'base_pieza';

    $costoCompraRaw = $costos['Costo_Compra']
        ?? $costos['costo_compra']
        ?? $datos['Costo_Compra']
        ?? $datos['costo_compra']
        ?? 0;
    $costoCompra = (is_numeric($costoCompraRaw) && (float)$costoCompraRaw >= 0)
        ? round((float)$costoCompraRaw, 4)
        : 0.0;

    $tipoImpuestosRaw = strtolower(trim((string)(
        $costos['Tipo_Monto_Impuestos']
        ?? $costos['tipo_monto_impuestos']
        ?? $datos['Tipo_Monto_Impuestos']
        ?? $datos['tipo_monto_impuestos']
        ?? 'incluye'
    )));
    $tipoMontoImpuestos = in_array($tipoImpuestosRaw, ['incluye', 'antes'], true)
        ? $tipoImpuestosRaw
        : 'incluye';

    $subtotalRaw = $costos['Costo_Sin_Impuestos']
        ?? $costos['costo_sin_impuestos']
        ?? $costos['subtotal']
        ?? null;
    $impuestoRaw = $costos['Monto_Impuestos']
        ?? $costos['monto_impuestos']
        ?? $costos['impuesto']
        ?? null;
    $totalRaw = $costos['Costo_Con_Impuestos']
        ?? $costos['costo_con_impuestos']
        ?? $costos['total']
        ?? null;

    if ($subtotalRaw !== null && is_numeric($subtotalRaw) && $totalRaw !== null && is_numeric($totalRaw)) {
        $costoSinImpuestos = round((float)$subtotalRaw, 4);
        $costoConImpuestos = round((float)$totalRaw, 4);
        $montoImpuestos = ($impuestoRaw !== null && is_numeric($impuestoRaw))
            ? round((float)$impuestoRaw, 4)
            : round(max(0.0, $costoConImpuestos - $costoSinImpuestos), 4);
    } elseif ($tipoMontoImpuestos === 'incluye') {
        $costoConImpuestos = $costoCompra;
        $montoImpuestos = ($impuestoRaw !== null && is_numeric($impuestoRaw))
            ? round(max(0.0, (float)$impuestoRaw), 4)
            : 0.0;
        $costoSinImpuestos = round(max(0.0, $costoConImpuestos - $montoImpuestos), 4);
    } else {
        $costoSinImpuestos = $costoCompra;
        $montoImpuestos = ($impuestoRaw !== null && is_numeric($impuestoRaw))
            ? round(max(0.0, (float)$impuestoRaw), 4)
            : 0.0;
        $costoConImpuestos = round($costoSinImpuestos + $montoImpuestos, 4);
    }

    $habilitadoRaw = $costos['Habilitado'] ?? $costos['habilitado'] ?? 1;
    $habilitado = (is_bool($habilitadoRaw) || is_numeric($habilitadoRaw))
        ? ((int)$habilitadoRaw === 1 ? 1 : 0)
        : 1;

    $costoExistente = Consultar_PDO(
        'SELECT ID FROM producto_costos WHERE ID_Producto = :id_producto LIMIT 1',
        [':id_producto' => $idProducto]
    );

    if (!empty($costoExistente)) {
        $costoId = (int)$costoExistente[0]['ID'];
        Consultar_PDO(
            'UPDATE producto_costos SET
                Presentacion_Compra = :presentacion_compra,
                Costo_Compra = :costo_compra,
                Tipo_Monto_Impuestos = :tipo_monto_impuestos,
                Costo_Sin_Impuestos = :costo_sin_impuestos,
                Monto_Impuestos = :monto_impuestos,
                Costo_Con_Impuestos = :costo_con_impuestos,
                Habilitado = :habilitado,
                Modificado_Por = :modificado_por
             WHERE ID = :id',
            [
                ':presentacion_compra'  => $presentacionCompra,
                ':costo_compra'         => $costoCompra,
                ':tipo_monto_impuestos' => $tipoMontoImpuestos,
                ':costo_sin_impuestos'  => $costoSinImpuestos,
                ':monto_impuestos'      => $montoImpuestos,
                ':costo_con_impuestos'  => $costoConImpuestos,
                ':habilitado'           => $habilitado,
                ':modificado_por'       => $usuarioId,
                ':id'                   => $costoId
            ]
        );
    } else {
        $costoId = (int)Consultar_PDO(
            'INSERT INTO producto_costos (
                ID_Producto,
                Presentacion_Compra,
                Costo_Compra,
                Tipo_Monto_Impuestos,
                Costo_Sin_Impuestos,
                Monto_Impuestos,
                Costo_Con_Impuestos,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :presentacion_compra,
                :costo_compra,
                :tipo_monto_impuestos,
                :costo_sin_impuestos,
                :monto_impuestos,
                :costo_con_impuestos,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'          => $idProducto,
                ':presentacion_compra'  => $presentacionCompra,
                ':costo_compra'         => $costoCompra,
                ':tipo_monto_impuestos' => $tipoMontoImpuestos,
                ':costo_sin_impuestos'  => $costoSinImpuestos,
                ':monto_impuestos'      => $montoImpuestos,
                ':costo_con_impuestos'  => $costoConImpuestos,
                ':habilitado'           => $habilitado,
                ':registrado_por'       => $usuarioId,
                ':modificado_por'       => $usuarioId
            ],
            true
        );
    }

    // Mapear niveles de empaque del producto
    $mapaNivelPorClave = [];
    $mapaNivelPorNumero = [];
    $nivelesBd = Consultar_PDO(
        'SELECT n.ID, n.nivel, n.nombre
         FROM producto_empaque_niveles n
         INNER JOIN producto_empaque_config c ON c.id = n.empaque_config_id
         WHERE c.producto_id = :producto_id',
        [':producto_id' => $idProducto]
    );

    foreach ($nivelesBd as $nb) {
        $numNiv = (int)($nb['nivel'] ?? 0);
        $nomSlug = preg_replace('/[^a-z0-9]+/', '_', strtolower((string)($nb['nombre'] ?? '')));
        $nomSlug = trim((string)$nomSlug, '_');
        if ($numNiv > 0) {
            $mapaNivelPorNumero[$numNiv] = (int)$nb['ID'];
            if ($nomSlug !== '') {
                $mapaNivelPorClave["nivel_{$numNiv}_{$nomSlug}"] = (int)$nb['ID'];
            }
        }
    }

    $presentacionesRaw = $costos['presentaciones']
        ?? $costos['Presentaciones']
        ?? $datos['presentaciones']
        ?? [];

    if (is_string($presentacionesRaw) && trim($presentacionesRaw) !== '') {
        $decodedPres = json_decode($presentacionesRaw, true);
        $presentacionesRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedPres))
            ? $decodedPres
            : [];
    }

    if (!is_array($presentacionesRaw)) {
        $presentacionesRaw = [];
    }

    Consultar_PDO(
        'DELETE FROM producto_costo_presentaciones WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $presentacionesGuardadas = [];
    foreach ($presentacionesRaw as $claveKey => $pres) {
        if (!is_array($pres)) {
            continue;
        }

        $clavePresRaw = trim((string)(
            $pres['Clave_Presentacion']
            ?? $pres['clave_presentacion']
            ?? $pres['clave']
            ?? (is_string($claveKey) ? $claveKey : '')
        ));
        if ($clavePresRaw === '') {
            continue;
        }

        $nombrePresRaw = trim((string)(
            $pres['Nombre_Presentacion']
            ?? $pres['nombre_presentacion']
            ?? $pres['nombre']
            ?? strtoupper(str_replace('_', ' ', $clavePresRaw))
        ));

        $eqRaw = $pres['Equivalencia_Base']
            ?? $pres['equivalencia_base']
            ?? $pres['piezas']
            ?? 1;
        $equivalenciaBase = (is_numeric($eqRaw) && (float)$eqRaw > 0)
            ? round((float)$eqRaw, 4)
            : 1.0;

        $pSubRaw = $pres['Costo_Sin_Impuestos']
            ?? $pres['costo_sin_impuestos']
            ?? $pres['subtotal']
            ?? 0;
        $pImpRaw = $pres['Monto_Impuestos']
            ?? $pres['monto_impuestos']
            ?? $pres['impuesto']
            ?? 0;
        $pTotRaw = $pres['Costo_Con_Impuestos']
            ?? $pres['costo_con_impuestos']
            ?? $pres['total']
            ?? 0;

        $pSubtotal = is_numeric($pSubRaw) ? round((float)$pSubRaw, 4) : 0.0;
        $pImpuesto = is_numeric($pImpRaw) ? round((float)$pImpRaw, 4) : 0.0;
        $pTotal = is_numeric($pTotRaw) ? round((float)$pTotRaw, 4) : round($pSubtotal + $pImpuesto, 4);

        $esCompraRaw = $pres['Es_Presentacion_Compra']
            ?? $pres['es_presentacion_compra']
            ?? $pres['esSeleccionada']
            ?? (strcasecmp($clavePresRaw, $presentacionCompra) === 0 ? 1 : 0);
        $esPresentacionCompra = (is_bool($esCompraRaw) || is_numeric($esCompraRaw))
            ? ((int)$esCompraRaw === 1 ? 1 : 0)
            : 0;

        $nivelIdRaw = $pres['ID_Producto_Empaque_Nivel']
            ?? $pres['id_producto_empaque_nivel']
            ?? null;
        $idNivelEmpaque = ($nivelIdRaw !== null && $nivelIdRaw !== '' && is_numeric($nivelIdRaw) && (int)$nivelIdRaw > 0)
            ? (int)$nivelIdRaw
            : null;

        if ($idNivelEmpaque === null) {
            if (isset($mapaNivelPorClave[strtolower($clavePresRaw)])) {
                $idNivelEmpaque = $mapaNivelPorClave[strtolower($clavePresRaw)];
            } elseif (preg_match('/^nivel_(\d+)/i', $clavePresRaw, $m)) {
                $numMatch = (int)$m[1];
                $idNivelEmpaque = $mapaNivelPorNumero[$numMatch] ?? null;
            }
        }

        $pHabRaw = $pres['Habilitado'] ?? $pres['habilitado'] ?? 1;
        $pHab = (is_bool($pHabRaw) || is_numeric($pHabRaw))
            ? ((int)$pHabRaw === 1 ? 1 : 0)
            : 1;

        $clavePresentacion = mb_substr($clavePresRaw, 0, 100, 'UTF-8');
        $nombrePresentacion = mb_substr($nombrePresRaw, 0, 100, 'UTF-8');

        $presId = (int)Consultar_PDO(
            'INSERT INTO producto_costo_presentaciones (
                ID_Producto,
                ID_Producto_Empaque_Nivel,
                Clave_Presentacion,
                Nombre_Presentacion,
                Equivalencia_Base,
                Costo_Sin_Impuestos,
                Monto_Impuestos,
                Costo_Con_Impuestos,
                Es_Presentacion_Compra,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :id_nivel,
                :clave_presentacion,
                :nombre_presentacion,
                :equivalencia_base,
                :costo_sin_impuestos,
                :monto_impuestos,
                :costo_con_impuestos,
                :es_presentacion_compra,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'             => $idProducto,
                ':id_nivel'                => $idNivelEmpaque,
                ':clave_presentacion'      => $clavePresentacion,
                ':nombre_presentacion'     => $nombrePresentacion,
                ':equivalencia_base'       => $equivalenciaBase,
                ':costo_sin_impuestos'     => $pSubtotal,
                ':monto_impuestos'         => $pImpuesto,
                ':costo_con_impuestos'     => $pTotal,
                ':es_presentacion_compra'  => $esPresentacionCompra,
                ':habilitado'              => $pHab,
                ':registrado_por'          => $usuarioId,
                ':modificado_por'          => $usuarioId
            ],
            true
        );

        $presentacionesGuardadas[] = [
            'ID'                          => $presId,
            'ID_Producto'                 => $idProducto,
            'ID_Producto_Empaque_Nivel' => $idNivelEmpaque,
            'Clave_Presentacion'          => $clavePresentacion,
            'Nombre_Presentacion'         => $nombrePresentacion,
            'Equivalencia_Base'           => $equivalenciaBase,
            'Costo_Sin_Impuestos'         => $pSubtotal,
            'Monto_Impuestos'             => $pImpuesto,
            'Costo_Con_Impuestos'         => $pTotal,
            'Es_Presentacion_Compra'      => $esPresentacionCompra,
            'Habilitado'                  => $pHab
        ];
    }

    return [
        'costo_id'             => $costoId,
        'producto_id'          => $idProducto,
        'Presentacion_Compra'  => $presentacionCompra,
        'Costo_Compra'         => $costoCompra,
        'Tipo_Monto_Impuestos' => $tipoMontoImpuestos,
        'Costo_Sin_Impuestos'  => $costoSinImpuestos,
        'Monto_Impuestos'      => $montoImpuestos,
        'Costo_Con_Impuestos'  => $costoConImpuestos,
        'presentaciones'       => $presentacionesGuardadas
    ];
}