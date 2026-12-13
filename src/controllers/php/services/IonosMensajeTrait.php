<?php

declare(strict_types=1);

trait IonosMensajeTrait
{
    public function obtenerMensajePorUid(int $uid, string $carpeta = 'inbox'): ?array
    {
        $this->conectar($carpeta);

        if ($this->conexion === null) {
            return null;
        }

        $msgNum = imap_msgno($this->conexion, $uid);
        if ($msgNum <= 0) {
            return null;
        }

        $overviewArr = @imap_fetch_overview($this->conexion, (string) $uid, FT_UID);
        $overview = is_array($overviewArr) && isset($overviewArr[0]) ? $overviewArr[0] : null;
        $headerInfo = @imap_headerinfo($this->conexion, $msgNum);
        $estructura = @imap_fetchstructure($this->conexion, $uid, FT_UID);

        if ($estructura === false || !is_object($estructura)) {
            return null;
        }

        $carpetaSlug = $this->normalizarCarpetaSlug($carpeta);

        $asunto = isset($overview->subject)
            ? $this->decodificarTextoMime((string) $overview->subject)
            : (isset($headerInfo->subject) ? $this->decodificarTextoMime((string) $headerInfo->subject) : '(Sin asunto)');
        $asunto = trim($asunto) !== '' ? trim($asunto) : '(Sin asunto)';

        $deTexto = isset($overview->from)
            ? $this->decodificarTextoMime((string) $overview->from)
            : (isset($headerInfo->fromaddress) ? $this->decodificarTextoMime((string) $headerInfo->fromaddress) : '');
        $deTexto = trim($deTexto);

        $deEmail = '';
        if (!empty($headerInfo->from[0]->mailbox) && !empty($headerInfo->from[0]->host)) {
            $deEmail = trim($headerInfo->from[0]->mailbox . '@' . $headerInfo->from[0]->host);
        } elseif (preg_match('/<([^>@\s]+@[^>@\s]+\.[^>@\s]+)>/', $deTexto, $m)) {
            $deEmail = trim($m[1]);
        } elseif (filter_var($deTexto, FILTER_VALIDATE_EMAIL)) {
            $deEmail = $deTexto;
        }

        $paraTexto = isset($overview->to)
            ? $this->decodificarTextoMime((string) $overview->to)
            : (isset($headerInfo->toaddress) ? $this->decodificarTextoMime((string) $headerInfo->toaddress) : '');

        $ccTexto = isset($headerInfo->ccaddress)
            ? $this->decodificarTextoMime((string) $headerInfo->ccaddress)
            : '';

        $fechaTexto = (string) ($overview->date ?? ($headerInfo->date ?? ''));
        $timestamp = strtotime($fechaTexto) ?: time();
        $fechaSql = date('Y-m-d H:i:s', $timestamp);

        $messageId = trim((string) ($overview->message_id ?? ($headerInfo->message_id ?? '')));
        $leido = !empty($overview->seen) ? 1 : 0;
        $destacado = !empty($overview->flagged) ? 1 : 0;

        $dirMensaje = $this->storageBaseDir . DIRECTORY_SEPARATOR . $carpetaSlug . DIRECTORY_SEPARATOR . $uid;

        $extraccion = [
            'html'     => '',
            'texto'    => '',
            'adjuntos' => [],
            'inline'   => [],
        ];

        $this->recorrerEstructuraMime($uid, $estructura, '', $dirMensaje, $carpetaSlug, $extraccion);

        $cuerpoHtml = (string) $extraccion['html'];
        $this->reclasificarInlineNoReferenciadas($extraccion, $cuerpoHtml);

        foreach ($extraccion['inline'] as $imgInline) {
            $cid = trim((string) ($imgInline['cid'] ?? ''));
            if ($cid === '') {
                continue;
            }

            $urlPublica = (string) ($imgInline['url_publica'] ?? '');
            $mime = (string) ($imgInline['mime_type'] ?? 'image/png');
            $rutaFisica = $this->resolverRutaInlineFisica($imgInline);

            $destino = $urlPublica !== ''
                ? $urlPublica
                : $this->dataUriDesdeArchivo($rutaFisica, $mime);

            if ($destino === '') {
                continue;
            }

            $patron = '/cid:' . preg_quote($cid, '/') . '(?=["\'\s>&?#]|$)/i';
            $cuerpoHtml = preg_replace_callback(
                $patron,
                static fn(array $m): string => $destino,
                $cuerpoHtml
            ) ?? $cuerpoHtml;
        }

        $cuerpoTexto = trim((string) $extraccion['texto']);
        if ($cuerpoHtml === '' && $cuerpoTexto !== '') {
            $cuerpoHtml = nl2br(htmlspecialchars($cuerpoTexto, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'));
        }

        $baseSnippet = $cuerpoTexto !== '' ? $cuerpoTexto : strip_tags($cuerpoHtml);
        $baseSnippet = trim(preg_replace('/\s+/', ' ', html_entity_decode($baseSnippet, ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?? '');
        $snippet = mb_substr($baseSnippet, 0, 240, 'UTF-8');

        $todosArchivos = array_merge($extraccion['adjuntos'], $extraccion['inline']);
        $tieneAdjuntos = !empty($extraccion['adjuntos']) ? 1 : 0;

        return [
            'imap_uid'       => $uid,
            'message_id'     => $messageId !== '' ? $messageId : null,
            'de_texto'       => $deTexto,
            'de_email'       => $deEmail,
            'para_texto'     => $paraTexto !== '' ? trim($paraTexto) : null,
            'cc_texto'       => $ccTexto !== '' ? trim($ccTexto) : null,
            'asunto'         => $asunto,
            'snippet'        => $snippet,
            'cuerpo_html'    => $cuerpoHtml !== '' ? $cuerpoHtml : null,
            'cuerpo_texto'   => $cuerpoTexto !== '' ? $cuerpoTexto : null,
            'leido'          => $leido,
            'destacado'      => $destacado,
            'tiene_adjuntos' => $tieneAdjuntos,
            'fecha_mensaje'  => $fechaSql,
            'archivos'       => $todosArchivos,
        ];
    }

    /** Imágenes con Content-ID que el HTML no usa: se tratan como adjuntos normales. */
    private function reclasificarInlineNoReferenciadas(array &$extraccion, string $html): void
    {
        $quedan = [];
        foreach (($extraccion['inline'] ?? []) as $img) {
            $cid = trim((string) ($img['cid'] ?? ''));
            $referenciada = $cid !== '' && $html !== '' &&
                preg_match('/cid:' . preg_quote($cid, '/') . '(?=["\'\s>&?#]|$)/i', $html) === 1;

            if ($referenciada) {
                $quedan[] = $img;
            } else {
                $img['es_inline'] = false;
                $extraccion['adjuntos'][] = $img;
            }
        }
        $extraccion['inline'] = $quedan;
    }

    private function resolverRutaInlineFisica(array $imgInline): string
    {
        if (!empty($imgInline['ruta_fisica']) && is_string($imgInline['ruta_fisica']) && is_file($imgInline['ruta_fisica'])) {
            return $imgInline['ruta_fisica'];
        }

        $rel = ltrim(str_replace('\\', '/', trim((string) ($imgInline['ruta_relativa'] ?? ''))), '/');
        if ($rel === '') {
            return '';
        }

        if (method_exists($this, 'rutaFisicaSegura')) {
            $segura = $this->rutaFisicaSegura($rel);
            if (is_string($segura) && $segura !== '' && is_file($segura)) {
                return $segura;
            }
        }

        $base = rtrim((string) ($this->storageBaseDir ?? ''), '/\\');
        if ($base === '') {
            return '';
        }

        $candidata = $base . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
        return is_file($candidata) ? $candidata : '';
    }

    private function dataUriDesdeArchivo(string $ruta, string $mime): string
    {
        if ($ruta === '' || !is_file($ruta)) {
            return '';
        }
        if (stripos($mime, 'image/') !== 0 || !preg_match('#^image/(png|jpe?g|gif|webp|bmp)$#i', $mime)) {
            return '';
        }
        $tamano = filesize($ruta);
        if ($tamano === false || $tamano <= 0 || $tamano > 2 * 1024 * 1024) {
            return '';
        }
        $bin = @file_get_contents($ruta);
        return ($bin === false || $bin === '')
            ? ''
            : 'data:' . $mime . ';base64,' . base64_encode($bin);
    }
}