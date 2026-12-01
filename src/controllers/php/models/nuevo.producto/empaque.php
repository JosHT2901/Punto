<?php

/**
 * Sección 3 (Empaque): Guarda la configuración en `producto_empaque_config` y sus
 * niveles jerárquicos en `producto_empaque_niveles`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Empaque(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar el empaque.', ['campo' => 'producto_id'], 422);
    }

    $empaqueBloque = is_array($datos['empaque'] ?? null) ? $datos['empaque'] : [];

    $unidadBaseRaw = trim((string)(
        $empaqueBloque['unidad_base']
        ?? $datos['unidad_base']
        ?? 'PIEZA'
    ));
    $unidadBase = $unidadBaseRaw !== ''
        ? mb_strtoupper(mb_substr($unidadBaseRaw, 0, 50, 'UTF-8'), 'UTF-8')
        : 'PIEZA';

    $nivelesRaw = $empaqueBloque['niveles']
        ?? $datos['niveles']
        ?? [];

    if (is_string($nivelesRaw) && trim($nivelesRaw) !== '') {
        $decodedNiveles = json_decode($nivelesRaw, true);
        $nivelesRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedNiveles))
            ? $decodedNiveles
            : [];
    }

    if (!is_array($nivelesRaw)) {
        $nivelesRaw = [];
    }

    $nivelesNormalizados = [];
    foreach ($nivelesRaw as $idx => $niv) {
        if (!is_array($niv)) {
            continue;
        }

        $nombreRaw = trim((string)($niv['nombre'] ?? $niv['Nombre'] ?? ''));
        if ($nombreRaw === '') {
            continue;
        }

        $nivelNumRaw = $niv['nivel'] ?? ($idx + 1);
        $nivelNum = is_numeric($nivelNumRaw) ? max(1, min(255, (int)$nivelNumRaw)) : ($idx + 1);

        $cantidadRaw = $niv['cantidad'] ?? 0;
        $cantidad = (is_numeric($cantidadRaw) && (float)$cantidadRaw > 0) ? (int)$cantidadRaw : 0;

        $unidadSigRaw = trim((string)($niv['unidad_siguiente'] ?? $unidadBase));
        $unidadSiguiente = $unidadSigRaw !== ''
            ? mb_substr($unidadSigRaw, 0, 50, 'UTF-8')
            : $unidadBase;

        $piezasRaw = $niv['piezas_total'] ?? null;
        $piezasTotal = (is_numeric($piezasRaw) && (float)$piezasRaw > 0)
            ? (int)$piezasRaw
            : $cantidad;

        $esPortadaRaw = $niv['es_portada'] ?? $niv['esPortada'] ?? 0;
        $esPortada = (is_bool($esPortadaRaw) || is_numeric($esPortadaRaw))
            ? ((int)$esPortadaRaw === 1 ? 1 : 0)
            : 0;

        $nivelesNormalizados[] = [
            'nivel'            => $nivelNum,
            'nombre'           => mb_substr($nombreRaw, 0, 50, 'UTF-8'),
            'cantidad'         => $cantidad,
            'unidad_siguiente' => $unidadSiguiente,
            'piezas_total'     => $piezasTotal,
            'es_portada'       => $esPortada
        ];
    }

    // Ordenar de nivel más alto hacia la unidad base para calcular piezas acumuladas
    usort($nivelesNormalizados, static function (array $a, array $b): int {
        return $a['nivel'] <=> $b['nivel'];
    });

    $totalNiveles = count($nivelesNormalizados);
    if ($totalNiveles > 0) {
        $factorAcumulado = 1;
        for ($i = $totalNiveles - 1; $i >= 0; $i--) {
            $cantActual = max(1, (int)$nivelesNormalizados[$i]['cantidad']);
            $piezasCalculadas = $cantActual * $factorAcumulado;
            if ((int)$nivelesNormalizados[$i]['piezas_total'] <= 0) {
                $nivelesNormalizados[$i]['piezas_total'] = $piezasCalculadas;
            }
            $factorAcumulado = (int)$nivelesNormalizados[$i]['piezas_total'];
        }
    }

    $totalPiezasNivel1Raw = $empaqueBloque['total_piezas_nivel_1']
        ?? $datos['total_piezas_nivel_1']
        ?? null;
    $totalPiezasNivel1 = (is_numeric($totalPiezasNivel1Raw) && (float)$totalPiezasNivel1Raw >= 0)
        ? (int)$totalPiezasNivel1Raw
        : (int)($nivelesNormalizados[0]['piezas_total'] ?? 0);

    $configExistente = Consultar_PDO(
        'SELECT id FROM producto_empaque_config WHERE producto_id = :producto_id LIMIT 1',
        [':producto_id' => $idProducto]
    );

    if (!empty($configExistente)) {
        $configId = (int)$configExistente[0]['id'];
        Consultar_PDO(
            'UPDATE producto_empaque_config SET
                unidad_base = :unidad_base,
                total_piezas_nivel_1 = :total_piezas_nivel_1
             WHERE id = :id',
            [
                ':unidad_base'          => $unidadBase,
                ':total_piezas_nivel_1' => $totalPiezasNivel1,
                ':id'                   => $configId
            ]
        );
    } else {
        $configId = (int)Consultar_PDO(
            'INSERT INTO producto_empaque_config (
                producto_id,
                unidad_base,
                total_piezas_nivel_1
            ) VALUES (
                :producto_id,
                :unidad_base,
                :total_piezas_nivel_1
            )',
            [
                ':producto_id'          => $idProducto,
                ':unidad_base'          => $unidadBase,
                ':total_piezas_nivel_1' => $totalPiezasNivel1
            ],
            true
        );
    }

    Consultar_PDO(
        'DELETE FROM producto_empaque_niveles WHERE empaque_config_id = :config_id',
        [':config_id' => $configId]
    );

    $nivelesInsertados = [];
    foreach ($nivelesNormalizados as $niv) {
        $nivelId = (int)Consultar_PDO(
            'INSERT INTO producto_empaque_niveles (
                empaque_config_id,
                nivel,
                nombre,
                cantidad,
                unidad_siguiente,
                piezas_total,
                es_portada
            ) VALUES (
                :empaque_config_id,
                :nivel,
                :nombre,
                :cantidad,
                :unidad_siguiente,
                :piezas_total,
                :es_portada
            )',
            [
                ':empaque_config_id' => $configId,
                ':nivel'             => $niv['nivel'],
                ':nombre'            => $niv['nombre'],
                ':cantidad'          => $niv['cantidad'],
                ':unidad_siguiente'  => $niv['unidad_siguiente'],
                ':piezas_total'      => $niv['piezas_total'],
                ':es_portada'        => $niv['es_portada']
            ],
            true
        );

        $nivelesInsertados[] = [
            'id'                => $nivelId,
            'empaque_config_id' => $configId,
            'nivel'             => $niv['nivel'],
            'nombre'            => $niv['nombre'],
            'cantidad'          => $niv['cantidad'],
            'unidad_siguiente'  => $niv['unidad_siguiente'],
            'piezas_total'      => $niv['piezas_total'],
            'es_portada'        => $niv['es_portada']
        ];
    }

    return [
        'empaque_config_id'    => $configId,
        'producto_id'          => $idProducto,
        'unidad_base'          => $unidadBase,
        'total_piezas_nivel_1' => $totalPiezasNivel1,
        'niveles'              => $nivelesInsertados
    ];
}