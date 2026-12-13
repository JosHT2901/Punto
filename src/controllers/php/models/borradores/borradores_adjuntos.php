<?php

/* ===== Adjuntos: tabla y consultas ===== */

function Borradores_AsegurarTablaAdjuntos(): void
{
    static $listo = false;
    if ($listo) {
        return;
    }

    Consultar_PDO(
        'CREATE TABLE IF NOT EXISTS `correos_borradores_adjuntos` (
            `id` BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
            `borrador_id` BIGINT(20) UNSIGNED NOT NULL,
            `usuario_id` BIGINT(20) UNSIGNED NOT NULL,
            `nombre_original` VARCHAR(255) NOT NULL COLLATE "utf8mb4_unicode_ci",
            `nombre_guardado` VARCHAR(255) NOT NULL DEFAULT "" COLLATE "utf8mb4_unicode_ci",
            `ruta_relativa` VARCHAR(500) NOT NULL COLLATE "utf8mb4_unicode_ci",
            `url_publica` VARCHAR(500) NOT NULL COLLATE "utf8mb4_unicode_ci",
            `mime_type` VARCHAR(120) NOT NULL DEFAULT "application/octet-stream" COLLATE "utf8mb4_unicode_ci",
            `tamano_bytes` BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
            `es_inline` TINYINT(1) NOT NULL DEFAULT 0,
            `fecha_creacion` DATETIME NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`id`) USING BTREE,
            INDEX `idx_cb_adj_borrador_usuario` (`borrador_id`, `usuario_id`) USING BTREE,
            CONSTRAINT `fk_cb_adj_borrador` FOREIGN KEY (`borrador_id`) REFERENCES `correos_borradores` (`id`) ON UPDATE RESTRICT ON DELETE CASCADE
        ) COLLATE="utf8mb4_unicode_ci" ENGINE=InnoDB'
    );

    // Migración: añade `nombre_guardado` si la tabla se creó antes de esta versión.
    $col = Consultar_PDO(
        'SELECT COUNT(*) AS n
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = "correos_borradores_adjuntos"
           AND COLUMN_NAME = "nombre_guardado"'
    );
    $existe = is_array($col) && !empty($col[0]) && (int) ($col[0]['n'] ?? 0) > 0;

    if (!$existe) {
        Consultar_PDO(
            'ALTER TABLE `correos_borradores_adjuntos`
             ADD COLUMN `nombre_guardado` VARCHAR(255) NOT NULL DEFAULT "" COLLATE "utf8mb4_unicode_ci" AFTER `nombre_original`'
        );
        Consultar_PDO(
            'UPDATE `correos_borradores_adjuntos`
             SET `nombre_guardado` = SUBSTRING_INDEX(`ruta_relativa`, "/", -1)
             WHERE `nombre_guardado` = ""'
        );
    }

    $listo = true;
}

function Borradores_RegistrarAdjunto(
    int $borradorId,
    int $usuarioId,
    string $nombreOriginal,
    string $rutaRelativa,
    string $mimeType,
    int $tamanoBytes,
    bool $esInline = false,
    string $nombreGuardado = ''
): array {
    Borradores_AsegurarTablaAdjuntos();

    $baseUrl = Borradores_BaseUrlRelativa();
    $rutaLimpia = ltrim(str_replace('\\', '/', $rutaRelativa), '/');
    $urlPublica = ($baseUrl !== '' ? $baseUrl : '') . '/' . $rutaLimpia;
    if ($nombreGuardado === '') {
        $nombreGuardado = basename($rutaLimpia);
    }

    $id = (int) Consultar_PDO(
        'INSERT INTO correos_borradores_adjuntos (
            borrador_id, usuario_id, nombre_original, nombre_guardado,
            ruta_relativa, url_publica, mime_type, tamano_bytes, es_inline
        ) VALUES (
            :borrador_id, :usuario_id, :nombre_original, :nombre_guardado,
            :ruta_relativa, :url_publica, :mime_type, :tamano_bytes, :es_inline
        )',
        [
            ':borrador_id'     => $borradorId,
            ':usuario_id'      => $usuarioId,
            ':nombre_original' => $nombreOriginal,
            ':nombre_guardado' => $nombreGuardado,
            ':ruta_relativa'   => $rutaLimpia,
            ':url_publica'     => $urlPublica,
            ':mime_type'       => $mimeType,
            ':tamano_bytes'    => max(0, $tamanoBytes),
            ':es_inline'       => $esInline ? 1 : 0,
        ],
        true
    );

    return [
        'id'              => $id,
        'nombre'          => $nombreOriginal,
        'nombre_original' => $nombreOriginal,
        'nombre_guardado' => $nombreGuardado,
        'ruta_relativa'   => $rutaLimpia,
        'url'             => $urlPublica,
        'tipo'            => $mimeType,
        'mime_type'       => $mimeType,
        'tamano'          => max(0, $tamanoBytes),
        'tamano_bytes'    => max(0, $tamanoBytes),
        'es_inline'       => $esInline,
        'guardado'        => true,
        'listo'           => true,
    ];
}

function Borradores_ObtenerAdjuntos(int $borradorId, int $usuarioId): array
{
    Borradores_AsegurarTablaAdjuntos();

    $rows = Consultar_PDO(
        'SELECT id, nombre_original, nombre_guardado, ruta_relativa, url_publica, mime_type, tamano_bytes, es_inline, fecha_creacion
         FROM correos_borradores_adjuntos
         WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id
         ORDER BY id ASC',
        [
            ':borrador_id' => $borradorId,
            ':usuario_id'  => $usuarioId,
        ]
    );

    if (!is_array($rows)) {
        return [];
    }

    return array_map(function ($r) {
        return [
            'id'              => (int) $r['id'],
            'nombre'          => (string) $r['nombre_original'],
            'nombre_original' => (string) $r['nombre_original'],
            'nombre_guardado' => (string) ($r['nombre_guardado'] ?? ''),
            'ruta_relativa'   => (string) $r['ruta_relativa'],
            'url'             => (string) $r['url_publica'],
            'tipo'            => (string) $r['mime_type'],
            'mime_type'       => (string) $r['mime_type'],
            'tamano'          => (int) $r['tamano_bytes'],
            'tamano_bytes'    => (int) $r['tamano_bytes'],
            'es_inline'       => (int) ($r['es_inline'] ?? 0) === 1,
            'guardado'        => true,
            'listo'           => true,
        ];
    }, $rows);
}

function Borradores_TotalBytesAdjuntos(int $borradorId, int $usuarioId): int
{
    $rows = Consultar_PDO(
        'SELECT COALESCE(SUM(tamano_bytes), 0) AS total
         FROM correos_borradores_adjuntos
         WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id',
        [':borrador_id' => $borradorId, ':usuario_id' => $usuarioId]
    );
    return is_array($rows) && !empty($rows[0]) ? (int) $rows[0]['total'] : 0;
}

/** Devuelve el adjunto ya guardado con el mismo nombre, tamaño y contenido (evita duplicar en cada autoguardado). */
function Borradores_BuscarAdjuntoDuplicado(int $borradorId, int $usuarioId, string $nombre, int $tamano, string $hash): ?array
{
    $rows = Consultar_PDO(
        'SELECT id, ruta_relativa
         FROM correos_borradores_adjuntos
         WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id
           AND es_inline = 0 AND nombre_original = :nombre AND tamano_bytes = :tamano',
        [
            ':borrador_id' => $borradorId,
            ':usuario_id'  => $usuarioId,
            ':nombre'      => $nombre,
            ':tamano'      => $tamano,
        ]
    );
    if (!is_array($rows)) {
        return null;
    }

    $raiz = rtrim(Borradores_RaizProyecto(), '/\\');
    foreach ($rows as $r) {
        $fisica = $raiz . '/' . ltrim((string) $r['ruta_relativa'], '/');
        if (is_file($fisica) && @md5_file($fisica) === $hash) {
            return $r;
        }
    }
    return null;
}

/* ===== Adjuntos: sincronización y poda ===== */

/**
 * Hashes (md5) de las imágenes en línea que siguen apareciendo en el cuerpo.
 * Esas imágenes se guardan en disco como img_{md5}.ext, así que el hash sale del propio nombre.
 * Sirve para no volver a guardar como adjunto el archivo de una imagen que el usuario ya insertó en el cuerpo.
 */
function Borradores_HashesImagenesEnCuerpo(int $borradorId, int $usuarioId, string $cuerpoHtml): array
{
    $hashes = [];

    foreach (Borradores_ObtenerAdjuntos($borradorId, $usuarioId) as $adj) {
        if (empty($adj['es_inline'])) {
            continue;
        }

        $nombre = (string) ($adj['nombre_guardado'] ?? '');
        if ($nombre === '') {
            $nombre = basename((string) ($adj['ruta_relativa'] ?? ''));
        }
        if ($nombre === '' || strpos($cuerpoHtml, $nombre) === false) {
            continue;
        }

        if (preg_match('/^img_([a-f0-9]{32})\./i', $nombre, $m)) {
            $hashes[strtolower($m[1])] = true;
        }
    }

    return $hashes;
}

/**
 * Si el cliente envía la lista actual de adjuntos guardados, se eliminan los que el usuario quitó.
 * Los adjuntos en línea (imágenes) se gestionan según el contenido del cuerpo.
 */
function Borradores_SincronizarAdjuntosGuardados(int $borradorId, int $usuarioId, array $lista): void
{
    $ids = [];
    $rutas = [];
    foreach ($lista as $item) {
        if (!is_array($item)) {
            continue;
        }
        if (isset($item['id']) && is_numeric($item['id'])) {
            $ids[(int) $item['id']] = true;
        }
        $ruta = ltrim(str_replace('\\', '/', (string) ($item['ruta_relativa'] ?? '')), '/');
        if ($ruta !== '') {
            $rutas[$ruta] = true;
        }
    }

    $rows = Consultar_PDO(
        'SELECT id, ruta_relativa
         FROM correos_borradores_adjuntos
         WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id AND es_inline = 0',
        [':borrador_id' => $borradorId, ':usuario_id' => $usuarioId]
    );
    if (!is_array($rows)) {
        return;
    }

    foreach ($rows as $r) {
        $id = (int) $r['id'];
        $ruta = ltrim((string) $r['ruta_relativa'], '/');
        if (isset($ids[$id]) || isset($rutas[$ruta])) {
            continue;
        }
        Borradores_BorrarArchivoRelativo($ruta, $usuarioId);
        Consultar_PDO(
            'DELETE FROM correos_borradores_adjuntos WHERE id = :id AND usuario_id = :usuario_id',
            [':id' => $id, ':usuario_id' => $usuarioId]
        );
    }
}

/** Elimina las imágenes en línea que ya no aparecen en el cuerpo del borrador. */
function Borradores_PodarImagenesInline(int $borradorId, int $usuarioId, string $cuerpoHtml): void
{
    $rows = Consultar_PDO(
        'SELECT id, nombre_guardado, ruta_relativa
         FROM correos_borradores_adjuntos
         WHERE borrador_id = :borrador_id AND usuario_id = :usuario_id AND es_inline = 1',
        [':borrador_id' => $borradorId, ':usuario_id' => $usuarioId]
    );
    if (!is_array($rows)) {
        return;
    }

    foreach ($rows as $r) {
        $nombre = (string) ($r['nombre_guardado'] ?? '');
        if ($nombre === '') {
            $nombre = basename((string) $r['ruta_relativa']);
        }
        if ($nombre !== '' && strpos($cuerpoHtml, $nombre) !== false) {
            continue;
        }
        Borradores_BorrarArchivoRelativo((string) $r['ruta_relativa'], $usuarioId);
        Consultar_PDO(
            'DELETE FROM correos_borradores_adjuntos WHERE id = :id AND usuario_id = :usuario_id',
            [':id' => (int) $r['id'], ':usuario_id' => $usuarioId]
        );
    }
}