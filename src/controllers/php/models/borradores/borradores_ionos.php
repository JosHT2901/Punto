<?php

/**
 * Sincronización de borradores con IONOS (carpeta de borradores por IMAP).
 * El borrador sigue guardándose en la BD y en storage/ como siempre; esto solo añade la copia en IONOS.
 * Un fallo aquí NUNCA hace fallar el guardado local: se devuelve en la respuesta como ['ok' => false, 'error' => ...].
 */

/** Añade a correos_borradores las columnas que guardan dónde quedó la copia en IONOS. */
function Borradores_AsegurarColumnasIonos(): void
{
    static $listo = false;
    if ($listo) {
        return;
    }

    $col = Consultar_PDO(
        'SELECT COUNT(*) AS n
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = "correos_borradores"
           AND COLUMN_NAME = "ionos_uid"'
    );
    $existe = is_array($col) && !empty($col[0]) && (int) ($col[0]['n'] ?? 0) > 0;

    if (!$existe) {
        Consultar_PDO(
            'ALTER TABLE `correos_borradores`
             ADD COLUMN `ionos_uid` BIGINT(20) UNSIGNED NULL DEFAULT NULL,
             ADD COLUMN `ionos_uidvalidity` BIGINT(20) UNSIGNED NULL DEFAULT NULL'
        );
    }

    $listo = true;
}

/**
 * ÚNICO PUNTO A COMPLETAR: devuelve el IonosSyncService de la cuenta de este usuario.
 * Debe construirlo igual que lo hace el controlador de correo IONOS (mismo $config y mismas rutas).
 * Mientras devuelva null, los borradores se guardan solo en local.
 */
function Borradores_CrearServicioIonos(int $usuarioId): ?IonosSyncService
{
    // Ejemplo (ajusta a tu controlador):
    // $config = <la misma configuración que usa el controlador de correo IONOS para $usuarioId>;
    // return new IonosSyncService($config, $storageBaseDir, $urlBaseAdjuntos);
    return null;
}

/* ---------- Construcción del mensaje MIME ---------- */

function Borradores_CabeceraMime(string $texto): string
{
    if ($texto === '' || preg_match('/^[\x20-\x7E]*$/', $texto)) {
        return $texto;
    }

    return function_exists('mb_encode_mimeheader')
        ? mb_encode_mimeheader($texto, 'UTF-8', 'B', "\r\n")
        : '=?UTF-8?B?' . base64_encode($texto) . '?=';
}

/** Acepta "a@b.com", {email, nombre} u otras variantes, y devuelve direcciones válidas listas para la cabecera. */
function Borradores_FormatearDirecciones($lista): string
{
    $salida = [];

    foreach (Borradores_DecodificarListaJson($lista) as $item) {
        $email = '';
        $nombre = '';

        if (is_string($item)) {
            $email = trim($item);
        } elseif (is_array($item)) {
            $email = trim((string) ($item['email'] ?? $item['correo'] ?? $item['address'] ?? $item['direccion'] ?? ''));
            $nombre = trim((string) ($item['nombre'] ?? $item['name'] ?? ''));
        }

        // "Nombre <a@b.com>" dentro de un string
        if ($nombre === '' && preg_match('/^(.*)<([^>]+)>\s*$/', $email, $m)) {
            $nombre = trim($m[1], " \t\"");
            $email = trim($m[2]);
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            continue;
        }

        $salida[] = $nombre !== ''
            ? '"' . str_replace(['\\', '"'], ['\\\\', '\\"'], Borradores_CabeceraMime($nombre)) . '" <' . $email . '>'
            : $email;
    }

    return implode(', ', $salida);
}

function Borradores_ParteMime(array $cabeceras, string $cuerpo): string
{
    $txt = '';
    foreach ($cabeceras as $k => $v) {
        $txt .= $k . ': ' . $v . "\r\n";
    }
    return $txt . "\r\n" . $cuerpo;
}

function Borradores_Multipart(string $subtipo, array $partes): string
{
    $b = '=_' . bin2hex(random_bytes(12));
    $cuerpo = '';
    foreach ($partes as $p) {
        $cuerpo .= '--' . $b . "\r\n" . $p . "\r\n";
    }
    $cuerpo .= '--' . $b . "--\r\n";

    return Borradores_ParteMime(
        ['Content-Type' => 'multipart/' . $subtipo . '; boundary="' . $b . '"'],
        $cuerpo
    );
}

function Borradores_ParteTexto(string $subtipo, string $contenido): string
{
    $contenido = str_replace(["\r\n", "\r"], "\n", $contenido);
    $contenido = str_replace("\n", "\r\n", $contenido);

    return Borradores_ParteMime(
        [
            'Content-Type'              => 'text/' . $subtipo . '; charset=UTF-8',
            'Content-Transfer-Encoding' => 'base64',
        ],
        chunk_split(base64_encode($contenido), 76, "\r\n")
    );
}

/**
 * @param array $borrador Fila de correos_borradores.
 * @return string Mensaje RFC 822 completo (con CRLF) listo para imap_append.
 */
function Borradores_ConstruirMimeIonos(array $borrador, array $adjuntos, string $from, string $messageId): string
{
    $html = (string) ($borrador['cuerpo_html'] ?? '');
    $texto = (string) ($borrador['cuerpo_texto'] ?? '');
    $raiz = rtrim(Borradores_RaizProyecto(), '/\\');

    $inline = [];
    $archivos = [];

    foreach ($adjuntos as $adj) {
        $fisica = $raiz . '/' . ltrim((string) ($adj['ruta_relativa'] ?? ''), '/');
        if (!is_file($fisica)) {
            continue;
        }
        $datos = @file_get_contents($fisica);
        if ($datos === false) {
            continue;
        }

        $mime = (string) ($adj['mime_type'] ?? 'application/octet-stream');
        $nombre = (string) ($adj['nombre_original'] ?? basename($fisica));
        $cuerpoB64 = chunk_split(base64_encode($datos), 76, "\r\n");

        if (!empty($adj['es_inline'])) {
            $cid = md5((string) $adj['ruta_relativa']) . '@borrador.local';
            // El HTML guardado apunta a la URL pública; en el correo debe apuntar a la parte incrustada.
            $html = str_replace((string) $adj['url'], 'cid:' . $cid, $html);
            $inline[] = Borradores_ParteMime(
                [
                    'Content-Type'              => $mime . '; name="' . $nombre . '"',
                    'Content-Transfer-Encoding' => 'base64',
                    'Content-ID'                => '<' . $cid . '>',
                    'Content-Disposition'       => 'inline; filename="' . $nombre . '"',
                ],
                $cuerpoB64
            );
        } else {
            $archivos[] = Borradores_ParteMime(
                [
                    'Content-Type'              => $mime . '; name="' . $nombre . '"',
                    'Content-Transfer-Encoding' => 'base64',
                    'Content-Disposition'       => 'attachment; filename="' . $nombre . '"',
                ],
                $cuerpoB64
            );
        }
    }

    if ($texto === '') {
        $texto = Borradores_HtmlATextoPlano($html);
    }

    $parteHtml = Borradores_ParteTexto('html', $html);
    if ($inline !== []) {
        $parteHtml = Borradores_Multipart('related', array_merge([$parteHtml], $inline));
    }

    $cuerpoMensaje = Borradores_Multipart('alternative', [Borradores_ParteTexto('plain', $texto), $parteHtml]);
    if ($archivos !== []) {
        $cuerpoMensaje = Borradores_Multipart('mixed', array_merge([$cuerpoMensaje], $archivos));
    }

    // Separa las cabeceras de contenido del multipart ya armado para unirlas a las del mensaje.
    [$cabContenido, $cuerpoFinal] = explode("\r\n\r\n", $cuerpoMensaje, 2);

    $cab = [
        'Date'         => date('r'),
        'Message-ID'   => $messageId,
        'MIME-Version' => '1.0',
        'From'         => $from,
        'Subject'      => Borradores_CabeceraMime((string) ($borrador['asunto'] ?? '')),
    ];

    $para = Borradores_FormatearDirecciones($borrador['recipients_para'] ?? '[]');
    $cc = Borradores_FormatearDirecciones($borrador['recipients_cc'] ?? '[]');
    $cco = Borradores_FormatearDirecciones($borrador['recipients_cco'] ?? '[]');
    $replyTo = Borradores_FormatearDirecciones($borrador['recipients_reply_to'] ?? '[]');

    if ($para !== '') {
        $cab['To'] = $para;
    }
    if ($cc !== '') {
        $cab['Cc'] = $cc;
    }
    if ($cco !== '') {
        $cab['Bcc'] = $cco; // en un borrador se conserva para poder retomarlo
    }
    if ($replyTo !== '') {
        $cab['Reply-To'] = $replyTo;
    }
    $cab['X-Borrador-Local'] = (string) ($borrador['id'] ?? '');

    $encabezado = '';
    foreach ($cab as $k => $v) {
        $encabezado .= $k . ': ' . $v . "\r\n";
    }

    return $encabezado . $cabContenido . "\r\n\r\n" . $cuerpoFinal;
}

/* ---------- Subir / borrar ---------- */

/**
 * Sube (o reemplaza) la copia del borrador en IONOS.
 * @return array{ok:bool, uid?:int, error?:string}
 */
function Borradores_SubirAIonos(int $borradorId, int $usuarioId): array
{
    try {
        $servicio = Borradores_CrearServicioIonos($usuarioId);
        if ($servicio === null) {
            return ['ok' => false, 'error' => 'Cuenta IONOS no configurada para guardar borradores.'];
        }

        Borradores_AsegurarColumnasIonos();

        $rows = Consultar_PDO(
            'SELECT id, asunto, cuerpo_html, cuerpo_texto,
                    recipients_para, recipients_cc, recipients_cco, recipients_reply_to,
                    ionos_uid, ionos_uidvalidity
             FROM correos_borradores
             WHERE id = :id AND usuario_id = :usuario_id AND estado = "borrador"
             LIMIT 1',
            [':id' => $borradorId, ':usuario_id' => $usuarioId]
        );
        if (empty($rows)) {
            return ['ok' => false, 'error' => 'Borrador no encontrado.'];
        }

        $borrador = $rows[0];
        $adjuntos = Borradores_ObtenerAdjuntos($borradorId, $usuarioId);

        $from = $servicio->direccionRemitente();
        $dominio = (strpos($from, '@') !== false) ? substr($from, strpos($from, '@') + 1) : 'borrador.local';
        $messageId = '<' . bin2hex(random_bytes(12)) . '@' . $dominio . '>';

        $mime = Borradores_ConstruirMimeIonos($borrador, $adjuntos, $from, $messageId);

        $res = $servicio->guardarBorradorImap(
            $mime,
            $messageId,
            !empty($borrador['ionos_uid']) ? (int) $borrador['ionos_uid'] : null,
            !empty($borrador['ionos_uidvalidity']) ? (int) $borrador['ionos_uidvalidity'] : null
        );

        Consultar_PDO(
            'UPDATE correos_borradores
             SET ionos_uid = :uid, ionos_uidvalidity = :val
             WHERE id = :id AND usuario_id = :usuario_id',
            [
                ':uid'        => $res['uid'] > 0 ? $res['uid'] : null,
                ':val'        => $res['uid'] > 0 ? $res['uidvalidity'] : null,
                ':id'         => $borradorId,
                ':usuario_id' => $usuarioId,
            ]
        );

        return ['ok' => true, 'uid' => (int) $res['uid']];
    } catch (Throwable $e) {
        error_log('[Borradores_SubirAIonos] ' . $e->getMessage());
        return ['ok' => false, 'error' => $e->getMessage()];
    }
}

/** Borra de IONOS la copia del borrador. Se llama antes de eliminar la fila local. */
function Borradores_EliminarDeIonos(int $borradorId, int $usuarioId): void
{
    try {
        $servicio = Borradores_CrearServicioIonos($usuarioId);
        if ($servicio === null) {
            return;
        }

        Borradores_AsegurarColumnasIonos();

        $rows = Consultar_PDO(
            'SELECT ionos_uid, ionos_uidvalidity
             FROM correos_borradores
             WHERE id = :id AND usuario_id = :usuario_id
             LIMIT 1',
            [':id' => $borradorId, ':usuario_id' => $usuarioId]
        );
        if (empty($rows) || empty($rows[0]['ionos_uid'])) {
            return;
        }

        $servicio->eliminarBorradorImap(
            (int) $rows[0]['ionos_uid'],
            !empty($rows[0]['ionos_uidvalidity']) ? (int) $rows[0]['ionos_uidvalidity'] : null
        );
    } catch (Throwable $e) {
        error_log('[Borradores_EliminarDeIonos] ' . $e->getMessage());
    }
}