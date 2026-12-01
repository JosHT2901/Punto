<?php

/**
 * Sección 4 (Fiscal): Guarda la configuración CFDI en `producto_fiscal` y las
 * claves de unidad SAT por presentación en `producto_unidades_sat`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Fiscal(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar los datos fiscales.', ['campo' => 'ID_Producto'], 422);
    }

    $fiscal = is_array($datos['fiscal'] ?? null) ? $datos['fiscal'] : [];
    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    $claveSatRaw = trim((string)(
        $fiscal['Clave_SAT']
        ?? $fiscal['clave_sat']
        ?? $datos['Clave_SAT']
        ?? $datos['clave_sat']
        ?? '01010101'
    ));
    $claveSat = $claveSatRaw !== ''
        ? mb_substr($claveSatRaw, 0, 20, 'UTF-8')
        : '01010101';

    $esquemaRaw = $fiscal['ID_Impuesto_Esquema']
        ?? $fiscal['id_impuesto_esquema']
        ?? $fiscal['perfil_impuesto']
        ?? $datos['ID_Impuesto_Esquema']
        ?? null;
    $idImpuestoEsquema = ($esquemaRaw !== null && $esquemaRaw !== '' && is_numeric($esquemaRaw) && (int)$esquemaRaw > 0)
        ? (int)$esquemaRaw
        : null;

    if ($idImpuestoEsquema !== null) {
        $esquemaRows = Consultar_PDO(
            'SELECT ID FROM impuestos_esquemas WHERE ID = :id LIMIT 1',
            [':id' => $idImpuestoEsquema]
        );
        if (empty($esquemaRows)) {
            $idImpuestoEsquema = null;
        }
    }

    $objetoImpRaw = trim((string)(
        $fiscal['Clave_Objeto_Impuesto']
        ?? $fiscal['clave_objeto_impuesto']
        ?? $fiscal['objeto_impuesto']
        ?? $datos['Clave_Objeto_Impuesto']
        ?? '02'
    ));
    $claveObjetoImpuesto = $objetoImpRaw !== ''
        ? mb_substr($objetoImpRaw, 0, 10, 'UTF-8')
        : '02';

    $habilitadoRaw = $fiscal['Habilitado'] ?? $fiscal['habilitado'] ?? 1;
    $habilitado = (is_bool($habilitadoRaw) || is_numeric($habilitadoRaw))
        ? ((int)$habilitadoRaw === 1 ? 1 : 0)
        : 1;

    $fiscalExistente = Consultar_PDO(
        'SELECT ID FROM producto_fiscal WHERE ID_Producto = :id_producto LIMIT 1',
        [':id_producto' => $idProducto]
    );

    if (!empty($fiscalExistente)) {
        $fiscalId = (int)$fiscalExistente[0]['ID'];
        Consultar_PDO(
            'UPDATE producto_fiscal SET
                Clave_SAT = :clave_sat,
                ID_Impuesto_Esquema = :id_impuesto_esquema,
                Clave_Objeto_Impuesto = :clave_objeto_impuesto,
                Habilitado = :habilitado,
                Modificado_Por = :modificado_por
             WHERE ID = :id',
            [
                ':clave_sat'            => $claveSat,
                ':id_impuesto_esquema'  => $idImpuestoEsquema,
                ':clave_objeto_impuesto'=> $claveObjetoImpuesto,
                ':habilitado'           => $habilitado,
                ':modificado_por'       => $usuarioId,
                ':id'                   => $fiscalId
            ]
        );
    } else {
        $fiscalId = (int)Consultar_PDO(
            'INSERT INTO producto_fiscal (
                ID_Producto,
                Clave_SAT,
                ID_Impuesto_Esquema,
                Clave_Objeto_Impuesto,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :clave_sat,
                :id_impuesto_esquema,
                :clave_objeto_impuesto,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'          => $idProducto,
                ':clave_sat'            => $claveSat,
                ':id_impuesto_esquema'  => $idImpuestoEsquema,
                ':clave_objeto_impuesto'=> $claveObjetoImpuesto,
                ':habilitado'           => $habilitado,
                ':registrado_por'       => $usuarioId,
                ':modificado_por'       => $usuarioId
            ],
            true
        );
    }

    // Mapear niveles de empaque del producto (si ya se guardó la sección de empaque)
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

    $unidadesSatRaw = $fiscal['unidades_sat']
        ?? $fiscal['Unidades_SAT']
        ?? $datos['unidades_sat']
        ?? [];

    if (is_string($unidadesSatRaw) && trim($unidadesSatRaw) !== '') {
        $decodedUnidades = json_decode($unidadesSatRaw, true);
        $unidadesSatRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedUnidades))
            ? $decodedUnidades
            : [];
    }

    if (!is_array($unidadesSatRaw)) {
        $unidadesSatRaw = [];
    }

    Consultar_PDO(
        'DELETE FROM producto_unidades_sat WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $unidadesGuardadas = [];
    foreach ($unidadesSatRaw as $claveKey => $item) {
        if (!is_array($item)) {
            continue;
        }

        $clavePresRaw = trim((string)(
            $item['Clave_Presentacion']
            ?? $item['clave_presentacion']
            ?? (is_string($claveKey) ? $claveKey : '')
        ));
        if ($clavePresRaw === '') {
            continue;
        }

        $nombrePresRaw = trim((string)(
            $item['Nombre_Presentacion']
            ?? $item['nombre_presentacion']
            ?? $item['nombre']
            ?? strtoupper(str_replace('_', ' ', $clavePresRaw))
        ));

        $claveUnidadRaw = trim((string)(
            $item['Clave_Unidad_SAT']
            ?? $item['clave_unidad_sat']
            ?? $item['clave_sat']
            ?? $item['unidad_id']
            ?? 'H87'
        ));
        $claveUnidadSat = $claveUnidadRaw !== ''
            ? mb_substr($claveUnidadRaw, 0, 10, 'UTF-8')
            : 'H87';

        $nivelIdRaw = $item['ID_Producto_Empaque_Nivel']
            ?? $item['id_producto_empaque_nivel']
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

        $clavePresentacion = mb_substr($clavePresRaw, 0, 100, 'UTF-8');
        $nombrePresentacion = mb_substr($nombrePresRaw, 0, 100, 'UTF-8');

        $unidadId = (int)Consultar_PDO(
            'INSERT INTO producto_unidades_sat (
                ID_Producto,
                ID_Producto_Empaque_Nivel,
                Clave_Presentacion,
                Nombre_Presentacion,
                Clave_Unidad_SAT,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :id_nivel,
                :clave_presentacion,
                :nombre_presentacion,
                :clave_unidad_sat,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'         => $idProducto,
                ':id_nivel'            => $idNivelEmpaque,
                ':clave_presentacion'  => $clavePresentacion,
                ':nombre_presentacion' => $nombrePresentacion,
                ':clave_unidad_sat'    => $claveUnidadSat,
                ':habilitado'          => $habilitado,
                ':registrado_por'      => $usuarioId,
                ':modificado_por'      => $usuarioId
            ],
            true
        );

        $unidadesGuardadas[] = [
            'ID'                          => $unidadId,
            'ID_Producto'                 => $idProducto,
            'ID_Producto_Empaque_Nivel' => $idNivelEmpaque,
            'Clave_Presentacion'          => $clavePresentacion,
            'Nombre_Presentacion'         => $nombrePresentacion,
            'Clave_Unidad_SAT'            => $claveUnidadSat,
            'Habilitado'                  => $habilitado
        ];
    }

    return [
        'fiscal_id'             => $fiscalId,
        'producto_id'           => $idProducto,
        'Clave_SAT'             => $claveSat,
        'ID_Impuesto_Esquema'   => $idImpuestoEsquema,
        'Clave_Objeto_Impuesto' => $claveObjetoImpuesto,
        'unidades_sat'          => $unidadesGuardadas
    ];
}