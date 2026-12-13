<?php

declare(strict_types=1);

trait IonosSincronizacionTrait
{
    public function sincronizarCarpeta(
        int $usuarioId,
        string $carpeta = 'inbox',
        int $limite = 30,
        bool $forzarTodo = false
    ): array {
        $carpetaSlug = $this->normalizarCarpetaSlug($carpeta);
        $ultimoUidDb = $forzarTodo ? 0 : $this->obtenerUltimoUid($usuarioId, $carpetaSlug);
        $maxUidProcesado = $ultimoUidDb;
        $insertados = 0;
        $actualizados = 0;

        try {
            $this->conectar($carpetaSlug);

            if ($this->conexion === null) {
                throw new \RuntimeException('No se pudo establecer la conexión IMAP.');
            }

            if ($ultimoUidDb > 0) {
                $uidsNuevos = $this->obtenerUidsNuevos($ultimoUidDb);
            } else {
                $uids = @imap_search($this->conexion, 'ALL', SE_UID);
                $uids = is_array($uids) ? array_map('intval', $uids) : [];
                sort($uids, SORT_NUMERIC);
                $uidsNuevos = $limite > 0 ? array_slice($uids, -$limite) : $uids;
            }

            if (empty($uidsNuevos)) {
                $this->registrarEstadoSync($usuarioId, $carpetaSlug, $maxUidProcesado, 'ok', null);
                return [
                    'carpeta'          => $carpetaSlug,
                    'ultimo_uid'       => $maxUidProcesado,
                    'insertados'       => 0,
                    'actualizados'     => 0,
                    'total_procesados' => 0,
                ];
            }

            foreach ($uidsNuevos as $uid) {
                $mensaje = $this->obtenerMensajePorUid((int) $uid, $carpetaSlug);
                if ($mensaje === null) {
                    continue;
                }

                $resultadoGuardado = $this->guardarMensajeEnBd($usuarioId, $carpetaSlug, $mensaje);
                if ($resultadoGuardado === 'insertado') {
                    $insertados++;
                } elseif ($resultadoGuardado === 'actualizado') {
                    $actualizados++;
                }

                if ((int) $uid > $maxUidProcesado) {
                    $maxUidProcesado = (int) $uid;
                }
            }

            $this->registrarEstadoSync($usuarioId, $carpetaSlug, $maxUidProcesado, 'ok', null);

            return [
                'carpeta'          => $carpetaSlug,
                'ultimo_uid'       => $maxUidProcesado,
                'insertados'       => $insertados,
                'actualizados'     => $actualizados,
                'total_procesados' => $insertados + $actualizados,
            ];
        } catch (\Throwable $e) {
            $this->registrarEstadoSync($usuarioId, $carpetaSlug, $maxUidProcesado, 'error', $e->getMessage());
            throw $e;
        }
    }

    /**
     * @param string[] $carpetas
     * @return array{insertados:int, actualizados:int, carpetas:array<string,array>, errores:array<string,string>}
     */
    public function sincronizarVarias(
        int $usuarioId,
        array $carpetas,
        int $limite = 30,
        bool $forzarTodo = false
    ): array {
        $porCarpeta = [];
        $errores = [];
        $insertados = 0;
        $actualizados = 0;

        foreach ($carpetas as $carpeta) {
            $slug = $this->normalizarCarpetaSlug((string) $carpeta);
            try {
                $res = $this->sincronizarCarpeta($usuarioId, $slug, $limite, $forzarTodo);
                $porCarpeta[$slug] = $res;
                $insertados += (int) $res['insertados'];
                $actualizados += (int) $res['actualizados'];
            } catch (\Throwable $e) {
                $errores[$slug] = $e->getMessage();
                $this->cerrar();
            }
        }

        $this->cerrar();

        return [
            'insertados'   => $insertados,
            'actualizados' => $actualizados,
            'carpetas'     => $porCarpeta,
            'errores'      => $errores,
        ];
    }

    /**
     * @return int[]
     */
    private function obtenerUidsNuevos(int $ultimoUid): array
    {
        if ($this->conexion === null) {
            return [];
        }

        $estado = @imap_status($this->conexion, (string) $this->rutaActual, SA_UIDNEXT);
        if ($estado !== false && isset($estado->uidnext) && ((int) $estado->uidnext - 1) <= $ultimoUid) {
            return [];
        }

        $overview = @imap_fetch_overview($this->conexion, ($ultimoUid + 1) . ':*', FT_UID);
        $uids = [];
        foreach (is_array($overview) ? $overview : [] as $o) {
            $uid = (int) ($o->uid ?? 0);
            if ($uid > $ultimoUid) {
                $uids[] = $uid;
            }
        }
        sort($uids, SORT_NUMERIC);

        return $uids;
    }

    private function guardarMensajeEnBd(int $usuarioId, string $carpetaSlug, array $msg): string
    {
        $filasExistentes = Consultar_PDO(
            'SELECT id FROM correo_ionos_mensajes WHERE usuario_id = :usuario_id AND carpeta = :carpeta AND imap_uid = :imap_uid LIMIT 1',
            [
                ':usuario_id' => $usuarioId,
                ':carpeta'    => $carpetaSlug,
                ':imap_uid'   => $msg['imap_uid'],
            ]
        );

        $accion = 'insertado';

        if (!empty($filasExistentes) && isset($filasExistentes[0]['id'])) {
            $mensajeId = (int) $filasExistentes[0]['id'];
            $accion = 'actualizado';

            Consultar_PDO(
                'UPDATE correo_ionos_mensajes
                 SET message_id = :message_id,
                     de_texto = :de_texto,
                     de_email = :de_email,
                     para_texto = :para_texto,
                     cc_texto = :cc_texto,
                     asunto = :asunto,
                     snippet = :snippet,
                     cuerpo_html = :cuerpo_html,
                     cuerpo_texto = :cuerpo_texto,
                     leido = :leido,
                     destacado = :destacado,
                     tiene_adjuntos = :tiene_adjuntos,
                     fecha_mensaje = :fecha_mensaje
                 WHERE id = :id',
                [
                    ':id'             => $mensajeId,
                    ':message_id'     => $msg['message_id'],
                    ':de_texto'       => $msg['de_texto'],
                    ':de_email'       => $msg['de_email'],
                    ':para_texto'     => $msg['para_texto'],
                    ':cc_texto'       => $msg['cc_texto'],
                    ':asunto'         => $msg['asunto'],
                    ':snippet'        => $msg['snippet'],
                    ':cuerpo_html'    => $msg['cuerpo_html'],
                    ':cuerpo_texto'   => $msg['cuerpo_texto'],
                    ':leido'          => $msg['leido'],
                    ':destacado'      => $msg['destacado'],
                    ':tiene_adjuntos' => $msg['tiene_adjuntos'],
                    ':fecha_mensaje'  => $msg['fecha_mensaje'],
                ]
            );

            Consultar_PDO('DELETE FROM correo_ionos_adjuntos WHERE mensaje_id = :mensaje_id', [
                ':mensaje_id' => $mensajeId,
            ]);
        } else {
            $mensajeId = (int) Consultar_PDO(
                'INSERT INTO correo_ionos_mensajes (
                    usuario_id, carpeta, imap_uid, message_id,
                    de_texto, de_email, para_texto, cc_texto,
                    asunto, snippet, cuerpo_html, cuerpo_texto,
                    leido, destacado, tiene_adjuntos, fecha_mensaje
                ) VALUES (
                    :usuario_id, :carpeta, :imap_uid, :message_id,
                    :de_texto, :de_email, :para_texto, :cc_texto,
                    :asunto, :snippet, :cuerpo_html, :cuerpo_texto,
                    :leido, :destacado, :tiene_adjuntos, :fecha_mensaje
                )',
                [
                    ':usuario_id'     => $usuarioId,
                    ':carpeta'        => $carpetaSlug,
                    ':imap_uid'       => $msg['imap_uid'],
                    ':message_id'     => $msg['message_id'],
                    ':de_texto'       => $msg['de_texto'],
                    ':de_email'       => $msg['de_email'],
                    ':para_texto'     => $msg['para_texto'],
                    ':cc_texto'       => $msg['cc_texto'],
                    ':asunto'         => $msg['asunto'],
                    ':snippet'        => $msg['snippet'],
                    ':cuerpo_html'    => $msg['cuerpo_html'],
                    ':cuerpo_texto'   => $msg['cuerpo_texto'],
                    ':leido'          => $msg['leido'],
                    ':destacado'      => $msg['destacado'],
                    ':tiene_adjuntos' => $msg['tiene_adjuntos'],
                    ':fecha_mensaje'  => $msg['fecha_mensaje'],
                ],
                true
            );
        }

        foreach (($msg['archivos'] ?? []) as $archivo) {
            Consultar_PDO(
                'INSERT INTO correo_ionos_adjuntos (
                    mensaje_id, nombre_original, nombre_guardado,
                    ruta_relativa, url_publica, mime_type,
                    tamano_bytes, es_inline, cid
                ) VALUES (
                    :mensaje_id, :nombre_original, :nombre_guardado,
                    :ruta_relativa, :url_publica, :mime_type,
                    :tamano_bytes, :es_inline, :cid
                )',
                [
                    ':mensaje_id'      => $mensajeId,
                    ':nombre_original' => $archivo['nombre_original'],
                    ':nombre_guardado' => $archivo['nombre_guardado'],
                    ':ruta_relativa'   => $archivo['ruta_relativa'],
                    ':url_publica'     => ($archivo['url_publica'] ?? '') !== '' ? $archivo['url_publica'] : null,
                    ':mime_type'       => $archivo['mime_type'],
                    ':tamano_bytes'    => (int) ($archivo['tamano_bytes'] ?? 0),
                    ':es_inline'       => !empty($archivo['es_inline']) ? 1 : 0,
                    ':cid'             => ($archivo['cid'] ?? '') !== '' ? $archivo['cid'] : null,
                ]
            );
        }

        return $accion;
    }

    private function obtenerUltimoUid(int $usuarioId, string $carpetaSlug): int
    {
        $filas = Consultar_PDO(
            'SELECT ultimo_uid FROM correo_ionos_sync WHERE usuario_id = :usuario_id AND carpeta = :carpeta LIMIT 1',
            [
                ':usuario_id' => $usuarioId,
                ':carpeta'    => $carpetaSlug,
            ]
        );

        if (!empty($filas) && isset($filas[0]['ultimo_uid'])) {
            return (int) $filas[0]['ultimo_uid'];
        }

        $maximos = Consultar_PDO(
            'SELECT COALESCE(MAX(imap_uid), 0) AS max_uid FROM correo_ionos_mensajes WHERE usuario_id = :usuario_id AND carpeta = :carpeta',
            [
                ':usuario_id' => $usuarioId,
                ':carpeta'    => $carpetaSlug,
            ]
        );

        return !empty($maximos) ? (int) ($maximos[0]['max_uid'] ?? 0) : 0;
    }

    private function registrarEstadoSync(
        int $usuarioId,
        string $carpetaSlug,
        int $ultimoUid,
        string $estado,
        ?string $error
    ): void {
        $errorCorto = $error !== null ? mb_substr($error, 0, 500, 'UTF-8') : null;

        Consultar_PDO(
            'INSERT INTO correo_ionos_sync (usuario_id, carpeta, ultimo_uid, ultima_sync, estado_sync, ultimo_error)
             VALUES (:usuario_id, :carpeta, :ultimo_uid, NOW(), :estado_sync, :ultimo_error)
             ON DUPLICATE KEY UPDATE
                 ultimo_uid = GREATEST(ultimo_uid, VALUES(ultimo_uid)),
                 ultima_sync = VALUES(ultima_sync),
                 estado_sync = VALUES(estado_sync),
                 ultimo_error = VALUES(ultimo_error)',
            [
                ':usuario_id'   => $usuarioId,
                ':carpeta'      => $carpetaSlug,
                ':ultimo_uid'   => max(0, $ultimoUid),
                ':estado_sync'  => $estado === 'error' ? 'error' : 'ok',
                ':ultimo_error' => $errorCorto,
            ]
        );
    }
}