<?php

/**
 * Sección 8 (Relacionados): Guarda los productos relacionados en `producto_relacionados`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Relacionados(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar relacionados.', ['campo' => 'producto_id'], 422);
    }

    $relacionadosRaw = $datos['relacionados']
        ?? $datos['Relacionados']
        ?? [];

    if (is_string($relacionadosRaw) && trim($relacionadosRaw) !== '') {
        $decodedRel = json_decode($relacionadosRaw, true);
        $relacionadosRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedRel))
            ? $decodedRel
            : [];
    }

    if (is_array($relacionadosRaw) && isset($relacionadosRaw['items']) && is_array($relacionadosRaw['items'])) {
        $relacionadosRaw = $relacionadosRaw['items'];
    }

    if (!is_array($relacionadosRaw)) {
        $relacionadosRaw = [];
    }

    $idsCandidatos = [];
    foreach ($relacionadosRaw as $item) {
        if (is_array($item)) {
            $relIdRaw = $item['producto_relacionado_id']
                ?? $item['id']
                ?? $item['ID']
                ?? $item['producto_id']
                ?? 0;
        } else {
            $relIdRaw = $item;
        }

        if (is_numeric($relIdRaw) && (int)$relIdRaw > 0) {
            $relId = (int)$relIdRaw;
            if ($relId !== $idProducto && !in_array($relId, $idsCandidatos, true)) {
                $idsCandidatos[] = $relId;
            }
        }
    }

    // Verificar qué IDs existen realmente en `productos`
    $idsValidos = [];
    if (!empty($idsCandidatos)) {
        $placeholders = [];
        $params = [];
        foreach ($idsCandidatos as $idx => $candId) {
            $ph = ':rel_' . $idx;
            $placeholders[] = $ph;
            $params[$ph] = $candId;
        }

        $filasExistentes = Consultar_PDO(
            'SELECT ID FROM productos WHERE ID IN (' . implode(', ', $placeholders) . ')',
            $params
        );

        foreach ($filasExistentes as $fila) {
            $validId = (int)($fila['ID'] ?? 0);
            if ($validId > 0 && $validId !== $idProducto && !in_array($validId, $idsValidos, true)) {
                $idsValidos[] = $validId;
            }
        }
    }

    Consultar_PDO(
        'DELETE FROM producto_relacionados WHERE producto_id = :producto_id',
        [':producto_id' => $idProducto]
    );

    $guardados = [];
    foreach ($idsValidos as $relId) {
        $relRegistroId = (int)Consultar_PDO(
            'INSERT INTO producto_relacionados (
                producto_id,
                producto_relacionado_id
            ) VALUES (
                :producto_id,
                :producto_relacionado_id
            )',
            [
                ':producto_id'            => $idProducto,
                ':producto_relacionado_id' => $relId
            ],
            true
        );

        $guardados[] = [
            'id'                      => $relRegistroId,
            'producto_id'             => $idProducto,
            'producto_relacionado_id' => $relId
        ];
    }

    return [
        'producto_id'  => $idProducto,
        'total'        => count($guardados),
        'relacionados' => $guardados
    ];
}