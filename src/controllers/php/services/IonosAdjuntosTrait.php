<?php

declare(strict_types=1);

trait IonosAdjuntosTrait
{
    /** @return array{ruta:string,ruta_relativa:string,nombre:string,mime:string,tamano:int} */
    public function obtenerAdjuntoFisico(int $usuarioId, int $adjuntoId): array
    {
        $filas = Consultar_PDO(
            'SELECT a.id, a.mensaje_id, a.nombre_original, a.nombre_guardado,
                    a.ruta_relativa, a.url_publica, a.mime_type, a.tamano_bytes,
                    m.carpeta, m.imap_uid
             FROM correo_ionos_adjuntos a
             INNER JOIN correo_ionos_mensajes m ON m.id = a.mensaje_id
             WHERE a.id = :id AND m.usuario_id = :usuario_id
             LIMIT 1',
            [':id' => $adjuntoId, ':usuario_id' => $usuarioId]
        );
        if (empty($filas)) {
            throw new \RuntimeException('Adjunto no encontrado.');
        }

        $fila = $filas[0];
        $rutaRelativa = $this->normalizarRutaRelativa((string) ($fila['ruta_relativa'] ?? ''));
        $ruta = $this->rutaFisicaSegura($rutaRelativa);

        if ($ruta === null) {
            $recuperado = $this->recuperarAdjuntoDesdeImap($adjuntoId, $fila);
            if ($recuperado !== null) {
                $ruta = $recuperado['ruta'];
                $rutaRelativa = $recuperado['ruta_relativa'];
            }
        }

        if ($ruta === null || !is_file($ruta)) {
            throw new \RuntimeException('No se pudo obtener el archivo del adjunto.');
        }

        $tamano = filesize($ruta);
        if ($tamano === false) {
            throw new \RuntimeException('No se pudo leer el tamaño del adjunto.');
        }

        return [
            'ruta'          => $ruta,
            'ruta_relativa' => $rutaRelativa,
            'nombre'        => (string) ($fila['nombre_original'] ?: ($fila['nombre_guardado'] ?? 'adjunto')),
            'mime'          => (string) ($fila['mime_type'] ?: 'application/octet-stream'),
            'tamano'        => (int) $tamano,
        ];
    }

    /** Devuelve metadatos incluyendo `ruta_relativa` para respuestas JSON. */
    public function obtenerAdjuntoMeta(int $usuarioId, int $adjuntoId): array
    {
        $info = $this->obtenerAdjuntoFisico($usuarioId, $adjuntoId);

        return [
            'nombre'        => $info['nombre'],
            'ruta_relativa' => $info['ruta_relativa'],
            'mime'          => $info['mime'],
            'tamano'        => $info['tamano'],
        ];
    }

    /** Descarga directa (GET con la sesión del usuario). Termina la ejecución. */
    public function enviarDescarga(int $usuarioId, int $adjuntoId, bool $enLinea = false): void
    {
        $info = $this->obtenerAdjuntoFisico($usuarioId, $adjuntoId);

        $mime = preg_match('#^[\w.+-]+/[\w.+-]+$#', $info['mime']) ? $info['mime'] : 'application/octet-stream';
        $puedeVerse = (bool) preg_match('#^(image/(png|jpe?g|gif|webp|bmp)|application/pdf)$#i', $mime);
        $disp = ($enLinea && $puedeVerse) ? 'inline' : 'attachment';

        $fallback = preg_replace('/[^\x20-\x7E]/', '_', str_replace(['"', '\\'], '_', $info['nombre'])) ?? 'adjunto';
        $fallback = $fallback !== '' ? $fallback : 'adjunto';

        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        header('Content-Type: ' . ($puedeVerse ? $mime : 'application/octet-stream'));
        header('Content-Disposition: ' . $disp . '; filename="' . $fallback . '"; filename*=UTF-8\'\'' . rawurlencode($info['nombre']));
        header('Content-Length: ' . $info['tamano']);
        if ($info['ruta_relativa'] !== '') {
            header('X-Ruta-Relativa: ' . str_replace(["\r", "\n"], '', $info['ruta_relativa']));
        }
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, max-age=0, must-revalidate');

        $bytes = @readfile($info['ruta']);
        if ($bytes === false) {
            http_response_code(500);
        }
        exit;
    }

    /** Para respuestas JSON: incluye `ruta_relativa` y `contenido_base64`. */
    public function obtenerAdjuntoBase64(int $usuarioId, int $adjuntoId): array
    {
        $info = $this->obtenerAdjuntoFisico($usuarioId, $adjuntoId);
        $contenido = @file_get_contents($info['ruta']);
        if ($contenido === false) {
            throw new \RuntimeException('No se pudo leer el contenido del adjunto.');
        }

        return [
            'nombre'           => $info['nombre'],
            'ruta_relativa'    => $info['ruta_relativa'],
            'mime'             => $info['mime'],
            'contenido_base64' => base64_encode($contenido),
        ];
    }

    private function normalizarRutaRelativa(string $rutaRelativa): string
    {
        $limpia = ltrim(str_replace('\\', '/', trim($rutaRelativa)), '/');
        if ($limpia === '') {
            return '';
        }

        $segmentos = [];
        foreach (explode('/', $limpia) as $seg) {
            if ($seg === '' || $seg === '.') {
                continue;
            }
            if ($seg === '..') {
                return '';
            }
            $segmentos[] = $seg;
        }

        return implode('/', $segmentos);
    }

    /**
     * Raíz del proyecto (`punto_1`) y carpeta `punto_1/storage`.
     *
     * @return string[]
     */
    private function directoriosStorageCandidatos(): array
    {
        $dirs = [];
        $raizProyecto = dirname(__DIR__, 4); // .../punto_1
        $storageDir   = $raizProyecto . '/storage'; // .../punto_1/storage

        if (property_exists($this, 'storageBaseDir') && is_string($this->storageBaseDir) && $this->storageBaseDir !== '') {
            $base = rtrim($this->storageBaseDir, '/\\');
            $dirs[] = $base;
            $padre = dirname($base);
            if ($padre !== '' && $padre !== $base) {
                $dirs[] = $padre;
            }
        }

        $dirs[] = $storageDir;
        $dirs[] = $raizProyecto;

        return array_values(array_unique(array_filter($dirs)));
    }

    private function rutaFisicaSegura(string $rutaRelativa): ?string
    {
        $rel = $this->normalizarRutaRelativa($rutaRelativa);
        if ($rel === '') {
            return null;
        }

        // Si viene "sent/60/archivos/...", también probamos "storage/sent/60/..." contra raíz del proyecto,
        // y si viene "storage/sent/60/...", probamos "sent/60/..." contra punto_1/storage.
        $variantes = [$rel];
        if (stripos($rel, 'storage/') === 0) {
            $variantes[] = substr($rel, 8);
        } else {
            $variantes[] = 'storage/' . $rel;
        }

        foreach ($this->directoriosStorageCandidatos() as $dirBase) {
            if (!is_dir($dirBase)) {
                continue;
            }
            $baseReal = realpath($dirBase);
            if ($baseReal === false) {
                continue;
            }

            $baseNorm = rtrim(str_replace('\\', '/', $baseReal), '/') . '/';

            foreach ($variantes as $varRel) {
                if ($varRel === '') {
                    continue;
                }
                $candidata = $baseReal . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $varRel);
                $real = realpath($candidata);
                if ($real === false || !is_file($real)) {
                    continue;
                }

                $realNorm = str_replace('\\', '/', $real);
                if (strncmp($realNorm, $baseNorm, strlen($baseNorm)) === 0) {
                    return $real;
                }
            }
        }

        return null;
    }

    /**
     * Vuelve a descargar el mensaje desde IMAP y regenera los archivos que faltan en disco.
     *
     * @return array{ruta:string,ruta_relativa:string}|null
     */
    private function recuperarAdjuntoDesdeImap(int $adjuntoId, array $fila): ?array
    {
        $uid = (int) ($fila['imap_uid'] ?? 0);
        $carpeta = (string) ($fila['carpeta'] ?? 'inbox');
        $nombreBuscado = (string) ($fila['nombre_original'] ?? '');

        if ($uid <= 0 || !method_exists($this, 'obtenerMensajePorUid')) {
            return null;
        }

        try {
            $msg = $this->obtenerMensajePorUid($uid, $carpeta);
            if ($msg === null || empty($msg['archivos']) || !is_array($msg['archivos'])) {
                return null;
            }

            foreach ($msg['archivos'] as $a) {
                $nombreArchivo = (string) ($a['nombre_original'] ?? '');
                if ($nombreBuscado !== '' && $nombreArchivo !== $nombreBuscado) {
                    continue;
                }

                $rutaRel = $this->normalizarRutaRelativa((string) ($a['ruta_relativa'] ?? ''));
                $rutaFisica = $this->rutaFisicaSegura($rutaRel);
                if ($rutaFisica === null) {
                    continue;
                }

                $tamano = (int) (filesize($rutaFisica) ?: ($a['tamano_bytes'] ?? 0));
                Consultar_PDO(
                    'UPDATE correo_ionos_adjuntos
                     SET nombre_guardado = :ng, ruta_relativa = :rr, tamano_bytes = :tb
                     WHERE id = :id',
                    [
                        ':ng' => (string) ($a['nombre_guardado'] ?? basename($rutaFisica)),
                        ':rr' => $rutaRel,
                        ':tb' => $tamano,
                        ':id' => $adjuntoId,
                    ]
                );

                return [
                    'ruta'          => $rutaFisica,
                    'ruta_relativa' => $rutaRel,
                ];
            }
        } catch (\Throwable $e) {
            error_log('[IonosSync] No se pudo recuperar el adjunto #' . $adjuntoId . ': ' . $e->getMessage());
        }

        return null;
    }
}