<?php

function Correo_RegistrarHistorialBase(array $params): int
{
    if (!function_exists('Consultar_PDO')) {
        return 0;
    }

    $usuarioId = (int) ($params['usuario_id'] ?? 0);
    $borradorId = (int) ($params['borrador_id'] ?? 0);
    $adjuntos = is_array($params['adjuntos'] ?? null) ? $params['adjuntos'] : [];
    $embebidas = is_array($params['embebidas'] ?? null) ? $params['embebidas'] : [];
    $todosArchivos = array_merge($adjuntos, $embebidas);

    $totalDest = (int) ($params['total_destinatarios'] ?? 0);
    $totalEnv = (int) ($params['total_enviados'] ?? 0);
    $totalFall = (int) ($params['total_fallidos'] ?? 0);

    $estado = 'enviado';
    if ($totalEnv === 0 && $totalFall > 0) {
        $estado = 'error';
    } elseif ($totalFall > 0) {
        $estado = 'parcial';
    }

    $resInsert = Consultar_PDO(
        'INSERT INTO correos_enviados (
            usuario_id, borrador_id, remitente_email, remitente_nombre,
            para_json, cc_json, cco_json, asunto, cuerpo_html,
            total_destinatarios, total_enviados, total_fallidos, fallidos_json,
            tiene_adjuntos, total_adjuntos, message_id, estado, error_detalle, fecha_envio
        ) VALUES (
            :usuario_id, :borrador_id, :remitente_email, :remitente_nombre,
            :para_json, :cc_json, :cco_json, :asunto, :cuerpo_html,
            :total_destinatarios, :total_enviados, :total_fallidos, :fallidos_json,
            :tiene_adjuntos, :total_adjuntos, :message_id, :estado, :error_detalle, NOW()
        )',
        [
            ':usuario_id'          => $usuarioId > 0 ? $usuarioId : null,
            ':borrador_id'         => $borradorId > 0 ? $borradorId : null,
            ':remitente_email'     => (string) ($params['remitente_email'] ?? ''),
            ':remitente_nombre'    => (string) ($params['remitente_nombre'] ?? ''),
            ':para_json'           => json_encode(array_values((array) ($params['para'] ?? [])), JSON_UNESCAPED_UNICODE),
            ':cc_json'             => !empty($params['cc']) ? json_encode(array_values((array) $params['cc']), JSON_UNESCAPED_UNICODE) : null,
            ':cco_json'            => !empty($params['cco']) ? json_encode(array_values((array) $params['cco']), JSON_UNESCAPED_UNICODE) : null,
            ':asunto'              => (string) ($params['asunto'] ?? 'Sin asunto'),
            ':cuerpo_html'         => (string) ($params['cuerpo_html'] ?? ''),
            ':total_destinatarios' => $totalDest,
            ':total_enviados'      => $totalEnv,
            ':total_fallidos'      => $totalFall,
            ':fallidos_json'       => !empty($params['fallidos']) ? json_encode(array_values((array) $params['fallidos']), JSON_UNESCAPED_UNICODE) : null,
            ':tiene_adjuntos'      => count($adjuntos) > 0 ? 1 : 0,
            ':total_adjuntos'      => count($adjuntos),
            ':message_id'          => $params['message_id'] ?? null,
            ':estado'              => $estado,
            ':error_detalle'       => $params['error_detalle'] ?? null,
        ],
        true
    );

    $correoEnviadoId = is_numeric($resInsert) && (int) $resInsert > 0 ? (int) $resInsert : 0;
    if ($correoEnviadoId <= 0) {
        $rows = Consultar_PDO('SELECT LAST_INSERT_ID() AS id');
        if (is_array($rows) && !empty($rows[0]['id'])) {
            $correoEnviadoId = (int) $rows[0]['id'];
        }
    }

    if ($correoEnviadoId > 0 && !empty($todosArchivos)) {
        $raiz = Correo_RaizProyectoBase();
        $subCarpetaRel = "storage/enviados/{$usuarioId}/{$correoEnviadoId}/adjuntos";
        $dirDestino = $raiz . '/' . $subCarpetaRel;
        if (!is_dir($dirDestino)) {
            @mkdir($dirDestino, 0775, true);
        }

        foreach ($todosArchivos as $idx => $arch) {
            $origen = (string) ($arch['ruta'] ?? '');
            $nombreOrig = (string) ($arch['nombre'] ?? 'adjunto');
            $ext = strtolower(pathinfo($nombreOrig, PATHINFO_EXTENSION));
            $baseSanitizada = preg_replace('/[^a-zA-Z0-9._-]/', '_', pathinfo($nombreOrig, PATHINFO_FILENAME)) ?: 'archivo';
            $nombreGuardado = ($idx + 1) . '_' . $baseSanitizada . ($ext !== '' ? '.' . $ext : '');
            $rutaRelGuardada = '';

            // Solo se guarda la ruta si la copia fue exitosa; nunca una ruta temporal del servidor.
            if ($origen !== '' && is_file($origen) && is_dir($dirDestino)) {
                if (@copy($origen, $dirDestino . '/' . $nombreGuardado)) {
                    $rutaRelGuardada = $subCarpetaRel . '/' . $nombreGuardado;
                } else {
                    error_log('[Correo_RegistrarHistorialBase] No se pudo copiar adjunto: ' . $nombreOrig);
                }
            }

            Consultar_PDO(
                'INSERT INTO correos_enviados_adjuntos (
                    correo_enviado_id, usuario_id, nombre_original, nombre_guardado,
                    ruta_relativa, mime_type, tamano_bytes, origen, es_inline, cid
                ) VALUES (
                    :correo_enviado_id, :usuario_id, :nombre_original, :nombre_guardado,
                    :ruta_relativa, :mime_type, :tamano_bytes, :origen, :es_inline, :cid
                )',
                [
                    ':correo_enviado_id' => $correoEnviadoId,
                    ':usuario_id'        => $usuarioId > 0 ? $usuarioId : null,
                    ':nombre_original'   => $nombreOrig,
                    ':nombre_guardado'   => $nombreGuardado,
                    ':ruta_relativa'     => $rutaRelGuardada,
                    ':mime_type'         => ($arch['tipo'] ?? '') !== '' ? $arch['tipo'] : null,
                    ':tamano_bytes'      => (int) ($arch['tamano'] ?? (@filesize($origen) ?: 0)),
                    ':origen'            => in_array($arch['origen'] ?? '', ['borrador', 'subido', 'sistema'], true) ? $arch['origen'] : 'subido',
                    ':es_inline'         => !empty($arch['cid']) ? 1 : 0,
                    ':cid'               => $arch['cid'] ?? null,
                ]
            );
        }
    }

    return $correoEnviadoId;
}