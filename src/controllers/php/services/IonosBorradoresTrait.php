<?php

declare(strict_types=1);

/**
 * Guardar y borrar borradores en la carpeta de borradores de IONOS (IMAP).
 *
 * Usa una conexión propia y de corta vida (no toca $this->conexion ni el estado de la
 * sincronización), y solo depende de las propiedades que fija el constructor de IonosSyncService
 * (host, port, username, password, secure) y de la constante CANDIDATOS_CARPETA.
 */
trait IonosBorradoresTrait
{
    /** Dirección del buzón: se usa como remitente (From) del borrador. */
    public function direccionRemitente(): string
    {
        return $this->username;
    }

    /**
     * Agrega el mensaje MIME a la carpeta de borradores con la bandera \Draft.
     * Si ya existía una versión anterior (uid + uidvalidity), la elimina para reemplazarla.
     *
     * @return array{uid:int, uidvalidity:int}
     */
    public function guardarBorradorImap(
        string $mime,
        string $messageId,
        ?int $uidAnterior = null,
        ?int $uidValidityAnterior = null
    ): array {
        [$conn, $ruta] = $this->borradorImapAbrirCarpeta();

        try {
            $status = @imap_status($conn, $ruta, SA_UIDVALIDITY);
            $uidValidity = $status ? (int) $status->uidvalidity : 0;

            if (!@imap_append($conn, $ruta, $mime, '\\Draft \\Seen')) {
                throw new \RuntimeException('IONOS rechazó el borrador: ' . (imap_last_error() ?: 'error desconocido'));
            }

            @imap_ping($conn);
            $uids = @imap_search($conn, 'HEADER Message-ID "' . $messageId . '"', SE_UID);
            $nuevo = (is_array($uids) && $uids !== []) ? (int) max($uids) : 0;

            // La versión anterior solo se borra si ya se ubicó la nueva y el UID sigue siendo de esta carpeta.
            if (
                $nuevo > 0
                && $uidAnterior !== null && $uidAnterior > 0
                && $uidAnterior !== $nuevo
                && $uidValidityAnterior !== null && $uidValidityAnterior === $uidValidity
            ) {
                @imap_delete($conn, (string) $uidAnterior, FT_UID);
                @imap_expunge($conn);
            }

            return ['uid' => $nuevo, 'uidvalidity' => $uidValidity];
        } finally {
            @imap_close($conn);
        }
    }

    /** Elimina de IONOS la copia del borrador (si el UID sigue siendo válido). */
    public function eliminarBorradorImap(int $uid, ?int $uidValidity = null): bool
    {
        if ($uid <= 0) {
            return false;
        }

        [$conn, $ruta] = $this->borradorImapAbrirCarpeta();

        try {
            if ($uidValidity !== null && $uidValidity > 0) {
                $status = @imap_status($conn, $ruta, SA_UIDVALIDITY);
                if (!$status || (int) $status->uidvalidity !== $uidValidity) {
                    return false;
                }
            }

            $ok = @imap_delete($conn, (string) $uid, FT_UID);
            @imap_expunge($conn);

            return (bool) $ok;
        } finally {
            @imap_close($conn);
        }
    }

    private function borradorImapReferencia(): string
    {
        $flags = match ($this->secure) {
            'ssl', ''        => '/imap/ssl',
            'tls', 'starttls' => '/imap/tls',
            default          => '/imap/notls',
        };

        return '{' . $this->host . ':' . $this->port . $flags . '}';
    }

    /** @return array{0: mixed, 1: string} [conexión, ruta completa de la carpeta de borradores] */
    private function borradorImapAbrirCarpeta(): array
    {
        $ref = $this->borradorImapReferencia();

        $conn = @imap_open($ref, $this->username, $this->password, OP_HALFOPEN, 1);
        if (!$conn) {
            throw new \RuntimeException('No se pudo conectar a IONOS: ' . (imap_last_error() ?: 'error desconocido'));
        }

        try {
            $ruta = $this->borradorImapResolverCarpeta($conn, $ref);
            if (!@imap_reopen($conn, $ruta)) {
                throw new \RuntimeException('No se pudo abrir la carpeta de borradores de IONOS: ' . (imap_last_error() ?: 'error desconocido'));
            }
        } catch (\Throwable $e) {
            @imap_close($conn);
            throw $e;
        }

        return [$conn, $ruta];
    }

    private function borradorImapResolverCarpeta($conn, string $ref): string
    {
        $lista = @imap_list($conn, $ref, '*');
        if (!is_array($lista) || $lista === []) {
            throw new \RuntimeException('No se pudo listar las carpetas de IONOS: ' . (imap_last_error() ?: 'sin resultados'));
        }

        $candidatos = self::CANDIDATOS_CARPETA['drafts'];

        foreach ($lista as $completa) {
            $pos = strrpos($completa, '}');
            $nombre = $pos !== false ? substr($completa, $pos + 1) : $completa;

            $decodificado = @imap_utf7_decode($nombre);
            if (is_string($decodificado) && $decodificado !== '') {
                $nombre = mb_convert_encoding($decodificado, 'UTF-8', 'ISO-8859-1');
            }

            $partes = preg_split('/[.\/]/', $nombre) ?: [$nombre];
            $ultimo = mb_strtolower(trim((string) end($partes)));

            if (in_array($ultimo, $candidatos, true)) {
                return $completa;
            }
        }

        throw new \RuntimeException('No se encontró la carpeta de borradores en IONOS.');
    }
}