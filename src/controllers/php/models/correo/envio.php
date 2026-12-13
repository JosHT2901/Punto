<?php

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

function Correo_EliminarCarpetaBorrador(int $borradorId, int $usuarioId = 0): void
{
    if ($borradorId <= 0) {
        return;
    }

    // Ajusta esta ruta base según la ubicación real de tus carpetas de borradores.
    $baseCandidata = CORREO_DIR_BASE . '/../../../../storage/borradores';
    $baseReal = realpath($baseCandidata);
    if ($baseReal === false || !is_dir($baseReal)) {
        return;
    }

    $rutasPosibles = [
        $baseReal . DIRECTORY_SEPARATOR . $borradorId,
    ];
    if ($usuarioId > 0) {
        $rutasPosibles[] = $baseReal . DIRECTORY_SEPARATOR . $usuarioId . DIRECTORY_SEPARATOR . $borradorId;
    }

    $prefijo = rtrim($baseReal, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;

    foreach ($rutasPosibles as $rutaObjetivo) {
        $targetReal = realpath($rutaObjetivo);
        if ($targetReal === false || !is_dir($targetReal)) {
            continue;
        }

        if (strpos($targetReal . DIRECTORY_SEPARATOR, $prefijo) !== 0 || $targetReal === $baseReal) {
            error_log('[Correo] Ruta de borrador fuera de base permitida: ' . $targetReal);
            continue;
        }

        try {
            $iterator = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($targetReal, FilesystemIterator::SKIP_DOTS),
                RecursiveIteratorIterator::CHILD_FIRST
            );

            foreach ($iterator as $item) {
                $path = $item->getPathname();
                if ($item->isLink() || $item->isFile()) {
                    @unlink($path);
                } elseif ($item->isDir()) {
                    @rmdir($path);
                }
            }

            @rmdir($targetReal);
        } catch (Throwable $e) {
            error_log('[Correo] No se pudo eliminar carpeta de borrador ' . $targetReal . ': ' . $e->getMessage());
        }
    }
}

function Correo_GuardarEnImapEnviados(PHPMailer $mail, array $smtpConfig): void
{
    if (!function_exists('imap_open') || !function_exists('imap_append')) {
        error_log('[Correo IMAP] La extensión php-imap no está habilitada en el servidor.');
        return;
    }

    $mimeMensaje = $mail->getSentMIMEMessage();
    if (!is_string($mimeMensaje) || $mimeMensaje === '') {
        error_log('[Correo IMAP] No se pudo obtener el mensaje MIME enviado desde PHPMailer.');
        return;
    }

    // Normaliza saltos de línea a CRLF según RFC 3501.
    $mimeCrlf = preg_replace("/\r\n|\r|\n/", "\r\n", $mimeMensaje);

    $usuario = (string) ($smtpConfig['username'] ?? '');
    $passwordRaw = (string) ($smtpConfig['password'] ?? '');
    $password = function_exists('Descifrar_Payload')
        ? Descifrar_Payload($passwordRaw)
        : $passwordRaw;

    $imapHost = (string) ($smtpConfig['imap_host'] ?? $smtpConfig['host'] ?? 'imap.ionos.mx');
    $imapPort = (int) ($smtpConfig['imap_port'] ?? 993);
    $imapFlags = (string) ($smtpConfig['imap_flags'] ?? '/imap/ssl');

    $buzonRaiz = sprintf('{%s:%d%s}', $imapHost, $imapPort, $imapFlags);

    $conexion = @imap_open($buzonRaiz, $usuario, $password, OP_HALFOPEN);
    if ($conexion === false) {
        error_log('[Correo IMAP] Error al conectar a IMAP: ' . imap_last_error());
        return;
    }

    try {
        $candidatas = [];
        if (!empty($smtpConfig['imap_sent_folder'])) {
            $candidatas[] = (string) $smtpConfig['imap_sent_folder'];
        }
        $candidatas = array_merge($candidatas, ['Sent', 'Enviados', 'Sent Messages', 'Sent Items']);

        $buzonesExistentes = @imap_getmailboxes($conexion, $buzonRaiz, '*');
        $nombresDisponibles = [];
        if (is_array($buzonesExistentes)) {
            foreach ($buzonesExistentes as $buzon) {
                if (!empty($buzon->name)) {
                    $nombresDisponibles[] = $buzon->name;
                }
            }
        }

        $carpetaDestino = null;
        foreach ($candidatas as $nombreCarpeta) {
            $rutaCompleta = $buzonRaiz . $nombreCarpeta;
            if (in_array($rutaCompleta, $nombresDisponibles, true)) {
                $carpetaDestino = $rutaCompleta;
                break;
            }
        }

        if ($carpetaDestino === null) {
            foreach ($nombresDisponibles as $nombreDisponible) {
                if (preg_match('/\b(sent|enviados)\b/i', $nombreDisponible)) {
                    $carpetaDestino = $nombreDisponible;
                    break;
                }
            }
        }

        if ($carpetaDestino === null) {
            $carpetaDestino = $buzonRaiz . ($candidatas[0] ?? 'Sent');
        }

        $guardado = @imap_append($conexion, $carpetaDestino, $mimeCrlf, '\\Seen');
        if ($guardado === false) {
            error_log('[Correo IMAP] No se pudo anexar a ' . $carpetaDestino . ': ' . imap_last_error());
        }
    } catch (Throwable $e) {
        error_log('[Correo IMAP] Excepción al guardar en enviados: ' . $e->getMessage());
    } finally {
        @imap_close($conexion);
    }
}

function Enviar_Correo_General($data)
{
    if (!is_array($data)) {
        $data = [];
    }

    $archivosTemporales = [];
    $limpiarTemporales = static function () use (&$archivosTemporales): void {
        foreach ($archivosTemporales as $tmpFile) {
            if (is_string($tmpFile) && $tmpFile !== '' && is_file($tmpFile)) {
                @unlink($tmpFile);
            }
        }
        $archivosTemporales = [];
    };

    // Ruta calculada desde la carpeta del archivo de entrada (no desde este módulo).
    $rutaConfig = CORREO_DIR_BASE . '/../../../../config/smtp.php';

    if (!file_exists($rutaConfig)) {
        JsonResponse::error('El archivo de configuración SMTP no existe en el servidor.', null, 500);
    }

    $smtpConfig = include $rutaConfig;

    if (
        empty($smtpConfig) ||
        empty($smtpConfig['host']) ||
        $smtpConfig['host'] === 'tu-servidor-smtp.com' ||
        empty($smtpConfig['username']) ||
        $smtpConfig['username'] === 'tu-correo@tudominio.com' ||
        empty($smtpConfig['password']) ||
        $smtpConfig['password'] === 'tu-contraseña-o-token'
    ) {
        JsonResponse::error('El servidor de correo no está configurado. Por favor, actualiza los parámetros en el archivo de configuración SMTP.', null, 500);
    }

    $destinatarioNombre = trim((string) ($data['destinatario_nombre'] ?? 'Usuario'));
    if ($destinatarioNombre === '') {
        $destinatarioNombre = 'Usuario';
    }
    $asunto = trim((string) ($data['asunto'] ?? 'Notificación del sistema'));
    if ($asunto === '') {
        $asunto = 'Notificación del sistema';
    }
    $htmlCrudo = (string) ($data['cuerpo_html'] ?? ($data['cuerpoHtml'] ?? ($data['cuerpo'] ?? '')));
    $variables = $data['variables'] ?? [];
    if (is_string($variables) && trim($variables) !== '') {
        $decVars = json_decode($variables, true);
        $variables = (json_last_error() === JSON_ERROR_NONE && is_array($decVars)) ? $decVars : [];
    } elseif (!is_array($variables)) {
        $variables = [];
    }

    $soloAdjuntos = !empty($data['solo_adjuntos']) || !empty($data['forzar_adjunto']);

    $rawDestinatarios = $data['destinatarios']
        ?? ($data['recipients_para']
        ?? ($data['recipients']['para'] ?? ($data['para'] ?? ($data['destinatario_email'] ?? []))));

    $destinatariosValidos = Correo_ParsearDestinatariosBase($rawDestinatarios, $destinatarioNombre);
    $ccValidos = Correo_ParsearDestinatariosBase(
        $data['recipients_cc'] ?? ($data['recipients']['cc'] ?? ($data['cc'] ?? [])),
        $destinatarioNombre
    );
    $ccoValidos = Correo_ParsearDestinatariosBase(
        $data['recipients_cco'] ?? ($data['recipients']['cco'] ?? ($data['cco'] ?? [])),
        $destinatarioNombre
    );

    if (empty($destinatariosValidos)) {
        JsonResponse::error('El correo electrónico del destinatario no es válido.', null, 400);
    }

    $tieneImagen = stripos($htmlCrudo, '<img') !== false;
    $textoPlano = trim(strip_tags(preg_replace('/<(br|p|div|li|tr)\b[^>]*>/i', ' ', $htmlCrudo) ?? $htmlCrudo));
    if (trim($htmlCrudo) === '' || ($textoPlano === '' && !$tieneImagen)) {
        JsonResponse::error('El cuerpo HTML del correo no puede estar vacío.', null, 400);
    }

    $cuerpoFinal = $htmlCrudo;
    if (!empty($variables)) {
        foreach ($variables as $clave => $valor) {
            if (is_scalar($valor) || $valor === null) {
                $cuerpoFinal = str_replace('{{' . $clave . '}}', (string) ($valor ?? ''), $cuerpoFinal);
            }
        }
    }

    $usuarioId = Correo_ObtenerUsuarioIdActual($data);
    $borradorId = isset($data['borrador_id']) && is_numeric($data['borrador_id']) ? (int) $data['borrador_id'] : 0;

    // 1) Imágenes nuevas del cuerpo (data:image/...) -> temporales con CID
    $base64Res = Correo_ExtraerDataUrlImagenes($cuerpoFinal, $archivosTemporales);
    $cuerpoFinal = $base64Res['html'];

    // 2) Imágenes del cuerpo que ya están en la carpeta del borrador (storage/borradores/{borradorId}/inline/...)
    $embBorrador = [];
    $cuerpoFinal = Correo_IncrustarImagenesDeBorrador($cuerpoFinal, $usuarioId, $borradorId, $embBorrador);

    // 3) Adjuntos guardados del borrador (carpeta adjuntos/) + archivos subidos en esta petición
    $erroresArchivos = [];
    $archivosRecolectados = Correo_RecolectarArchivosBase($data, $borradorId, $usuarioId, $erroresArchivos);

    if (!empty($erroresArchivos)) {
        $limpiarTemporales();
        JsonResponse::error('No se pudo enviar el correo: ' . implode(' ', $erroresArchivos), null, 413);
    }

    // 4) Evitar duplicados: ya incrustadas desde el borrador o desde data:image.
    if (!empty($embBorrador)) {
        $rutasEmb = array_map(static fn(array $e): string => (string) @realpath($e['ruta']), $embBorrador);
        $archivosRecolectados = array_values(array_filter(
            $archivosRecolectados,
            static fn(array $a): bool => !in_array((string) @realpath($a['ruta']), $rutasEmb, true)
        ));
    }

    // Una imagen cuyo contenido ya va incrustada en el cuerpo no se envía también como archivo aparte,
    // sea cual sea su origen (subida en esta petición o guardada en el borrador) y su nombre.
    if (!$soloAdjuntos) {
        $hashesIncrustadas = $base64Res['hashes'];
        foreach ($embBorrador as $e) {
            if (!empty($e['hash'])) {
                $hashesIncrustadas[] = $e['hash'];
            }
        }

        if (!empty($hashesIncrustadas)) {
            $archivosRecolectados = array_values(array_filter(
                $archivosRecolectados,
                static function (array $a) use ($hashesIncrustadas): bool {
                    return !(
                        !empty($a['es_imagen']) &&
                        !empty($a['hash']) &&
                        in_array($a['hash'], $hashesIncrustadas, true)
                    );
                }
            ));
        }
    }

    $paquete = Correo_PrepararImagenesYAdjuntos($cuerpoFinal, $archivosRecolectados, $soloAdjuntos);
    $cuerpoFinal = $paquete['html'];
    $embebidas = array_merge($base64Res['embebidas'], $embBorrador, $paquete['embebidas']);
    $adjuntos = $paquete['adjuntos'];

    error_log('[Correo] adjuntos=' . json_encode(array_map(static fn($a) => [$a['nombre'] ?? '', $a['origen'] ?? '', $a['hash'] ?? ''], $adjuntos))
        . ' embebidas=' . json_encode(array_map(static fn($e) => [$e['nombre'] ?? '', $e['origen'] ?? '', $e['hash'] ?? ''], $embebidas)));

    // Tamaño total real (adjuntos + imágenes incrustadas).
    $totalEnvio = 0;
    foreach (array_merge($adjuntos, $embebidas) as $f) {
        $totalEnvio += (int) ($f['tamano'] ?? 0);
    }
    if ($totalEnvio > CORREO_MAX_TOTAL_BYTES) {
        $limpiarTemporales();
        JsonResponse::error(
            'El correo excede el tamaño total permitido de ' . (int) (CORREO_MAX_TOTAL_BYTES / 1048576) . ' MB entre adjuntos e imágenes.',
            null,
            413
        );
    }

    $mail = new PHPMailer(true);

    try {
        $mail->isSMTP();
        $mail->Host       = $smtpConfig['host'];
        $mail->SMTPAuth   = true;
        $mail->Username   = $smtpConfig['username'];
        $mail->Password   = function_exists('Descifrar_Payload')
            ? Descifrar_Payload($smtpConfig['password'])
            : $smtpConfig['password'];
        $mail->SMTPSecure = $smtpConfig['secure'] ?? PHPMailer::ENCRYPTION_STARTTLS;
        $mail->Port       = $smtpConfig['port'] ?? 587;
        $mail->CharSet    = 'UTF-8';

        $remitenteEmail  = $smtpConfig['from_email'] ?? $smtpConfig['username'];
        $remitenteNombre = $smtpConfig['from_name'] ?? 'Sistema Kirlan';

        $mail->setFrom($remitenteEmail, $remitenteNombre);
        foreach ($destinatariosValidos as $dest) {
            $mail->addAddress($dest['email'], $dest['nombre']);
        }
        foreach ($ccValidos as $cc) {
            $mail->addCC($cc['email'], $cc['nombre']);
        }
        foreach ($ccoValidos as $cco) {
            $mail->addBCC($cco['email'], $cco['nombre']);
        }

        foreach ($embebidas as $emb) {
            if (($emb['tipo'] ?? '') !== '') {
                $mail->addEmbeddedImage($emb['ruta'], $emb['cid'], $emb['nombre'], PHPMailer::ENCODING_BASE64, $emb['tipo']);
            } else {
                $mail->addEmbeddedImage($emb['ruta'], $emb['cid'], $emb['nombre']);
            }
        }

        foreach ($adjuntos as $adj) {
            if (($adj['tipo'] ?? '') !== '') {
                $mail->addAttachment($adj['ruta'], $adj['nombre'], PHPMailer::ENCODING_BASE64, $adj['tipo']);
            } else {
                $mail->addAttachment($adj['ruta'], $adj['nombre']);
            }
        }

        $mail->isHTML(true);
        $mail->Subject = $asunto;
        $mail->Body    = $cuerpoFinal;
        $mail->AltBody = trim(html_entity_decode(
            strip_tags(preg_replace('/<(br|p|div|tr|li)\b[^>]*>/i', "\n", $cuerpoFinal) ?? $cuerpoFinal),
            ENT_QUOTES | ENT_HTML5,
            'UTF-8'
        ));

        $mail->send();

        try {
            Correo_GuardarEnImapEnviados($mail, $smtpConfig);
        } catch (Throwable $imapErr) {
            error_log('[Enviar_Correo_General] Error guardando en IMAP Enviados: ' . $imapErr->getMessage());
        }

        $listaEmails = array_column($destinatariosValidos, 'email');
        $correoEnviadoId = 0;

        try {
            $correoEnviadoId = Correo_RegistrarHistorialBase([
                'usuario_id'          => $usuarioId,
                'borrador_id'         => $borradorId,
                'remitente_email'     => $remitenteEmail,
                'remitente_nombre'    => $remitenteNombre,
                'para'                => $listaEmails,
                'cc'                  => array_column($ccValidos, 'email'),
                'cco'                 => array_column($ccoValidos, 'email'),
                'asunto'              => $asunto,
                'cuerpo_html'         => $cuerpoFinal,
                'total_destinatarios' => count($listaEmails),
                'total_enviados'      => count($listaEmails),
                'total_fallidos'      => 0,
                'adjuntos'            => $adjuntos,
                'embebidas'           => $embebidas,
                'message_id'          => $mail->getLastMessageID() ?: null,
            ]);
        } catch (Throwable $dbErr) {
            error_log('[Enviar_Correo_General] Error guardando historial en BD: ' . $dbErr->getMessage());
        }

        if ($borradorId > 0) {
            Correo_EliminarCarpetaBorrador($borradorId, $usuarioId);
        }

        $limpiarTemporales();

        JsonResponse::success(
            count($listaEmails) > 1 ? 'Correos enviados exitosamente.' : 'Correo enviado exitosamente.',
            [
                'correo_enviado_id' => $correoEnviadoId,
                'destinatario'      => $listaEmails[0],
                'destinatarios'     => $listaEmails,
                'total_adjuntos'    => count($adjuntos),
                'total_embebidas'   => count($embebidas),
            ],
            200
        );
    } catch (Exception $e) {
        $limpiarTemporales();
        JsonResponse::error(
            'Error al enviar el correo: ' . ($mail->ErrorInfo !== '' ? $mail->ErrorInfo : $e->getMessage()),
            null,
            500
        );
    } catch (Throwable $e) {
        $limpiarTemporales();
        JsonResponse::error(
            'Error inesperado al enviar el correo: ' . $e->getMessage(),
            null,
            500
        );
    }
}