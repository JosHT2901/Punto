<?php

function Correo_RecolectarArchivosBase(array $data, int $borradorId = 0, int $usuarioId = 0, array &$errores = []): array
{
    $archivos = [];
    $vistos = [];
    $totalBytes = 0;

    $agregar = static function (
        string $rutaFisica,
        string $nombreOriginal = '',
        string $mimeType = '',
        bool $esInline = false,
        string $origen = 'subido'
    ) use (&$archivos, &$vistos, &$errores, &$totalBytes): void {
        if ($rutaFisica === '' || !is_file($rutaFisica)) {
            return;
        }

        $nombreLimpio = basename($nombreOriginal !== '' ? $nombreOriginal : basename($rutaFisica));
        $nombreLimpio = preg_replace('/[^a-zA-Z0-9._-]/', '_', $nombreLimpio) ?: 'archivo';
        $tamano = (int) (@filesize($rutaFisica) ?: 0);

        if ($tamano > CORREO_MAX_ARCHIVO_BYTES) {
            $errores[] = "«{$nombreLimpio}» supera el máximo de " . (int) (CORREO_MAX_ARCHIVO_BYTES / 1048576) . ' MB.';
            return;
        }

        $hash = @md5_file($rutaFisica) ?: '';
        $clave = strtolower($nombreLimpio . '|' . $tamano . '|' . $hash);
        if (isset($vistos[$clave])) {
            return;
        }

        if ($totalBytes + $tamano > CORREO_MAX_TOTAL_BYTES) {
            $errores[] = "«{$nombreLimpio}» excede el total permitido de " . (int) (CORREO_MAX_TOTAL_BYTES / 1048576) . ' MB.';
            return;
        }

        $vistos[$clave] = true;
        $totalBytes += $tamano;

        $tipo = trim($mimeType);
        if (($tipo === '' || $tipo === 'application/octet-stream') && function_exists('mime_content_type')) {
            $detectado = (string) (@mime_content_type($rutaFisica) ?: '');
            if ($detectado !== '') {
                $tipo = $detectado;
            }
        }

        $archivos[] = [
            'ruta'      => $rutaFisica,
            'nombre'    => $nombreLimpio,
            'tipo'      => $tipo,
            'tamano'    => $tamano,
            'hash'      => $hash,
            'es_inline' => $esInline,
            'es_imagen' => Correo_EsImagenBase($rutaFisica, $nombreLimpio, $tipo),
            'origen'    => $origen,
        ];
    };

    // Adjuntos del borrador en BD.
    $bdAdjuntosPorNombre = [];
    $bdAdjuntosLista = [];
    if ($borradorId > 0 && function_exists('Consultar_PDO')) {
        try {
            $rowsDraft = Consultar_PDO(
                'SELECT nombre_original, nombre_guardado, ruta_relativa, mime_type, es_inline
                 FROM correos_borradores_adjuntos
                 WHERE borrador_id = :borrador_id',
                [':borrador_id' => $borradorId]
            );
            if (is_array($rowsDraft)) {
                $bdAdjuntosLista = $rowsDraft;
                foreach ($rowsDraft as $dRow) {
                    $k1 = strtolower(trim((string) ($dRow['nombre_original'] ?? '')));
                    $k2 = strtolower(trim((string) ($dRow['nombre_guardado'] ?? '')));
                    if ($k1 !== '') {
                        $bdAdjuntosPorNombre[$k1] = $dRow;
                    }
                    if ($k2 !== '') {
                        $bdAdjuntosPorNombre[$k2] = $dRow;
                    }
                }
            }
        } catch (Throwable $e) {
            error_log('[Enviar_Correo_General] Error leyendo adjuntos de borrador #' . $borradorId . ': ' . $e->getMessage());
        }
    }

    $clienteEnvioLista = array_key_exists('adjuntos_guardados', $data) || array_key_exists('adjuntos', $data);
    $guardadosRaw = $data['adjuntos_guardados'] ?? ($data['adjuntos'] ?? []);
    if (is_string($guardadosRaw) && trim($guardadosRaw) !== '') {
        $dec = json_decode($guardadosRaw, true);
        $guardadosRaw = (json_last_error() === JSON_ERROR_NONE && is_array($dec)) ? $dec : [];
    }

    if (is_array($guardadosRaw) && !empty($guardadosRaw)) {
        foreach ($guardadosRaw as $adj) {
            if (!is_array($adj)) {
                continue;
            }
            $nombreItem = (string) ($adj['nombre_original'] ?? ($adj['nombre'] ?? ($adj['name'] ?? ($adj['archivo'] ?? ''))));
            $candidata = (string) ($adj['ruta_relativa'] ?? ($adj['ruta'] ?? ($adj['path'] ?? ($adj['url'] ?? ($adj['nombre_guardado'] ?? '')))));
            $esInlineItem = !empty($adj['es_inline']) || !empty($adj['inline']);

            if ($candidata === '' && $nombreItem !== '' && isset($bdAdjuntosPorNombre[strtolower(trim($nombreItem))])) {
                $candidata = (string) ($bdAdjuntosPorNombre[strtolower(trim($nombreItem))]['ruta_relativa'] ?? '');
            }

            $rutaFisica = Correo_ResolverRutaAdjuntoBase($candidata, $borradorId, $usuarioId);

            // Si la ruta guardada no resolvió, se intenta por nombre dentro de la carpeta del borrador.
            if ($rutaFisica === '' && $nombreItem !== '') {
                $rutaFisica = Correo_ResolverRutaAdjuntoBase($nombreItem, $borradorId, $usuarioId);
            }

            // Y por último con lo que dice la BD para ese archivo.
            if ($rutaFisica === '') {
                $claves = array_filter([
                    strtolower(trim($nombreItem)),
                    strtolower(trim(basename($candidata))),
                ]);
                foreach ($claves as $k) {
                    if (!isset($bdAdjuntosPorNombre[$k])) {
                        continue;
                    }
                    $filaBd = $bdAdjuntosPorNombre[$k];
                    foreach (['ruta_relativa', 'nombre_guardado', 'nombre_original'] as $campo) {
                        $rutaFisica = Correo_ResolverRutaAdjuntoBase((string) ($filaBd[$campo] ?? ''), $borradorId, $usuarioId);
                        if ($rutaFisica !== '') {
                            if (!empty($filaBd['nombre_original'])) {
                                $nombreItem = (string) $filaBd['nombre_original'];
                            }
                            break 2;
                        }
                    }
                }
            }

            if ($rutaFisica !== '') {
                $agregar(
                    $rutaFisica,
                    $nombreItem !== '' ? $nombreItem : basename($rutaFisica),
                    (string) ($adj['mime_type'] ?? ($adj['tipo'] ?? ($adj['type'] ?? ''))),
                    $esInlineItem,
                    'borrador'
                );
            } elseif (!$esInlineItem && ($candidata !== '' || $nombreItem !== '')) {
                error_log('[Correo][adjunto no encontrado] nombre=' . $nombreItem
                    . ' candidata=' . $candidata
                    . ' borradorId=' . $borradorId
                    . ' usuarioId=' . $usuarioId
                    . ' bases=' . json_encode(array_map(static fn($b) => [$b, is_dir($b)], Correo_BasesProyecto()))
                    . ' dirs=' . json_encode(array_map(static fn($d) => [$d, is_dir($d)], Correo_DirectoriosBorrador($borradorId, $usuarioId))));

                // Una imagen en línea que ya no existe no bloquea el envío; un adjunto normal sí.
                $errores[] = 'No se encontró el adjunto guardado «' . ($nombreItem !== '' ? $nombreItem : $candidata) . '».';
            }
        }
    }

    // Respaldo desde la BD del borrador SOLO si el cliente no envió la lista.
    // Las imágenes en línea no se toman aquí: se incrustan por su URL en el cuerpo.
    if (!$clienteEnvioLista && empty($archivos) && !empty($bdAdjuntosLista)) {
        foreach ($bdAdjuntosLista as $dRow) {
            if (!empty($dRow['es_inline'])) {
                continue;
            }
            $rutaFisica = Correo_ResolverRutaAdjuntoBase((string) ($dRow['ruta_relativa'] ?? ''), $borradorId, $usuarioId);
            if ($rutaFisica === '') {
                $rutaFisica = Correo_ResolverRutaAdjuntoBase((string) ($dRow['nombre_guardado'] ?? ''), $borradorId, $usuarioId);
            }
            if ($rutaFisica !== '') {
                $agregar(
                    $rutaFisica,
                    (string) ($dRow['nombre_original'] ?? basename($rutaFisica)),
                    (string) ($dRow['mime_type'] ?? ''),
                    false,
                    'borrador'
                );
            }
        }
    }

    if (!empty($_FILES) && is_array($_FILES)) {
        foreach ($_FILES as $entry) {
            if (!is_array($entry) || !isset($entry['name'])) {
                continue;
            }

            if (is_array($entry['name'])) {
                foreach ($entry['name'] as $idx => $nombreOrig) {
                    $err = (int) ($entry['error'][$idx] ?? UPLOAD_ERR_NO_FILE);
                    $tmp = (string) ($entry['tmp_name'][$idx] ?? '');
                    if ($err === UPLOAD_ERR_OK && $tmp !== '' && is_uploaded_file($tmp)) {
                        $agregar($tmp, (string) $nombreOrig, (string) ($entry['type'][$idx] ?? ''), false, 'subido');
                    } elseif ($err !== UPLOAD_ERR_OK && $err !== UPLOAD_ERR_NO_FILE) {
                        $errores[] = '«' . (string) $nombreOrig . '»: ' . Correo_MensajeErrorSubida($err) . '.';
                    }
                }
            } elseif (is_string($entry['name']) && $entry['name'] !== '') {
                $err = (int) ($entry['error'] ?? UPLOAD_ERR_NO_FILE);
                $tmp = (string) ($entry['tmp_name'] ?? '');
                if ($err === UPLOAD_ERR_OK && $tmp !== '' && is_uploaded_file($tmp)) {
                    $agregar($tmp, $entry['name'], (string) ($entry['type'] ?? ''), false, 'subido');
                } elseif ($err !== UPLOAD_ERR_OK && $err !== UPLOAD_ERR_NO_FILE) {
                    $errores[] = '«' . $entry['name'] . '»: ' . Correo_MensajeErrorSubida($err) . '.';
                }
            }
        }
    }

    return $archivos;
}