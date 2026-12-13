<?php

declare(strict_types=1);

trait IonosMimeTrait
{
    private function recorrerEstructuraMime(
        int $uid,
        object $part,
        string $partNumber,
        string $dirMensaje,
        string $carpetaSlug,
        array &$extraccion
    ): void {
        if ($this->conexion === null) {
            return;
        }

        $tipoPrimario = (int) ($part->type ?? 0);
        $subtipo = preg_replace('/[^a-z0-9.+-]/', '', strtolower((string) ($part->subtype ?? ''))) ?? '';
        $disposicion = strtolower((string) ($part->disposition ?? ''));
        $nombreOriginal = $this->obtenerNombreAdjunto($part);
        $cid = !empty($part->id) ? trim((string) $part->id, " \t\n\r\0\x0B<>") : '';

        // Un correo adjunto (.eml) se guarda completo; no se recorre como si fuera el cuerpo.
        $esMensajeAdjunto = $tipoPrimario === 2 && $partNumber !== ''
            && ($disposicion === 'attachment' || $nombreOriginal !== '');

        if (!$esMensajeAdjunto && !empty($part->parts) && is_array($part->parts)) {
            foreach ($part->parts as $indice => $subPart) {
                if (!is_object($subPart)) {
                    continue;
                }
                $numSub = $partNumber === ''
                    ? (string) ($indice + 1)
                    : $partNumber . '.' . ($indice + 1);
                $this->recorrerEstructuraMime($uid, $subPart, $numSub, $dirMensaje, $carpetaSlug, $extraccion);
            }
            return;
        }

        $seccion = $partNumber === '' ? '1' : $partNumber;
        $contenidoRaw = @imap_fetchbody($this->conexion, $uid, $seccion, FT_UID | FT_PEEK);
        if ($contenidoRaw === false || $contenidoRaw === '') {
            return;
        }

        $encoding = $esMensajeAdjunto ? 0 : (int) ($part->encoding ?? 0);
        $contenido = $this->decodificarCuerpo((string) $contenidoRaw, $encoding);
        $mime = $this->mapaTipoMime($tipoPrimario) . '/' . ($subtipo !== '' ? $subtipo : 'octet-stream');

        // Inline: imagen con Content-ID que no está marcada como adjunto.
        $esInline = $tipoPrimario === 5 && $cid !== '' && $disposicion !== 'attachment';
        // Adjunto: cualquier parte con nombre, marcada como attachment, o que no sea texto/multipart.
        $esAdjunto = !$esInline && (
            $disposicion === 'attachment'
            || $nombreOriginal !== ''
            || $esMensajeAdjunto
            || ($tipoPrimario !== 0 && $tipoPrimario !== 1)
        );

        if ($esAdjunto || $esInline) {
            if ($nombreOriginal === '') {
                $ext = $esMensajeAdjunto ? 'eml' : ($subtipo !== '' ? $subtipo : 'bin');
                $nombreOriginal = ($esInline ? 'imagen_' : 'adjunto_') . str_replace('.', '_', $seccion) . '.' . $ext;
            } elseif ($esMensajeAdjunto && pathinfo($nombreOriginal, PATHINFO_EXTENSION) === '') {
                $nombreOriginal .= '.eml';
            }
            if ($esMensajeAdjunto) {
                $mime = 'message/rfc822';
            }

            $subcarpeta = $esInline ? 'inline' : 'archivos';
            // El prefijo con la sección evita que dos adjuntos con el mismo nombre se sobrescriban.
            $nombreGuardado = str_replace('.', '-', $seccion) . '_' . $this->nombreDiscoSeguro($nombreOriginal);

            $carpetaDestino = rtrim($dirMensaje, '/\\') . DIRECTORY_SEPARATOR . $subcarpeta;
            if (!is_dir($carpetaDestino) && !@mkdir($carpetaDestino, 0775, true) && !is_dir($carpetaDestino)) {
                error_log('[IonosSync] No se pudo crear: ' . $carpetaDestino);
                return;
            }

            $rutaCompleta = $carpetaDestino . DIRECTORY_SEPARATOR . $nombreGuardado;
            if (@file_put_contents($rutaCompleta, $contenido) === false) {
                error_log('[IonosSync] No se pudo escribir el adjunto: ' . $rutaCompleta);
                return;
            }

            $rutaRelativa = $carpetaSlug . '/' . $uid . '/' . $subcarpeta . '/' . $nombreGuardado;
            $urlBase = isset($this->urlBaseAdjuntos) && is_string($this->urlBaseAdjuntos)
                ? rtrim($this->urlBaseAdjuntos, '/')
                : '';
            $urlPublica = $urlBase !== ''
                ? $urlBase . '/' . $carpetaSlug . '/' . $uid . '/' . $subcarpeta . '/' . rawurlencode($nombreGuardado)
                : '';

            $meta = [
                'nombre_original' => $nombreOriginal,
                'nombre_guardado' => $nombreGuardado,
                'ruta_relativa'   => $rutaRelativa,
                'ruta_fisica'     => $rutaCompleta,
                'url_publica'     => $urlPublica,
                'mime_type'       => $mime,
                'tamano_bytes'    => strlen($contenido),
                'es_inline'       => $esInline,
                'cid'             => $cid,
            ];

            if ($esInline) {
                $extraccion['inline'][] = $meta;
            } else {
                $extraccion['adjuntos'][] = $meta;
            }
            return;
        }

        if ($tipoPrimario === 0) {
            $charset = $this->obtenerParametroMime($part, 'charset') ?: 'UTF-8';
            if (strtoupper($charset) !== 'UTF-8' && function_exists('mb_convert_encoding')) {
                try {
                    $convertido = @mb_convert_encoding($contenido, 'UTF-8', $charset);
                    if (is_string($convertido) && $convertido !== '') {
                        $contenido = $convertido;
                    }
                } catch (\Throwable $e) {
                    // charset desconocido: se deja el contenido tal cual
                }
            }

            if ($subtipo === 'html') {
                $extraccion['html'] .= $contenido;
            } else {
                $extraccion['texto'] .= $contenido . "\n";
            }
        }
    }

    private function decodificarCuerpo(string $cuerpo, int $encoding): string
    {
        return match ($encoding) {
            3 => $this->decodificarBase64($cuerpo),
            4 => quoted_printable_decode($cuerpo),
            default => $cuerpo,
        };
    }

    private function decodificarBase64(string $cuerpo): string
    {
        $limpio = preg_replace('/\s+/', '', $cuerpo) ?? $cuerpo;
        $r = base64_decode($limpio, true);
        if ($r === false) {
            $r = base64_decode($limpio, false);   // tolerante con basura al final
        }
        return $r === false ? '' : $r;
    }

    private function decodificarTextoMime(string $texto): string
    {
        if ($texto === '') {
            return '';
        }
        $elementos = @imap_mime_header_decode($texto);
        if (!is_array($elementos) || empty($elementos)) {
            return $texto;
        }

        $salida = '';
        foreach ($elementos as $el) {
            $charset = strtoupper((string) ($el->charset ?? 'DEFAULT'));
            $txt = (string) ($el->text ?? '');
            if ($charset !== 'DEFAULT' && $charset !== 'UTF-8' && function_exists('mb_convert_encoding')) {
                try {
                    $conv = @mb_convert_encoding($txt, 'UTF-8', $charset);
                    if (is_string($conv) && $conv !== '') {
                        $txt = $conv;
                    }
                } catch (\Throwable $e) {
                    // charset desconocido
                }
            }
            $salida .= $txt;
        }
        return $salida;
    }

    private function obtenerParametroMime(object $part, string $atributo): string
    {
        $objetivo = strtolower($atributo);
        foreach (['parameters', 'dparameters'] as $listaKey) {
            if (empty($part->$listaKey) || !is_array($part->$listaKey)) {
                continue;
            }
            foreach ($part->$listaKey as $param) {
                if (is_object($param) && isset($param->attribute) && strtolower((string) $param->attribute) === $objetivo) {
                    return (string) ($param->value ?? '');
                }
            }
        }
        return '';
    }

    private function obtenerNombreAdjunto(object $part): string
    {
        foreach (['filename', 'name'] as $attr) {
            $valor = trim($this->obtenerParametroMimeCompleto($part, $attr));
            if ($valor !== '') {
                return trim($this->decodificarTextoMime($valor));
            }
        }
        return '';
    }

    /** Soporta nombre simple y RFC 2231 (filename*, filename*0*, filename*1*...). */
    private function obtenerParametroMimeCompleto(object $part, string $atributo): string
    {
        $objetivo = strtolower($atributo);

        foreach (['dparameters', 'parameters'] as $lista) {
            if (empty($part->$lista) || !is_array($part->$lista)) {
                continue;
            }

            $simple = '';
            $trozos = [];

            foreach ($part->$lista as $param) {
                if (!is_object($param)) {
                    continue;
                }
                $attr = strtolower((string) ($param->attribute ?? ''));
                $val = (string) ($param->value ?? '');

                if ($attr === $objetivo) {
                    $simple = $val;
                    continue;
                }
                if (preg_match('/^' . preg_quote($objetivo, '/') . '\*(\d+)?(\*)?$/', $attr, $m)) {
                    $trozos[(int) ($m[1] ?? 0)] = ['v' => $val, 'enc' => !empty($m[2])];
                }
            }

            if ($trozos) {
                ksort($trozos);
                $texto = '';
                $charset = 'UTF-8';
                foreach ($trozos as $i => $t) {
                    $v = $t['v'];
                    if ($t['enc']) {
                        if ($i === 0 && preg_match("/^([^']*)'[^']*'(.*)$/s", $v, $mm)) {
                            $charset = $mm[1] !== '' ? $mm[1] : 'UTF-8';
                            $v = $mm[2];
                        }
                        $v = rawurldecode($v);
                    }
                    $texto .= $v;
                }
                if (strtoupper($charset) !== 'UTF-8') {
                    try {
                        $conv = @mb_convert_encoding($texto, 'UTF-8', $charset);
                        if (is_string($conv) && $conv !== '') {
                            $texto = $conv;
                        }
                    } catch (\Throwable $e) {
                        // se deja tal cual
                    }
                }
                return $texto;
            }

            if ($simple !== '') {
                return $simple;
            }
        }

        return '';
    }

    private function mapaTipoMime(int $tipo): string
    {
        return match ($tipo) {
            0 => 'text',
            1 => 'multipart',
            2 => 'message',
            3 => 'application',
            4 => 'audio',
            5 => 'image',
            6 => 'video',
            default => 'application',
        };
    }

    private function sanitizarNombreArchivo(string $nombre): string
    {
        $limpio = preg_replace('/[^\w.\- ()]/u', '_', basename($nombre)) ?? 'adjunto';
        $limpio = trim($limpio, " \t\n\r\0\x0B.");
        return $limpio !== '' ? $limpio : 'adjunto';
    }

    /** Evita guardar ejecutables con su extensión real dentro de una carpeta que podría ser pública. */
    private function nombreDiscoSeguro(string $nombre): string
    {
        $limpio = $this->sanitizarNombreArchivo($nombre);
        $ext = strtolower(pathinfo($limpio, PATHINFO_EXTENSION));
        $bloqueadas = [
            'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phtml', 'phar', 'phps', 'pht',
            'pl', 'py', 'cgi', 'sh', 'bat', 'cmd', 'exe', 'com', 'jsp', 'asp', 'aspx', 'htaccess',
        ];
        return in_array($ext, $bloqueadas, true) ? $limpio . '.bin' : $limpio;
    }
}