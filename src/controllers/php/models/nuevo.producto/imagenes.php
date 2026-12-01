<?php

/**
 * Sección 2 (Imágenes): Guarda la galería de imágenes del producto en `producto_imagenes`
 * (hasta 12 imágenes, asignando portada y orden).
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Imagenes(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar imágenes.', ['campo' => 'ID_Producto'], 422);
    }

    $imagenesBloque = is_array($datos['imagenes'] ?? null) ? $datos['imagenes'] : [];
    $galeriaRaw = $imagenesBloque['galeria']
        ?? $datos['galeria']
        ?? $datos['imagenes']
        ?? [];

    if (is_string($galeriaRaw) && trim($galeriaRaw) !== '') {
        $decodedGaleria = json_decode($galeriaRaw, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decodedGaleria)) {
            $galeriaRaw = $decodedGaleria;
        } else {
            $galeriaRaw = [];
        }
    }

    if (!is_array($galeriaRaw)) {
        $galeriaRaw = [];
    }

    $usuarioId = _Obtener_Usuario_Id_Producto($datos);
    $maxImagenes = 12;
    $imagenesLimpias = [];

    foreach ($galeriaRaw as $idx => $item) {
        if (!is_array($item)) {
            continue;
        }
        if (count($imagenesLimpias) >= $maxImagenes) {
            break;
        }

        $habilitadoRaw = $item['Habilitado'] ?? $item['habilitado'] ?? 1;
        $habilitado = (is_bool($habilitadoRaw) || is_numeric($habilitadoRaw))
            ? ((int)$habilitadoRaw === 1 ? 1 : 0)
            : 1;
        if ($habilitado === 0) {
            continue;
        }

        $rutaArchivo = trim((string)(
            $item['Ruta_Archivo']
            ?? $item['ruta_archivo']
            ?? $item['archivoGuardado']
            ?? $item['archivo_guardado']
            ?? $item['ruta']
            ?? $item['nombreArchivo']
            ?? ''
        ));

        if ($rutaArchivo === '') {
            continue;
        }

        $identificadorClienteRaw = trim((string)(
            $item['Identificador_Cliente']
            ?? $item['identificador_cliente']
            ?? $item['id']
            ?? ''
        ));
        $identificadorCliente = $identificadorClienteRaw !== ''
            ? mb_substr($identificadorClienteRaw, 0, 100, 'UTF-8')
            : null;

        $ordenRaw = $item['Orden'] ?? $item['orden'] ?? $idx;
        $orden = is_numeric($ordenRaw) ? max(0, (int)$ordenRaw) : (int)$idx;

        $esPortadaRaw = $item['Es_Portada'] ?? $item['es_portada'] ?? $item['esPortada'] ?? null;
        $esPortada = ($esPortadaRaw !== null && (is_bool($esPortadaRaw) || is_numeric($esPortadaRaw)))
            ? ((int)$esPortadaRaw === 1 ? 1 : 0)
            : 0;

        $tipoMimeRaw = trim((string)(
            $item['Tipo_Mime']
            ?? $item['tipo_mime']
            ?? $item['mime']
            ?? $item['type']
            ?? ''
        ));
        $tipoMime = $tipoMimeRaw !== '' ? mb_substr($tipoMimeRaw, 0, 100, 'UTF-8') : null;

        if ($tipoMime === null) {
            $ext = strtolower(pathinfo($rutaArchivo, PATHINFO_EXTENSION));
            $mapaMime = [
                'jpg'  => 'image/jpeg',
                'jpeg' => 'image/jpeg',
                'png'  => 'image/png',
                'webp' => 'image/webp',
                'gif'  => 'image/gif',
                'avif' => 'image/avif'
            ];
            if (isset($mapaMime[$ext])) {
                $tipoMime = $mapaMime[$ext];
            }
        }

        $imagenesLimpias[] = [
            'Identificador_Cliente' => $identificadorCliente,
            'Ruta_Archivo'        => mb_substr($rutaArchivo, 0, 255, 'UTF-8'),
            'Es_Portada'          => $esPortada,
            'Orden'               => $orden,
            'Tipo_Mime'           => $tipoMime,
            'Habilitado'          => 1
        ];
    }

    // Ordenar por el orden solicitado y reasignar secuencia 0..N-1
    usort($imagenesLimpias, static function (array $a, array $b): int {
        return $a['Orden'] <=> $b['Orden'];
    });

    // Asegurar que exista exactamente una portada (la marcada o la primera imagen)
    $indicePortada = null;
    foreach ($imagenesLimpias as $i => $img) {
        if ($img['Es_Portada'] === 1) {
            $indicePortada = $i;
            break;
        }
    }
    if ($indicePortada === null && !empty($imagenesLimpias)) {
        $indicePortada = 0;
    }

    foreach ($imagenesLimpias as $i => &$img) {
        $img['Orden'] = $i;
        $img['Es_Portada'] = ($indicePortada === $i) ? 1 : 0;
    }
    unset($img);

    Consultar_PDO(
        'DELETE FROM producto_imagenes WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $insertadas = [];
    foreach ($imagenesLimpias as $img) {
        $imgId = Consultar_PDO(
            'INSERT INTO producto_imagenes (
                ID_Producto,
                Identificador_Cliente,
                Ruta_Archivo,
                Es_Portada,
                Orden,
                Tipo_Mime,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :identificador_cliente,
                :ruta_archivo,
                :es_portada,
                :orden,
                :tipo_mime,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'           => $idProducto,
                ':identificador_cliente' => $img['Identificador_Cliente'],
                ':ruta_archivo'          => $img['Ruta_Archivo'],
                ':es_portada'            => $img['Es_Portada'],
                ':orden'                 => $img['Orden'],
                ':tipo_mime'             => $img['Tipo_Mime'],
                ':habilitado'            => $img['Habilitado'],
                ':registrado_por'        => $usuarioId,
                ':modificado_por'        => $usuarioId
            ],
            true
        );

        $insertadas[] = [
            'ID'                    => (int)$imgId,
            'ID_Producto'           => $idProducto,
            'Identificador_Cliente' => $img['Identificador_Cliente'],
            'Ruta_Archivo'          => $img['Ruta_Archivo'],
            'Es_Portada'            => $img['Es_Portada'],
            'Orden'                 => $img['Orden'],
            'Tipo_Mime'             => $img['Tipo_Mime'],
            'Habilitado'            => $img['Habilitado']
        ];
    }

    return [
        'producto_id' => $idProducto,
        'total'       => count($insertadas),
        'imagenes'    => $insertadas
    ];
}