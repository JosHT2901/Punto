<?php

/* ===== Subida de archivos adjuntos ===== */

function Borradores_NormalizarListaArchivos(array $entry): array
{
    $normalizados = [];

    if (isset($entry['name']) && is_array($entry['name'])) {
        foreach ($entry['name'] as $idx => $nombre) {
            $normalizados[] = [
                'name'     => (string) $nombre,
                'tmp_name' => (string) ($entry['tmp_name'][$idx] ?? ''),
                'error'    => (int) ($entry['error'][$idx] ?? UPLOAD_ERR_NO_FILE),
                'size'     => (int) ($entry['size'][$idx] ?? 0),
                'type'     => (string) ($entry['type'][$idx] ?? ''),
            ];
        }
        return $normalizados;
    }

    if (isset($entry['name']) && is_string($entry['name'])) {
        $normalizados[] = [
            'name'     => $entry['name'],
            'tmp_name' => (string) ($entry['tmp_name'] ?? ''),
            'error'    => (int) ($entry['error'] ?? UPLOAD_ERR_NO_FILE),
            'size'     => (int) ($entry['size'] ?? 0),
            'type'     => (string) ($entry['type'] ?? ''),
        ];
    }

    return $normalizados;
}

/**
 * @param array $hashesInline Mapa [md5 => true] de las imágenes que ya van en el cuerpo.
 *                            Un archivo subido con ese mismo contenido no se guarda como adjunto.
 */
function Borradores_GuardarArchivosSubidos(int $borradorId, int $usuarioId, array $hashesInline = []): array
{
    $guardados = [];
    if (empty($_FILES) || !is_array($_FILES)) {
        return $guardados;
    }

    $archivosAProcesar = [];
    foreach ($_FILES as $campo => $entry) {
        if (!is_array($entry)) {
            continue;
        }
        foreach (Borradores_NormalizarListaArchivos($entry) as $archivo) {
            if (($archivo['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE && trim((string) ($archivo['name'] ?? '')) === '') {
                continue;
            }
            $archivo['_campo'] = (string) $campo;
            $archivosAProcesar[] = $archivo;
        }
    }

    if (empty($archivosAProcesar)) {
        return $guardados;
    }

    $subCarpetaRel = "storage/borradores/{$usuarioId}/{$borradorId}/adjuntos";
    $dirDestino = rtrim(Borradores_RaizProyecto(), '/\\') . '/' . $subCarpetaRel;

    if (!is_dir($dirDestino) && !mkdir($dirDestino, 0775, true) && !is_dir($dirDestino)) {
        throw new RuntimeException('No se pudo crear el directorio de adjuntos del borrador.');
    }

    $finfo = function_exists('finfo_open') ? @finfo_open(FILEINFO_MIME_TYPE) : false;
    $totalActual = Borradores_TotalBytesAdjuntos($borradorId, $usuarioId);

    try {
        foreach ($archivosAProcesar as $archivo) {
            $nombreRecibido = (string) ($archivo['name'] ?? 'desconocido');
            $errorCode = (int) ($archivo['error'] ?? UPLOAD_ERR_NO_FILE);
            if ($errorCode !== UPLOAD_ERR_OK) {
                $motivo = ($errorCode === UPLOAD_ERR_INI_SIZE || $errorCode === UPLOAD_ERR_FORM_SIZE)
                    ? 'excede upload_max_filesize (' . ini_get('upload_max_filesize') . ')'
                    : 'código PHP ' . $errorCode;
                throw new RuntimeException('Error al subir el archivo "' . $nombreRecibido . '" (' . $motivo . ').');
            }

            $tmpPath = (string) ($archivo['tmp_name'] ?? '');
            if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
                throw new RuntimeException('Archivo temporal no válido para: ' . $nombreRecibido);
            }

            $nombreSeguro = Borradores_SanitizarNombreArchivo($nombreRecibido);
            $tamano = (int) (@filesize($tmpPath) ?: 0);

            if ($tamano <= 0) {
                continue; // archivo vacío
            }
            if ($tamano > BORRADORES_MAX_ARCHIVO_BYTES) {
                throw new RuntimeException('"' . $nombreSeguro . '" supera el máximo de ' . (int) (BORRADORES_MAX_ARCHIVO_BYTES / 1048576) . ' MB.');
            }

            $hash = (string) (@md5_file($tmpPath) ?: '');

            // Es la misma imagen que ya está insertada en el cuerpo (guardada en inline/): no se duplica como adjunto.
            if ($hash !== '' && isset($hashesInline[$hash])) {
                continue;
            }

            // El cliente reenvía los mismos archivos en cada autoguardado: no se duplican.
            if ($hash !== '' && Borradores_BuscarAdjuntoDuplicado($borradorId, $usuarioId, $nombreSeguro, $tamano, $hash) !== null) {
                continue;
            }

            if ($totalActual + $tamano > BORRADORES_MAX_TOTAL_BYTES) {
                throw new RuntimeException('Los adjuntos del borrador exceden el total permitido de ' . (int) (BORRADORES_MAX_TOTAL_BYTES / 1048576) . ' MB.');
            }

            $ext = Borradores_ExtensionSegura(pathinfo($nombreSeguro, PATHINFO_EXTENSION));
            $nombreDisco = 'adj_' . bin2hex(random_bytes(8)) . ($ext !== '' ? '.' . $ext : '');
            $rutaFisica = $dirDestino . '/' . $nombreDisco;

            if (!move_uploaded_file($tmpPath, $rutaFisica)) {
                throw new RuntimeException('No se pudo guardar el archivo "' . $nombreSeguro . '" (revisa permisos de escritura en storage/borradores).');
            }

            $mime = trim((string) ($archivo['type'] ?? ''));
            if ($finfo) {
                $detectado = @finfo_file($finfo, $rutaFisica);
                if (is_string($detectado) && trim($detectado) !== '') {
                    $mime = trim($detectado);
                }
            }
            if ($mime === '' && $ext === 'pdf') {
                $mime = 'application/pdf';
            } elseif ($mime === '') {
                $mime = 'application/octet-stream';
            }

            $guardados[] = Borradores_RegistrarAdjunto(
                $borradorId,
                $usuarioId,
                $nombreSeguro,
                $subCarpetaRel . '/' . $nombreDisco,
                $mime,
                $tamano,
                false,
                $nombreDisco
            );
            $totalActual += $tamano;
        }
    } finally {
        $finfo = null;
    }

    return $guardados;
}

/* ===== Imágenes base64 del cuerpo ===== */

function Borradores_ExtraerImagenesBase64(string $cuerpoHtml, int $borradorId, int $usuarioId): array
{
    $imagenesGuardadas = [];
    if ($cuerpoHtml === '' || stripos($cuerpoHtml, 'data:image/') === false) {
        return ['html' => $cuerpoHtml, 'imagenes' => $imagenesGuardadas];
    }

    $subCarpetaRel = "storage/borradores/{$usuarioId}/{$borradorId}/inline";
    $dirDestino = rtrim(Borradores_RaizProyecto(), '/\\') . '/' . $subCarpetaRel;

    if (!is_dir($dirDestino) && !mkdir($dirDestino, 0775, true) && !is_dir($dirDestino)) {
        throw new RuntimeException('No se pudo crear el directorio de imágenes del borrador.');
    }

    // SVG excluido a propósito: puede contener scripts y se serviría desde una URL pública.
    $extMap = [
        'jpeg' => 'jpg',
        'jpg'  => 'jpg',
        'png'  => 'png',
        'gif'  => 'gif',
        'webp' => 'webp',
        'bmp'  => 'bmp',
    ];
    $mimeMap = [
        'jpg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'bmp' => 'image/bmp',
    ];

    // Imágenes en línea ya guardadas, por ruta: la misma imagen no se guarda dos veces.
    $existentes = [];
    foreach (Borradores_ObtenerAdjuntos($borradorId, $usuarioId) as $adj) {
        if (!empty($adj['es_inline'])) {
            $existentes[$adj['ruta_relativa']] = $adj;
        }
    }

    $htmlActualizado = preg_replace_callback(
        '/(<img\b[^>]*?(?<![\w-])src=["\'])(data:image\/([a-zA-Z0-9+.-]+);base64,([^"\']+))(["\'][^>]*>)/i',
        function ($matches) use ($dirDestino, $subCarpetaRel, $borradorId, $usuarioId, $extMap, $mimeMap, &$existentes, &$imagenesGuardadas) {
            $prefijo = $matches[1];
            $subtipo = strtolower((string) $matches[3]);
            $base64Data = preg_replace('/\s+/', '', str_replace(' ', '+', (string) $matches[4])) ?? '';
            $sufijo = $matches[5];

            if (!isset($extMap[$subtipo])) {
                return $matches[0];
            }

            $binario = base64_decode($base64Data, true);
            if ($binario === false || strlen($binario) === 0 || strlen($binario) > BORRADORES_MAX_ARCHIVO_BYTES) {
                return $matches[0];
            }

            // Debe ser realmente una imagen.
            if (function_exists('getimagesizefromstring') && @getimagesizefromstring($binario) === false) {
                return $matches[0];
            }

            $ext = $extMap[$subtipo];
            $nombreDisco = 'img_' . md5($binario) . '.' . $ext;
            $rutaFisica = $dirDestino . '/' . $nombreDisco;
            $rutaRelativa = $subCarpetaRel . '/' . $nombreDisco;

            if (!is_file($rutaFisica) && file_put_contents($rutaFisica, $binario) === false) {
                return $matches[0];
            }

            if (isset($existentes[$rutaRelativa])) {
                $registro = $existentes[$rutaRelativa];
            } else {
                $registro = Borradores_RegistrarAdjunto(
                    $borradorId,
                    $usuarioId,
                    $nombreDisco,          // coincide con el nombre del src para que el envío pueda emparejarla
                    $rutaRelativa,
                    $mimeMap[$ext] ?? 'image/' . $ext,
                    strlen($binario),
                    true,
                    $nombreDisco
                );
                $existentes[$rutaRelativa] = $registro;
            }

            $imagenesGuardadas[$rutaRelativa] = $registro;

            return $prefijo . $registro['url'] . $sufijo;
        },
        $cuerpoHtml
    );

    return [
        'html'     => is_string($htmlActualizado) ? $htmlActualizado : $cuerpoHtml,
        'imagenes' => array_values($imagenesGuardadas),
    ];
}