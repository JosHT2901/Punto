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
                $uidInt = (int) $uid;
                if ($uidInt <= 0) {
                    continue;
                }

                $mensaje = $this->obtenerMensajePorUid($uidInt, $carpetaSlug);
                if (!is_array($mensaje) || empty($mensaje)) {
                    continue;
                }

                $mensaje['imap_uid'] = (int) ($mensaje['imap_uid'] ?? $uidInt);
                $resultadoGuardado = $this->guardarMensajeEnBd($usuarioId, $carpetaSlug, $mensaje);
                if ($resultadoGuardado === 'insertado') {
                    $insertados++;
                } elseif ($resultadoGuardado === 'actualizado') {
                    $actualizados++;
                }

                if ($uidInt > $maxUidProcesado) {
                    $maxUidProcesado = $uidInt;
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
        } finally {
            if (method_exists($this, 'cerrar')) {
                $this->cerrar();
            }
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
                $insertados += (int) ($res['insertados'] ?? 0);
                $actualizados += (int) ($res['actualizados'] ?? 0);
            } catch (\Throwable $e) {
                $errores[$slug] = $e->getMessage();
            }
        }

        if (method_exists($this, 'cerrar')) {
            $this->cerrar();
        }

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
        if ($this->conexion === null || $ultimoUid < 0) {
            return [];
        }

        $desdeUid = $ultimoUid + 1;
        $busqueda = @imap_search($this->conexion, 'UID ' . $desdeUid . ':*', SE_UID);

        if (is_array($busqueda)) {
            $uids = [];
            foreach ($busqueda as $uidRaw) {
                $uid = (int) $uidRaw;
                if ($uid > $ultimoUid) {
                    $uids[] = $uid;
                }
            }
            $uids = array_values(array_unique($uids));
            sort($uids, SORT_NUMERIC);
            return $uids;
        }

        $overview = @imap_fetch_overview($this->conexion, $desdeUid . ':*', FT_UID);
        $uids = [];
        foreach (is_array($overview) ? $overview : [] as $o) {
            $uid = (int) ($o->uid ?? 0);
            if ($uid > $ultimoUid) {
                $uids[] = $uid;
            }
        }
        $uids = array_values(array_unique($uids));
        sort($uids, SORT_NUMERIC);

        return $uids;
    }

    private function guardarMensajeEnBd(int $usuarioId, string $carpetaSlug, array $msg): string
    {
        $imapUid = (int) ($msg['imap_uid'] ?? 0);
        $filasExistentes = Consultar_PDO(
            'SELECT id FROM correo_ionos_mensajes WHERE usuario_id = :usuario_id AND carpeta = :carpeta AND imap_uid = :imap_uid LIMIT 1',
            [
                ':usuario_id' => $usuarioId,
                ':carpeta'    => $carpetaSlug,
                ':imap_uid'   => $imapUid,
            ]
        );

        $accion = 'insertado';
        $leidoValor = !empty($msg['leido']) ? 1 : 0;
        $destacadoValor = !empty($msg['destacado']) ? 1 : 0;
        $tieneAdjuntosValor = !empty($msg['tiene_adjuntos']) || !empty($msg['archivos']) ? 1 : 0;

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
                     leido = CASE WHEN leido = 1 THEN 1 ELSE :leido END,
                     destacado = CASE WHEN destacado = 1 THEN 1 ELSE :destacado END,
                     tiene_adjuntos = :tiene_adjuntos,
                     fecha_mensaje = :fecha_mensaje
                 WHERE id = :id AND usuario_id = :usuario_id',
                [
                    ':id'             => $mensajeId,
                    ':usuario_id'     => $usuarioId,
                    ':message_id'     => (string) ($msg['message_id'] ?? ''),
                    ':de_texto'       => (string) ($msg['de_texto'] ?? ''),
                    ':de_email'       => (string) ($msg['de_email'] ?? ''),
                    ':para_texto'     => (string) ($msg['para_texto'] ?? ''),
                    ':cc_texto'       => (string) ($msg['cc_texto'] ?? ''),
                    ':asunto'         => (string) ($msg['asunto'] ?? ''),
                    ':snippet'        => (string) ($msg['snippet'] ?? ''),
                    ':cuerpo_html'    => (string) ($msg['cuerpo_html'] ?? ''),
                    ':cuerpo_texto'   => (string) ($msg['cuerpo_texto'] ?? ''),
                    ':leido'          => $leidoValor,
                    ':destacado'      => $destacadoValor,
                    ':tiene_adjuntos' => $tieneAdjuntosValor,
                    ':fecha_mensaje'  => $msg['fecha_mensaje'] ?? null,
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
                    ':imap_uid'       => $imapUid,
                    ':message_id'     => (string) ($msg['message_id'] ?? ''),
                    ':de_texto'       => (string) ($msg['de_texto'] ?? ''),
                    ':de_email'       => (string) ($msg['de_email'] ?? ''),
                    ':para_texto'     => (string) ($msg['para_texto'] ?? ''),
                    ':cc_texto'       => (string) ($msg['cc_texto'] ?? ''),
                    ':asunto'         => (string) ($msg['asunto'] ?? ''),
                    ':snippet'        => (string) ($msg['snippet'] ?? ''),
                    ':cuerpo_html'    => (string) ($msg['cuerpo_html'] ?? ''),
                    ':cuerpo_texto'   => (string) ($msg['cuerpo_texto'] ?? ''),
                    ':leido'          => $leidoValor,
                    ':destacado'      => $destacadoValor,
                    ':tiene_adjuntos' => $tieneAdjuntosValor,
                    ':fecha_mensaje'  => $msg['fecha_mensaje'] ?? null,
                ],
                true
            );
        }

        foreach (($msg['archivos'] ?? []) as $archivo) {
            if (!is_array($archivo)) {
                continue;
            }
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
                    ':nombre_original' => (string) ($archivo['nombre_original'] ?? 'Adjunto'),
                    ':nombre_guardado' => (string) ($archivo['nombre_guardado'] ?? ''),
                    ':ruta_relativa'   => (string) ($archivo['ruta_relativa'] ?? ''),
                    ':url_publica'     => ($archivo['url_publica'] ?? '') !== '' ? (string) $archivo['url_publica'] : null,
                    ':mime_type'       => (string) ($archivo['mime_type'] ?? 'application/octet-stream'),
                    ':tamano_bytes'    => (int) ($archivo['tamano_bytes'] ?? 0),
                    ':es_inline'       => !empty($archivo['es_inline']) ? 1 : 0,
                    ':cid'             => ($archivo['cid'] ?? '') !== '' ? (string) $archivo['cid'] : null,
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