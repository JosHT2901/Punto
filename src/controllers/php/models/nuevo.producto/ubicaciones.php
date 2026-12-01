<?php

/**
 * Sección 9 (Ubicaciones / Sucursales): Guarda la disponibilidad y ubicación física
 * del producto por sucursal en `producto_sucursales` a partir de `ubicacion_sucursales`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Sucursales(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar ubicaciones por sucursal.', ['campo' => 'ID_Producto'], 422);
    }

    $ubicacionesRaw = $datos['ubicacion_sucursales']
        ?? $datos['Ubicacion_Sucursales']
        ?? $datos['sucursales']
        ?? $datos['ubicaciones']
        ?? [];

    if (is_string($ubicacionesRaw) && trim($ubicacionesRaw) !== '') {
        $decodedUb = json_decode($ubicacionesRaw, true);
        $ubicacionesRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedUb))
            ? $decodedUb
            : [];
    }

    if (is_array($ubicacionesRaw) && isset($ubicacionesRaw['items']) && is_array($ubicacionesRaw['items'])) {
        $ubicacionesRaw = $ubicacionesRaw['items'];
    }

    if (!is_array($ubicacionesRaw)) {
        $ubicacionesRaw = [];
    }

    $candidatosPorSucursal = [];
    foreach ($ubicacionesRaw as $claveKey => $item) {
        if (is_array($item)) {
            $sucRaw = $item['sucursal_id']
                ?? $item['ID_Sucursal']
                ?? $item['id_sucursal']
                ?? $item['id']
                ?? $item['ID']
                ?? (is_numeric($claveKey) ? (int)$claveKey : 0);

            $ubicacionRaw = trim((string)(
                $item['ubicacion']
                ?? $item['Ubicacion']
                ?? $item['rack']
                ?? $item['anaquel']
                ?? $item['zona']
                ?? ''
            ));
            $ubicacion = $ubicacionRaw !== ''
                ? mb_substr($ubicacionRaw, 0, 50, 'UTF-8')
                : null;

            $habRaw = $item['activa']
                ?? $item['Habilitado']
                ?? $item['habilitado']
                ?? $item['activo']
                ?? 1;
            $habilitado = (is_bool($habRaw) || is_numeric($habRaw))
                ? ((int)$habRaw === 1 ? 1 : 0)
                : 1;
        } else {
            $sucRaw = $item;
            $ubicacion = null;
            $habilitado = 1;
        }

        if (!is_numeric($sucRaw) || (int)$sucRaw <= 0) {
            continue;
        }

        $idSucursal = (int)$sucRaw;
        $candidatosPorSucursal[$idSucursal] = [
            'ID_Sucursal' => $idSucursal,
            'Ubicacion'   => $ubicacion,
            'Habilitado'  => $habilitado
        ];
    }

    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    Consultar_PDO(
        'DELETE FROM producto_sucursales WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $guardadas = [];
    foreach ($candidatosPorSucursal as $reg) {
        $sucRegId = (int)Consultar_PDO(
            'INSERT INTO producto_sucursales (
                ID_Producto,
                ID_Sucursal,
                Ubicacion,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :id_sucursal,
                :ubicacion,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'    => $idProducto,
                ':id_sucursal'    => $reg['ID_Sucursal'],
                ':ubicacion'      => $reg['Ubicacion'],
                ':habilitado'     => $reg['Habilitado'],
                ':registrado_por' => $usuarioId,
                ':modificado_por' => $usuarioId
            ],
            true
        );

        $guardadas[] = [
            'ID'           => $sucRegId,
            'ID_Producto'  => $idProducto,
            'ID_Sucursal'  => $reg['ID_Sucursal'],
            'Ubicacion'    => $reg['Ubicacion'],
            'Habilitado'   => $reg['Habilitado']
        ];
    }

    return [
        'producto_id' => $idProducto,
        'total'       => count($guardadas),
        'sucursales'  => $guardadas
    ];
}