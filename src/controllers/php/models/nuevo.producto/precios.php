<?php

/**
 * Sección 6a: Guarda la configuración general de precios en `producto_precios_config`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Precios_Config(array $datos): array
{
    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    $idRaw = $datos['producto_id']
        ?? $datos['ID_Producto']
        ?? $datos['id_producto']
        ?? $datos['ID']
        ?? $datos['id']
        ?? 0;
    $idProducto = (is_numeric($idRaw) && (int)$idRaw > 0) ? (int)$idRaw : 0;

    if ($idProducto <= 0) {
        JsonResponse::error('No se encontró un ID de producto válido para guardar la configuración de precios.', ['campo' => 'producto_id'], 422);
    }

    $precios = is_array($datos['precios'] ?? null) ? $datos['precios'] : [];

    $margenRaw = $precios['margen_general']
        ?? $precios['Margen_General']
        ?? $datos['margen_general']
        ?? $datos['Margen_General']
        ?? 30.00;
    $margenGeneral = is_numeric($margenRaw)
        ? round((float)$margenRaw, 2)
        : 30.00;

    $decimalesRaw = $precios['permitir_decimales']
        ?? $precios['Permitir_Decimales']
        ?? $datos['permitir_decimales']
        ?? $datos['Permitir_Decimales']
        ?? 1;
    $permitirDecimales = (is_bool($decimalesRaw) || is_numeric($decimalesRaw))
        ? ((int)$decimalesRaw === 1 ? 1 : 0)
        : 1;

    $existente = Consultar_PDO(
        'SELECT id FROM producto_precios_config WHERE producto_id = :producto_id LIMIT 1',
        [':producto_id' => $idProducto]
    );

    if (!empty($existente)) {
        $configId = (int)$existente[0]['id'];
        Consultar_PDO(
            'UPDATE producto_precios_config SET
                margen_general = :margen_general,
                permitir_decimales = :permitir_decimales
             WHERE id = :id',
            [
                ':margen_general'     => $margenGeneral,
                ':permitir_decimales' => $permitirDecimales,
                ':id'                 => $configId
            ]
        );
    } else {
        $configId = (int)Consultar_PDO(
            'INSERT INTO producto_precios_config (
                producto_id,
                margen_general,
                permitir_decimales
            ) VALUES (
                :producto_id,
                :margen_general,
                :permitir_decimales
            )',
            [
                ':producto_id'        => $idProducto,
                ':margen_general'     => $margenGeneral,
                ':permitir_decimales' => $permitirDecimales
            ],
            true
        );
    }

    return [
        'precios_config_id'  => $configId,
        'producto_id'        => $idProducto,
        'margen_general'     => $margenGeneral,
        'permitir_decimales' => $permitirDecimales
    ];
}

/**
 * Sección 6b: Guarda cada presentación de venta y su precio calculado en `producto_precios_presentaciones`.
 *
 * @param array $datos
 * @param int $preciosConfigId
 * @return array
 */
function _Guardar_Seccion_Producto_Precios_Presentaciones(array $datos, int $preciosConfigId = 0): array
{
    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    $idRaw = $datos['producto_id']
        ?? $datos['ID_Producto']
        ?? $datos['id_producto']
        ?? $datos['ID']
        ?? $datos['id']
        ?? 0;
    $idProducto = (is_numeric($idRaw) && (int)$idRaw > 0) ? (int)$idRaw : 0;

    if ($preciosConfigId <= 0) {
        $cfgRaw = $datos['precios_config_id'] ?? 0;
        $preciosConfigId = (is_numeric($cfgRaw) && (int)$cfgRaw > 0) ? (int)$cfgRaw : 0;
    }

    if ($preciosConfigId <= 0 && $idProducto > 0) {
        $cfgRows = Consultar_PDO(
            'SELECT id FROM producto_precios_config WHERE producto_id = :producto_id LIMIT 1',
            [':producto_id' => $idProducto]
        );
        if (!empty($cfgRows)) {
            $preciosConfigId = (int)$cfgRows[0]['id'];
        }
    }

    if ($preciosConfigId <= 0) {
        JsonResponse::error('No se encontró una configuración de precios válida para guardar las presentaciones.', ['campo' => 'precios_config_id'], 422);
    }

    $precios = is_array($datos['precios'] ?? null) ? $datos['precios'] : [];
    $costos = is_array($datos['costos'] ?? null) ? $datos['costos'] : [];
    $identificacion = is_array($datos['identificacion'] ?? null) ? $datos['identificacion'] : [];

    $codigoGeneral = trim((string)(
        $datos['Codigo']
        ?? $datos['codigo']
        ?? $identificacion['codigo']
        ?? ''
    ));

    $tipoImpuestosGeneralRaw = strtolower(trim((string)(
        $precios['tipo_monto_impuestos']
        ?? $costos['Tipo_Monto_Impuestos']
        ?? $costos['tipo_monto_impuestos']
        ?? 'incluye'
    )));
    $tipoImpuestosGeneral = in_array($tipoImpuestosGeneralRaw, ['incluye', 'antes'], true)
        ? $tipoImpuestosGeneralRaw
        : 'incluye';

    $monedaGeneralRaw = strtoupper(trim((string)(
        $precios['moneda_iso']
        ?? $datos['moneda_iso']
        ?? 'MXN'
    )));
    $monedaGeneral = strlen($monedaGeneralRaw) === 3 ? $monedaGeneralRaw : 'MXN';

    $redondeoGeneralRaw = $precios['redondear_precios'] ?? $datos['redondear_precios'] ?? 0;
    $redondeoGeneral = (is_bool($redondeoGeneralRaw) || is_numeric($redondeoGeneralRaw))
        ? ((int)$redondeoGeneralRaw === 1 ? 1 : 0)
        : 0;

    $incluyeComisionGeneralRaw = $precios['incluye_comision_tarjeta'] ?? $datos['incluye_comision_tarjeta'] ?? 1;
    $incluyeComisionGeneral = (is_bool($incluyeComisionGeneralRaw) || is_numeric($incluyeComisionGeneralRaw))
        ? ((int)$incluyeComisionGeneralRaw === 1 ? 1 : 0)
        : 1;

    // Mapear niveles de empaque si existen
    $mapaNivelPorClave = [];
    $mapaNivelPorNumero = [];
    if ($idProducto > 0) {
        $nivelesBd = Consultar_PDO(
            'SELECT n.id, n.nivel, n.nombre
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
                $mapaNivelPorNumero[$numNiv] = (int)$nb['id'];
                if ($nomSlug !== '') {
                    $mapaNivelPorClave["nivel_{$numNiv}_{$nomSlug}"] = (int)$nb['id'];
                }
            }
        }
    }

    $presentacionesRaw = $precios['presentaciones'] ?? $datos['presentaciones'] ?? [];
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
        'DELETE FROM producto_precios_presentaciones WHERE precios_config_id = :config_id',
        [':config_id' => $preciosConfigId]
    );

    $guardadas = [];
    foreach ($presentacionesRaw as $claveKey => $item) {
        if (!is_array($item)) {
            continue;
        }

        $claveRaw = trim((string)(
            $item['clave']
            ?? $item['Clave_Presentacion']
            ?? $item['clave_presentacion']
            ?? (is_string($claveKey) ? $claveKey : '')
        ));
        if ($claveRaw === '') {
            continue;
        }
        $clave = mb_substr($claveRaw, 0, 50, 'UTF-8');

        $nombreRaw = trim((string)(
            $item['nombre']
            ?? $item['Nombre_Presentacion']
            ?? $item['nombre_presentacion']
            ?? str_replace('_', ' ', $clave)
        ));
        $nombre = mb_strtoupper(mb_substr($nombreRaw !== '' ? $nombreRaw : $clave, 0, 50, 'UTF-8'), 'UTF-8');

        $piezasRaw = $item['piezas'] ?? $item['Equivalencia_Base'] ?? 1;
        $piezas = (is_numeric($piezasRaw) && (float)$piezasRaw > 0) ? (int)$piezasRaw : 1;

        $unidadBaseRaw = strtolower(trim((string)(
            $item['unidad_base']
            ?? $item['unidadBase']
            ?? 'pieza'
        )));
        $unidadBase = mb_substr($unidadBaseRaw !== '' ? $unidadBaseRaw : 'pieza', 0, 50, 'UTF-8');

        $codigoPersRaw = trim((string)(
            $item['codigo_personalizado']
            ?? $item['Codigo_Personalizado']
            ?? ''
        ));
        $codigoPersonalizado = $codigoPersRaw !== ''
            ? mb_substr($codigoPersRaw, 0, 100, 'UTF-8')
            : null;

        $codigoEfRaw = trim((string)(
            $codigoPersonalizado
            ?? $item['codigo']
            ?? $item['Codigo']
            ?? $codigoGeneral
        ));
        $codigo = mb_substr($codigoEfRaw !== '' ? $codigoEfRaw : 'SIN-CODIGO', 0, 100, 'UTF-8');

        $habRaw = $item['habilitado'] ?? $item['Habilitado'] ?? 1;
        $habilitado = (is_bool($habRaw) || is_numeric($habRaw))
            ? ((int)$habRaw === 1 ? 1 : 0)
            : 1;

        $persRaw = $item['personalizado'] ?? $item['Personalizado'] ?? 0;
        $personalizado = (is_bool($persRaw) || is_numeric($persRaw))
            ? ((int)$persRaw === 1 ? 1 : 0)
            : 0;

        $origenRaw = strtolower(trim((string)($item['origen_edicion'] ?? 'margen')));
        $origenEdicion = in_array($origenRaw, ['margen', 'precio'], true) ? $origenRaw : 'margen';

        $tipoImpItemRaw = strtolower(trim((string)($item['tipo_monto_impuestos'] ?? $tipoImpuestosGeneral)));
        $tipoMontoImpuestos = in_array($tipoImpItemRaw, ['incluye', 'antes'], true)
            ? $tipoImpItemRaw
            : $tipoImpuestosGeneral;

        $costoSinImp = is_numeric($item['costo_sin_impuesto'] ?? null) ? round((float)$item['costo_sin_impuesto'], 4) : 0.0;
        $costoConImp = is_numeric($item['costo_con_impuesto'] ?? null) ? round((float)$item['costo_con_impuesto'], 4) : 0.0;
        $margenPct = is_numeric($item['margen_pct'] ?? null) ? round((float)$item['margen_pct'], 2) : 0.0;
        $precioSinImp = is_numeric($item['precio_sin_impuesto'] ?? null) ? round((float)$item['precio_sin_impuesto'], 4) : 0.0;
        $impuesto = is_numeric($item['impuesto'] ?? null) ? round((float)$item['impuesto'], 4) : 0.0;
        $comisionTarjeta = is_numeric($item['comision_tarjeta'] ?? null) ? round((float)$item['comision_tarjeta'], 4) : 0.0;
        $comisionBase = is_numeric($item['comision_tarjeta_base'] ?? null) ? round((float)$item['comision_tarjeta_base'], 4) : 0.0;
        $comisionIva = is_numeric($item['comision_tarjeta_iva'] ?? null) ? round((float)$item['comision_tarjeta_iva'], 4) : 0.0;
        $precioFinal = is_numeric($item['precio_final'] ?? null) ? round((float)$item['precio_final'], 4) : 0.0;
        $ganancia = is_numeric($item['ganancia'] ?? null) ? round((float)$item['ganancia'], 4) : 0.0;

        $monedaItemRaw = strtoupper(trim((string)($item['moneda_iso'] ?? $monedaGeneral)));
        $monedaIso = strlen($monedaItemRaw) === 3 ? $monedaItemRaw : $monedaGeneral;

        $redItemRaw = $item['redondeado'] ?? $redondeoGeneral;
        $redondeado = (is_bool($redItemRaw) || is_numeric($redItemRaw))
            ? ((int)$redItemRaw === 1 ? 1 : 0)
            : $redondeoGeneral;

        $incComItemRaw = $item['incluye_comision_tarjeta'] ?? $incluyeComisionGeneral;
        $incluyeComisionTarjeta = (is_bool($incComItemRaw) || is_numeric($incComItemRaw))
            ? ((int)$incComItemRaw === 1 ? 1 : 0)
            : $incluyeComisionGeneral;

        $nivelIdRaw = $item['empaque_nivel_id'] ?? $item['ID_Producto_Empaque_Nivel'] ?? null;
        $empaqueNivelId = ($nivelIdRaw !== null && $nivelIdRaw !== '' && is_numeric($nivelIdRaw) && (int)$nivelIdRaw > 0)
            ? (int)$nivelIdRaw
            : null;

        if ($empaqueNivelId === null) {
            if (isset($mapaNivelPorClave[strtolower($clave)])) {
                $empaqueNivelId = $mapaNivelPorClave[strtolower($clave)];
            } elseif (preg_match('/^nivel_(\d+)/i', $clave, $m)) {
                $empaqueNivelId = $mapaNivelPorNumero[(int)$m[1]] ?? null;
            }
        }

        $presId = (int)Consultar_PDO(
            'INSERT INTO producto_precios_presentaciones (
                precios_config_id,
                empaque_nivel_id,
                clave,
                nombre,
                piezas,
                unidad_base,
                codigo,
                codigo_personalizado,
                habilitado,
                personalizado,
                origen_edicion,
                tipo_monto_impuestos,
                costo_sin_impuesto,
                costo_con_impuesto,
                margen_pct,
                precio_sin_impuesto,
                impuesto,
                comision_tarjeta,
                comision_tarjeta_base,
                comision_tarjeta_iva,
                precio_final,
                ganancia,
                moneda_iso,
                redondeado,
                incluye_comision_tarjeta
            ) VALUES (
                :precios_config_id,
                :empaque_nivel_id,
                :clave,
                :nombre,
                :piezas,
                :unidad_base,
                :codigo,
                :codigo_personalizado,
                :habilitado,
                :personalizado,
                :origen_edicion,
                :tipo_monto_impuestos,
                :costo_sin_impuesto,
                :costo_con_impuesto,
                :margen_pct,
                :precio_sin_impuesto,
                :impuesto,
                :comision_tarjeta,
                :comision_tarjeta_base,
                :comision_tarjeta_iva,
                :precio_final,
                :ganancia,
                :moneda_iso,
                :redondeado,
                :incluye_comision_tarjeta
            )',
            [
                ':precios_config_id'        => $preciosConfigId,
                ':empaque_nivel_id'         => $empaqueNivelId,
                ':clave'                    => $clave,
                ':nombre'                   => $nombre,
                ':piezas'                   => $piezas,
                ':unidad_base'              => $unidadBase,
                ':codigo'                   => $codigo,
                ':codigo_personalizado'     => $codigoPersonalizado,
                ':habilitado'               => $habilitado,
                ':personalizado'            => $personalizado,
                ':origen_edicion'           => $origenEdicion,
                ':tipo_monto_impuestos'     => $tipoMontoImpuestos,
                ':costo_sin_impuesto'       => $costoSinImp,
                ':costo_con_impuesto'       => $costoConImp,
                ':margen_pct'               => $margenPct,
                ':precio_sin_impuesto'      => $precioSinImp,
                ':impuesto'                 => $impuesto,
                ':comision_tarjeta'         => $comisionTarjeta,
                ':comision_tarjeta_base'    => $comisionBase,
                ':comision_tarjeta_iva'     => $comisionIva,
                ':precio_final'             => $precioFinal,
                ':ganancia'                 => $ganancia,
                ':moneda_iso'               => $monedaIso,
                ':redondeado'               => $redondeado,
                ':incluye_comision_tarjeta' => $incluyeComisionTarjeta
            ],
            true
        );

        $guardadas[] = [
            'id'           => $presId,
            'clave'        => $clave,
            'nombre'       => $nombre,
            'piezas'       => $piezas,
            'codigo'       => $codigo,
            'precio_final' => $precioFinal,
            'ganancia'     => $ganancia
        ];
    }

    return [
        'precios_config_id' => $preciosConfigId,
        'total'             => count($guardadas),
        'presentaciones'    => $guardadas
    ];
}

/**
 * Sección 6 unificada: Guarda `producto_precios_config` y `producto_precios_presentaciones`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Precios(array $datos): array
{
    $config = _Guardar_Seccion_Producto_Precios_Config($datos);
    $presentaciones = _Guardar_Seccion_Producto_Precios_Presentaciones(
        $datos,
        (int)$config['precios_config_id']
    );

    return [
        'config'         => $config,
        'presentaciones' => $presentaciones
    ];
}