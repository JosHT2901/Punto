<?php

/**
 * Archivo principal de borradores (usa el nombre del archivo original).
 * Los módulos auxiliares viven en la misma carpeta.
 */
require_once __DIR__ . '/borradores/borradores_base.php';       // utilidades, respuestas, rutas
require_once __DIR__ . '/borradores/borradores_adjuntos.php';   // BD de adjuntos, sincronizar, podar
require_once __DIR__ . '/borradores/borradores_archivos.php';   // subidas e imágenes en línea
require_once __DIR__ . '/borradores/borradores_ionos.php';      // copia del borrador en IONOS

/* ===== Guardar_Borrador ===== */

function Guardar_Borrador(): void
{
    $creado = false;
    $borradorId = 0;
    $usuarioId = 0;

    try {
        $usuarioId = Borradores_ObtenerUsuarioId();
        if ($usuarioId <= 0) {
            Borradores_Fallar('Sesión no válida o usuario no identificado.', 401);
        }

        // Debe ir antes de leer la entrada: si se excedió post_max_size, PHP la deja vacía sin avisar.
        Borradores_VerificarLimitePost();

        $input = Borradores_Entrada();

        $borradorId = isset($input['borrador_id']) && is_numeric($input['borrador_id'])
            ? (int) $input['borrador_id']
            : 0;
        $asunto = mb_substr(trim((string) ($input['asunto'] ?? '')), 0, 255);
        $cuerpoHtml = (string) ($input['cuerpo_html'] ?? ($input['cuerpoHtml'] ?? ($input['cuerpo'] ?? '')));

        $recipientsPara = Borradores_NormalizarListaJson(
            $input['recipients_para'] ?? ($input['recipients']['para'] ?? '[]')
        );
        $recipientsCc = Borradores_NormalizarListaJson(
            $input['recipients_cc'] ?? ($input['recipients']['cc'] ?? '[]')
        );
        $recipientsCco = Borradores_NormalizarListaJson(
            $input['recipients_cco'] ?? ($input['recipients']['cco'] ?? '[]')
        );
        $recipientsReplyTo = Borradores_NormalizarListaJson(
            $input['recipients_reply_to'] ?? ($input['recipients']['replyTo'] ?? ($input['recipients']['reply_to'] ?? '[]'))
        );

        // Lista actual de adjuntos guardados (si el cliente la envía) para reflejar los que el usuario quitó.
        $listaGuardados = null;
        if (array_key_exists('adjuntos_guardados', $input)) {
            $raw = $input['adjuntos_guardados'];
            if (is_string($raw)) {
                $raw = json_decode($raw, true);
            }
            if (is_array($raw)) {
                $listaGuardados = $raw;
            }
        }

        if ($borradorId > 0) {
            $existe = Consultar_PDO(
                'SELECT id
                 FROM correos_borradores
                 WHERE id = :id AND usuario_id = :usuario_id AND estado = "borrador"
                 LIMIT 1',
                [
                    ':id'         => $borradorId,
                    ':usuario_id' => $usuarioId,
                ]
            );

            if (empty($existe)) {
                $borradorId = 0;
            }
        }

        if ($borradorId <= 0) {
            $borradorId = (int) Consultar_PDO(
                'INSERT INTO correos_borradores (
                    usuario_id, asunto, cuerpo_html, cuerpo_texto,
                    recipients_para, recipients_cc, recipients_cco, recipients_reply_to, estado
                ) VALUES (
                    :usuario_id, :asunto, :cuerpo_html, :cuerpo_texto,
                    :recipients_para, :recipients_cc, :recipients_cco, :recipients_reply_to, "borrador"
                )',
                [
                    ':usuario_id'          => $usuarioId,
                    ':asunto'              => $asunto,
                    ':cuerpo_html'         => '',
                    ':cuerpo_texto'        => '',
                    ':recipients_para'     => $recipientsPara,
                    ':recipients_cc'       => $recipientsCc,
                    ':recipients_cco'      => $recipientsCco,
                    ':recipients_reply_to' => $recipientsReplyTo,
                ],
                true
            );
            $creado = $borradorId > 0;
        }

        if ($borradorId <= 0) {
            throw new RuntimeException('No se pudo crear el borrador.');
        }

        if ($listaGuardados !== null && !$creado) {
            Borradores_SincronizarAdjuntosGuardados($borradorId, $usuarioId, $listaGuardados);
        }

        $procesadoImg = Borradores_ExtraerImagenesBase64($cuerpoHtml, $borradorId, $usuarioId);
        $cuerpoHtmlFinal = $procesadoImg['html'];
        $cuerpoTextoFinal = Borradores_HtmlATextoPlano($cuerpoHtmlFinal);

        // Las imágenes insertadas en el cuerpo ya quedaron guardadas en inline/. Si el cliente además
        // reenvía el archivo original, no se guarda una segunda copia como adjunto.
        $hashesInline = Borradores_HashesImagenesEnCuerpo($borradorId, $usuarioId, $cuerpoHtmlFinal);
        Borradores_GuardarArchivosSubidos($borradorId, $usuarioId, $hashesInline);

        Consultar_PDO(
            'UPDATE correos_borradores
             SET asunto = :asunto,
                 cuerpo_html = :cuerpo_html,
                 cuerpo_texto = :cuerpo_texto,
                 recipients_para = :recipients_para,
                 recipients_cc = :recipients_cc,
                 recipients_cco = :recipients_cco,
                 recipients_reply_to = :recipients_reply_to
             WHERE id = :id AND usuario_id = :usuario_id AND estado = "borrador"',
            [
                ':asunto'              => $asunto,
                ':cuerpo_html'         => $cuerpoHtmlFinal,
                ':cuerpo_texto'        => $cuerpoTextoFinal,
                ':recipients_para'     => $recipientsPara,
                ':recipients_cc'       => $recipientsCc,
                ':recipients_cco'      => $recipientsCco,
                ':recipients_reply_to' => $recipientsReplyTo,
                ':id'                  => $borradorId,
                ':usuario_id'          => $usuarioId,
            ]
        );

        // Imágenes que el usuario borró del editor: se eliminan del disco y de la BD.
        Borradores_PodarImagenesInline($borradorId, $usuarioId, $cuerpoHtmlFinal);

        $adjuntosFinales = Borradores_ObtenerAdjuntos($borradorId, $usuarioId);

        // Copia en la carpeta de borradores de IONOS. Si falla, el guardado local sigue siendo válido.
        $ionos = Borradores_SubirAIonos($borradorId, $usuarioId);

        Borradores_Responder([
            'borrador_id' => $borradorId,
            'id'          => $borradorId,
            'cuerpo_html' => $cuerpoHtmlFinal,
            'adjuntos'    => $adjuntosFinales,
            'ionos'       => $ionos,
        ], 'Borrador guardado.');
    } catch (Throwable $e) {
        // Si el borrador se acababa de crear y falló, no se deja uno vacío huérfano.
        if ($creado && $borradorId > 0 && $usuarioId > 0) {
            try {
                Borradores_EliminarDirectorioRecursivo(rtrim(Borradores_RaizProyecto(), '/\\') . "/storage/borradores/{$usuarioId}/{$borradorId}");
                Consultar_PDO(
                    'DELETE FROM correos_borradores_adjuntos WHERE borrador_id = :b AND usuario_id = :u',
                    [':b' => $borradorId, ':u' => $usuarioId]
                );
                Consultar_PDO(
                    'DELETE FROM correos_borradores WHERE id = :id AND usuario_id = :u',
                    [':id' => $borradorId, ':u' => $usuarioId]
                );
            } catch (Throwable $e2) {
                error_log('[Guardar_Borrador] No se pudo limpiar el borrador fallido: ' . $e2->getMessage());
            }
        }
        error_log('[Guardar_Borrador] ' . $e->getMessage());
        Borradores_Fallar('Error al guardar el borrador: ' . $e->getMessage());
    }
}

/* ===== Obtener_Borrador y Listar_Borradores ===== */

function Obtener_Borrador(): void
{
    try {
        $usuarioId = Borradores_ObtenerUsuarioId();
        if ($usuarioId <= 0) {
            Borradores_Fallar('Sesión no válida o usuario no identificado.', 401);
        }

        $input = Borradores_Entrada();
        $id = isset($input['borrador_id']) && is_numeric($input['borrador_id'])
            ? (int) $input['borrador_id']
            : (isset($input['id_borrador']) && is_numeric($input['id_borrador'])
                ? (int) $input['id_borrador']
                : (isset($input['id']) && is_numeric($input['id']) ? (int) $input['id'] : 0));

        if ($id <= 0) {
            Borradores_Fallar('ID de borrador no válido.');
        }

        $rows = Consultar_PDO(
            'SELECT id, usuario_id, asunto, cuerpo_html, cuerpo_texto,
                    recipients_para, recipients_cc, recipients_cco, recipients_reply_to,
                    estado, fecha_creacion, fecha_actualizacion
             FROM correos_borradores
             WHERE id = :id AND usuario_id = :usuario_id AND estado = "borrador"
             LIMIT 1',
            [
                ':id'         => $id,
                ':usuario_id' => $usuarioId,
            ]
        );

        if (empty($rows)) {
            Borradores_Fallar('Borrador no encontrado.');
        }

        $row = $rows[0];
        $para = Borradores_DecodificarListaJson($row['recipients_para'] ?? '[]');
        $cc = Borradores_DecodificarListaJson($row['recipients_cc'] ?? '[]');
        $cco = Borradores_DecodificarListaJson($row['recipients_cco'] ?? '[]');
        $replyTo = Borradores_DecodificarListaJson($row['recipients_reply_to'] ?? '[]');
        $cuerpoHtml = (string) ($row['cuerpo_html'] ?? '');
        $adjuntos = Borradores_ObtenerAdjuntos((int) $row['id'], $usuarioId);

        $row['id'] = (int) $row['id'];
        $row['borrador_id'] = (int) $row['id'];
        $row['usuario_id'] = (int) $row['usuario_id'];
        $row['cuerpo_html'] = $cuerpoHtml;
        $row['cuerpoHtml'] = $cuerpoHtml;
        $row['cuerpo'] = $cuerpoHtml;
        $row['adjuntos'] = $adjuntos;
        $row['recipients_para'] = $para;
        $row['recipients_cc'] = $cc;
        $row['recipients_cco'] = $cco;
        $row['recipients_reply_to'] = $replyTo;
        $row['recipients'] = [
            'para'    => $para,
            'cc'      => $cc,
            'cco'     => $cco,
            'replyTo' => $replyTo,
        ];

        Borradores_Responder($row, 'Borrador obtenido.');
    } catch (Throwable $e) {
        Borradores_Fallar('Error al obtener el borrador: ' . $e->getMessage());
    }
}

function Listar_Borradores(): void
{
    try {
        $usuarioId = Borradores_ObtenerUsuarioId();
        if ($usuarioId <= 0) {
            Borradores_Fallar('Sesión no válida o usuario no identificado.', 401);
        }

        $rows = Consultar_PDO(
            'SELECT id, asunto, cuerpo_texto,
                    recipients_para, recipients_cc, recipients_cco, recipients_reply_to,
                    fecha_creacion, fecha_actualizacion
             FROM correos_borradores
             WHERE usuario_id = :usuario_id AND estado = "borrador"
             ORDER BY fecha_actualizacion DESC
             LIMIT 50',
            [':usuario_id' => $usuarioId]
        );

        Borradores_Responder(is_array($rows) ? $rows : [], 'Borradores listados.');
    } catch (Throwable $e) {
        Borradores_Fallar('Error al listar borradores: ' . $e->getMessage());
    }
}

/* ===== Eliminar_Borrador ===== */

function Eliminar_Borrador(): void
{
    try {
        $usuarioId = Borradores_ObtenerUsuarioId();
        if ($usuarioId <= 0) {
            Borradores_Fallar('Sesión no válida o usuario no identificado.', 401);
        }

        $input = Borradores_Entrada();
        $id = isset($input['borrador_id']) && is_numeric($input['borrador_id'])
            ? (int) $input['borrador_id']
            : (isset($input['id_borrador']) && is_numeric($input['id_borrador'])
                ? (int) $input['id_borrador']
                : (isset($input['id']) && is_numeric($input['id']) ? (int) $input['id'] : 0));

        if ($id <= 0) {
            Borradores_Fallar('ID de borrador no válido.');
        }

        // Antes de borrar la fila local: se necesita su UID para quitar la copia de IONOS.
        Borradores_EliminarDeIonos($id, $usuarioId);

        Borradores_AsegurarTablaAdjuntos();

        $adjuntos = Consultar_PDO(
            'SELECT ruta_relativa
             FROM correos_borradores_adjuntos
             WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id',
            [
                ':borrador_id' => $id,
                ':usuario_id'  => $usuarioId,
            ]
        );

        if (is_array($adjuntos)) {
            foreach ($adjuntos as $adj) {
                Borradores_BorrarArchivoRelativo((string) ($adj['ruta_relativa'] ?? ''), $usuarioId);
            }
        }

        $raiz = rtrim(Borradores_RaizProyecto(), '/\\');
        Borradores_EliminarDirectorioRecursivo($raiz . "/storage/borradores/{$usuarioId}/{$id}");

        Consultar_PDO(
            'DELETE FROM correos_borradores_adjuntos
             WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id',
            [
                ':borrador_id' => $id,
                ':usuario_id'  => $usuarioId,
            ]
        );

        Consultar_PDO(
            'DELETE FROM correos_borradores
             WHERE id = :id AND usuario_id = :usuario_id',
            [
                ':id'         => $id,
                ':usuario_id' => $usuarioId,
            ]
        );

        Borradores_Responder([
            'borrador_id' => $id,
            'id'          => $id,
        ], 'Borrador eliminado.');
    } catch (Throwable $e) {
        Borradores_Fallar('Error al eliminar el borrador: ' . $e->getMessage());
    }
}