<?php

declare(strict_types=1);

trait IonosConexionTrait
{
    /**
     * Abre la conexión IMAP. Siempre entra por INBOX y, si se pide otra carpeta,
     * resuelve su nombre real en el servidor y la abre con imap_reopen().
     */
    public function conectar(string $carpeta = 'inbox'): void
    {
        $slug = $this->normalizarCarpetaSlug($carpeta);

        if ($this->conexion === null) {
            $this->abrirSesion();
        }

        if ($this->carpetaActual !== $slug) {
            $this->abrirCarpeta($slug);
        }
    }

    public function cerrar(): void
    {
        if ($this->conexion !== null) {
            @imap_close($this->conexion);
            $this->conexion = null;
        }
        $this->carpetaActual = null;
        $this->rutaActual = null;
        $this->mapaBuzones = null;
    }

    private function abrirSesion(): void
    {
        @imap_errors();
        $this->baseRef = $this->construirReferencia();

        $conn = @imap_open($this->baseRef . 'INBOX', $this->username, $this->password, OP_READONLY, 1);
        if ($conn === false) {
            $error = imap_last_error() ?: 'No se pudo conectar por IMAP.';
            throw new \RuntimeException('Error IMAP IONOS: ' . $error);
        }

        $this->conexion = $conn;
        $this->carpetaActual = 'inbox';
        $this->rutaActual = $this->baseRef . 'INBOX';
    }

    private function abrirCarpeta(string $slug): void
    {
        if ($this->conexion === null) {
            $this->abrirSesion();
        }

        if ($slug === 'inbox') {
            $destino = $this->baseRef . 'INBOX';
        } else {
            $destino = $this->obtenerMapaBuzones()[$slug] ?? null;

            if ($destino === null) {
                $destino = $this->resolverBuzon($this->conexion, (string) $this->baseRef, $slug);
            }
        }

        if ($destino === null) {
            $disponibles = $this->listarBuzones($this->conexion, (string) $this->baseRef);
            throw new \RuntimeException(
                "No se encontró la carpeta '{$slug}' en IONOS. Buzones disponibles: "
                . ($disponibles ? implode(', ', $disponibles) : '(ninguno)')
            );
        }

        @imap_errors();
        if (!@imap_reopen($this->conexion, $destino, OP_READONLY, 1)) {
            $this->carpetaActual = null;
            $error = imap_last_error() ?: 'No se pudo abrir la carpeta.';
            throw new \RuntimeException("Error IMAP IONOS al abrir '{$slug}': " . $error);
        }

        $this->carpetaActual = $slug;
        $this->rutaActual = $destino;
    }

    /**
     * @return array<string, string>
     */
    private function obtenerMapaBuzones(): array
    {
        if ($this->mapaBuzones !== null) {
            return $this->mapaBuzones;
        }

        if ($this->conexion === null) {
            return [];
        }

        $lista = @imap_list($this->conexion, (string) $this->baseRef, '*');
        $lista = is_array($lista) ? $lista : [];
        $mapa = [];

        foreach (self::CANDIDATOS_CARPETA as $slug => $candidatos) {
            foreach ($lista as $ruta) {
                $nombre = $this->nombreLegibleBuzon((string) $ruta);
                $partes = preg_split('/[.\/]/', $nombre) ?: [$nombre];
                $ultimo = mb_strtolower(trim((string) end($partes)), 'UTF-8');

                if (in_array($ultimo, $candidatos, true)) {
                    $mapa[$slug] = (string) $ruta;
                    break;
                }
            }
        }

        return $this->mapaBuzones = $mapa;
    }

    private function construirReferencia(): string
    {
        $flags = '/imap';
        if ($this->secure === 'ssl' || $this->secure === 'smtps') {
            $flags .= '/ssl';
        } elseif ($this->secure === 'tls' || $this->secure === 'starttls') {
            $flags .= '/tls';
        }
        $flags .= '/novalidate-cert';

        return sprintf('{%s:%d%s}', $this->host, $this->port, $flags);
    }

    /**
     * @param resource|\IMAP\Connection|null $conn
     * @return string[]
     */
    private function listarBuzones($conn, string $base): array
    {
        if ($conn === null) {
            return [];
        }

        $lista = @imap_list($conn, $base, '*');
        if (!is_array($lista)) {
            return [];
        }

        $nombres = [];
        foreach ($lista as $ruta) {
            $nombres[] = $this->nombreLegibleBuzon((string) $ruta);
        }

        return $nombres;
    }

    /**
     * @param resource|\IMAP\Connection|null $conn
     */
    private function resolverBuzon($conn, string $base, string $slug): ?string
    {
        if ($conn === null) {
            return null;
        }

        $buscados = self::CANDIDATOS_CARPETA[$slug] ?? [mb_strtolower($slug, 'UTF-8')];

        $lista = @imap_list($conn, $base, '*');
        if (!is_array($lista)) {
            return null;
        }

        foreach ($lista as $ruta) {
            $nombre = $this->nombreLegibleBuzon((string) $ruta);
            $partes = preg_split('/[.\/]/', $nombre) ?: [$nombre];
            $ultimo = mb_strtolower(trim((string) end($partes)), 'UTF-8');

            if (in_array($ultimo, $buscados, true)) {
                return (string) $ruta;
            }
        }

        foreach ($lista as $ruta) {
            $nombre = mb_strtolower($this->nombreLegibleBuzon((string) $ruta), 'UTF-8');
            if (in_array($nombre, $buscados, true)) {
                return (string) $ruta;
            }
        }

        return null;
    }

    private function nombreLegibleBuzon(string $ruta): string
    {
        $sinHost = preg_replace('/^\{[^}]*\}/', '', $ruta) ?? $ruta;
        $decodificado = @mb_convert_encoding($sinHost, 'UTF-8', 'UTF7-IMAP');

        return is_string($decodificado) && $decodificado !== '' ? $decodificado : $sinHost;
    }

    private function normalizarCarpetaSlug(string $carpeta): string
    {
        $slug = mb_strtolower(trim($carpeta), 'UTF-8');
        if ($slug === '' || $slug === 'recibidos') {
            return 'inbox';
        }
        if ($slug === 'enviados') {
            return 'sent';
        }
        if ($slug === 'borradores') {
            return 'drafts';
        }
        if ($slug === 'papelera') {
            return 'trash';
        }
        return preg_replace('/[^a-z0-9_-]/', '', $slug) ?: 'inbox';
    }
}