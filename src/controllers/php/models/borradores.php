<?php

if (!defined('BORRADORES_MAX_ARCHIVO_BYTES')) {
    define('BORRADORES_MAX_ARCHIVO_BYTES', 25 * 1024 * 1024); // por archivo
}
if (!defined('BORRADORES_MAX_TOTAL_BYTES')) {
    define('BORRADORES_MAX_TOTAL_BYTES', 35 * 1024 * 1024);   // adjuntos + imágenes del borrador
}

/* ---------- Respuestas (JsonResponse::success/error reciben primero el mensaje) ---------- */

function Borradores_Responder($data, string $mensaje, int $http = 200): void
{
    JsonResponse::success($mensaje, $data, $http);
}

/** Los errores de negocio responden HTTP 200 con ok:false (el cliente lee `ok`); la sesión inválida usa 401. */
function Borradores_Fallar(string $mensaje, int $http = 200, $data = null): void
{
    JsonResponse::error($mensaje, $data, $http);
}

function Borradores_ObtenerUsuarioId(): int
{
    if (session_status() !== PHP_SESSION_ACTIVE && !headers_sent()) {
        @session_start();
    }

    if (isset($_SESSION['usuario']) && is_array($_SESSION['usuario']) && is_numeric($_SESSION['usuario']['id'] ?? null)) {
        return (int) $_SESSION['usuario']['id'];
    }

    return (int) (
        $_SESSION['usuario_id']
        ?? $_SESSION['user_id']
        ?? $_SESSION['id_usuario']
        ?? 0
    );
}

function Borradores_NormalizarListaJson($valor): string
{
    if (is_array($valor)) {
        return json_encode(array_values($valor), JSON_UNESCAPED_UNICODE) ?: '[]';
    }

    if (is_string($valor) && trim($valor) !== '') {
        $decoded = json_decode($valor, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            return json_encode(array_values($decoded), JSON_UNESCAPED_UNICODE) ?: '[]';
        }
    }

    return '[]';
}

function Borradores_DecodificarListaJson($valor): array
{
    if (is_array($valor)) {
        return array_values($valor);
    }

    if (is_string($valor) && trim($valor) !== '') {
        $decoded = json_decode($valor, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            return array_values($decoded);
        }
    }

    return [];
}

function Borradores_HtmlATextoPlano(string $html): string
{
    $conSaltos = preg_replace('/<(br|p|div|li|tr)\b[^>]*>/i', "\n", $html) ?? $html;
    $texto = strip_tags($conSaltos);
    $texto = html_entity_decode($texto, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $texto = preg_replace('/[ \t]+/', ' ', $texto) ?? $texto;
    $texto = preg_replace('/\n{3,}/', "\n\n", $texto) ?? $texto;

    return trim($texto);
}

function Borradores_Entrada(): array
{
    $rawInput = file_get_contents('php://input');
    $jsonBody = [];

    if (is_string($rawInput) && trim($rawInput) !== '') {
        $tmp = json_decode($rawInput, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($tmp)) {
            $jsonBody = $tmp;
        }
    }

    return array_merge($_POST, $jsonBody);
}

function Borradores_IniABytes(string $valor): int
{
    $valor = trim($valor);
    if ($valor === '') {
        return 0;
    }
    $n = (float) $valor;
    switch (strtolower(substr($valor, -1))) {
        case 'g':
            $n *= 1024;
            // no break
        case 'm':
            $n *= 1024;
            // no break
        case 'k':
            $n *= 1024;
    }
    return (int) $n;
}

/**
 * Si la petición supera post_max_size, PHP deja $_POST y $_FILES vacíos SIN error:
 * el borrador se guardaría vacío y sin adjuntos. Aquí se detecta y se informa.
 */
function Borradores_VerificarLimitePost(): void
{
    $largo = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    $max = Borradores_IniABytes((string) ini_get('post_max_size'));

    if ($max > 0 && $largo > $max) {
        throw new RuntimeException(
            'La solicitud (' . round($largo / 1048576, 1) . ' MB) supera el límite del servidor post_max_size (' .
            ini_get('post_max_size') . '). Reduce el tamaño de los adjuntos o imágenes, o aumenta post_max_size y upload_max_filesize en php.ini.'
        );
    }
}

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

function Borradores_RaizProyecto(): string
{
    if (defined('RUTA_RAIZ') && is_dir((string) RUTA_RAIZ)) {
        return rtrim((string) RUTA_RAIZ, '/\\');
    }

    $dirActual = str_replace('\\', '/', __DIR__);
    $posSrc = strpos($dirActual, '/src/');
    if ($posSrc !== false) {
        return substr($dirActual, 0, $posSrc);
    }

    return dirname(__DIR__, 5);
}

function Borradores_BaseUrlRelativa(): string
{
    $scriptName = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
    $pos = strpos($scriptName, '/src/');
    if ($pos !== false) {
        return rtrim(substr($scriptName, 0, $pos), '/');
    }

    return '';
}

function Borradores_SanitizarNombreArchivo(string $nombre): string
{
    $base = str_replace(['\\', '/'], '', basename($nombre));
    $limpio = preg_replace('/[^a-zA-Z0-9._-]/', '_', $base) ?? 'archivo';
    $limpio = trim($limpio, '._');

    return $limpio !== '' ? mb_substr($limpio, 0, 180) : 'archivo';
}

/** Extensiones ejecutables: se guardan como .bin para que el servidor web nunca las ejecute. */
function Borradores_ExtensionSegura(string $ext): string
{
    $ext = strtolower($ext);
    $bloqueadas = [
        'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phtml', 'phar', 'phps', 'pht',
        'pl', 'py', 'cgi', 'sh', 'bat', 'cmd', 'exe', 'com', 'jsp', 'asp', 'aspx', 'htaccess'
    ];
    return in_array($ext, $bloqueadas, true) ? 'bin' : $ext;
}

function Borradores_EliminarDirectorioRecursivo(string $dir): void
{
    $raizReal = @realpath(Borradores_RaizProyecto());
    $dirReal = @realpath($dir);

    if ($dir === '' || !is_dir($dir)) {
        return;
    }

    if ($raizReal !== false && $dirReal !== false) {
        $raizNorm = rtrim(str_replace('\\', '/', $raizReal), '/');
        $dirNorm = rtrim(str_replace('\\', '/', $dirReal), '/');
        if ($dirNorm === $raizNorm || strpos($dirNorm, $raizNorm . '/') !== 0) {
            return;
        }
    }

    $items = @scandir($dir);
    if (!is_array($items)) {
        return;
    }

    foreach ($items as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }
        $ruta = $dir . DIRECTORY_SEPARATOR . $item;
        if (is_dir($ruta) && !is_link($ruta)) {
            Borradores_EliminarDirectorioRecursivo($ruta);
        } else {
            @unlink($ruta);
        }
    }

    @rmdir($dir);
}

/** Borra un archivo solo si está dentro de storage/borradores/{usuario}/. */
function Borradores_BorrarArchivoRelativo(string $rutaRelativa, int $usuarioId): void
{
    $rel = ltrim(str_replace('\\', '/', $rutaRelativa), '/');
    if ($rel === '' || strpos($rel, '..') !== false || strpos($rel, "storage/borradores/{$usuarioId}/") !== 0) {
        return;
    }

    $raizReal = @realpath(Borradores_RaizProyecto());
    $fisicaReal = @realpath(Borradores_RaizProyecto() . '/' . $rel);
    if ($raizReal === false || $fisicaReal === false || !is_file($fisicaReal)) {
        return;
    }

    $raizNorm = rtrim(str_replace('\\', '/', $raizReal), '/') . '/';
    if (strpos(str_replace('\\', '/', $fisicaReal), $raizNorm) === 0) {
        @unlink($fisicaReal);
    }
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

function Borradores_NormalizarListaArchivos(array $entry): array
{
    $normalizados = [];

    if (isset($entry['name']) && is_array($entry['name'])) {
        foreach ($entry['name'] as $idx => $nombre) {
            $normalizados[] = [
                'name'     => (string) $nombre,
                'tmp_name' => (string) ($entry['tmp_name'][$idx] ?? ''),
                'error'    => (int) ($entry['error'][$idx] ?? UPLOAD_ERR_NO_FILE),
                'size'     => (int) ($entry['size'][$idx] ?? 0),
                'type'     => (string) ($entry['type'][$idx] ?? ''),
            ];
        }
        return $normalizados;
    }

    if (isset($entry['name']) && is_string($entry['name'])) {
        $normalizados[] = [
            'name'     => $entry['name'],
            'tmp_name' => (string) ($entry['tmp_name'] ?? ''),
            'error'    => (int) ($entry['error'] ?? UPLOAD_ERR_NO_FILE),
            'size'     => (int) ($entry['size'] ?? 0),
            'type'     => (string) ($entry['type'] ?? ''),
        ];
    }

    return $normalizados;
}

/**
 * @param array $hashesInline Mapa [md5 => true] de las imágenes que ya van en el cuerpo.
 *                            Un archivo subido con ese mismo contenido no se guarda como adjunto.
 */
function Borradores_GuardarArchivosSubidos(int $borradorId, int $usuarioId, array $hashesInline = []): array
{
    $guardados = [];
    if (empty($_FILES) || !is_array($_FILES)) {
        return $guardados;
    }

    $archivosAProcesar = [];
    foreach ($_FILES as $campo => $entry) {
        if (!is_array($entry)) {
            continue;
        }
        foreach (Borradores_NormalizarListaArchivos($entry) as $archivo) {
            if (($archivo['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE && trim((string) ($archivo['name'] ?? '')) === '') {
                continue;
            }
            $archivo['_campo'] = (string) $campo;
            $archivosAProcesar[] = $archivo;
        }
    }

    if (empty($archivosAProcesar)) {
        return $guardados;
    }

    $subCarpetaRel = "storage/borradores/{$usuarioId}/{$borradorId}/adjuntos";
    $dirDestino = rtrim(Borradores_RaizProyecto(), '/\\') . '/' . $subCarpetaRel;

    if (!is_dir($dirDestino) && !mkdir($dirDestino, 0775, true) && !is_dir($dirDestino)) {
        throw new RuntimeException('No se pudo crear el directorio de adjuntos del borrador.');
    }

    $finfo = function_exists('finfo_open') ? @finfo_open(FILEINFO_MIME_TYPE) : false;
    $totalActual = Borradores_TotalBytesAdjuntos($borradorId, $usuarioId);

    try {
        foreach ($archivosAProcesar as $archivo) {
            $nombreRecibido = (string) ($archivo['name'] ?? 'desconocido');
            $errorCode = (int) ($archivo['error'] ?? UPLOAD_ERR_NO_FILE);
            if ($errorCode !== UPLOAD_ERR_OK) {
                $motivo = ($errorCode === UPLOAD_ERR_INI_SIZE || $errorCode === UPLOAD_ERR_FORM_SIZE)
                    ? 'excede upload_max_filesize (' . ini_get('upload_max_filesize') . ')'
                    : 'código PHP ' . $errorCode;
                throw new RuntimeException('Error al subir el archivo "' . $nombreRecibido . '" (' . $motivo . ').');
            }

            $tmpPath = (string) ($archivo['tmp_name'] ?? '');
            if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
                throw new RuntimeException('Archivo temporal no válido para: ' . $nombreRecibido);
            }

            $nombreSeguro = Borradores_SanitizarNombreArchivo($nombreRecibido);
            $tamano = (int) (@filesize($tmpPath) ?: 0);

            if ($tamano <= 0) {
                continue; // archivo vacío
            }
            if ($tamano > BORRADORES_MAX_ARCHIVO_BYTES) {
                throw new RuntimeException('"' . $nombreSeguro . '" supera el máximo de ' . (int) (BORRADORES_MAX_ARCHIVO_BYTES / 1048576) . ' MB.');
            }

            $hash = (string) (@md5_file($tmpPath) ?: '');

            // Es la misma imagen que ya está insertada en el cuerpo (guardada en inline/): no se duplica como adjunto.
            if ($hash !== '' && isset($hashesInline[$hash])) {
                continue;
            }

            // El cliente reenvía los mismos archivos en cada autoguardado: no se duplican.
            if ($hash !== '' && Borradores_BuscarAdjuntoDuplicado($borradorId, $usuarioId, $nombreSeguro, $tamano, $hash) !== null) {
                continue;
            }

            if ($totalActual + $tamano > BORRADORES_MAX_TOTAL_BYTES) {
                throw new RuntimeException('Los adjuntos del borrador exceden el total permitido de ' . (int) (BORRADORES_MAX_TOTAL_BYTES / 1048576) . ' MB.');
            }

            $ext = Borradores_ExtensionSegura(pathinfo($nombreSeguro, PATHINFO_EXTENSION));
            $nombreDisco = 'adj_' . bin2hex(random_bytes(8)) . ($ext !== '' ? '.' . $ext : '');
            $rutaFisica = $dirDestino . '/' . $nombreDisco;

            if (!move_uploaded_file($tmpPath, $rutaFisica)) {
                throw new RuntimeException('No se pudo guardar el archivo "' . $nombreSeguro . '" (revisa permisos de escritura en storage/borradores).');
            }

            $mime = trim((string) ($archivo['type'] ?? ''));
            if ($finfo) {
                $detectado = @finfo_file($finfo, $rutaFisica);
                if (is_string($detectado) && trim($detectado) !== '') {
                    $mime = trim($detectado);
                }
            }
            if ($mime === '' && $ext === 'pdf') {
                $mime = 'application/pdf';
            } elseif ($mime === '') {
                $mime = 'application/octet-stream';
            }

            $guardados[] = Borradores_RegistrarAdjunto(
                $borradorId,
                $usuarioId,
                $nombreSeguro,
                $subCarpetaRel . '/' . $nombreDisco,
                $mime,
                $tamano,
                false,
                $nombreDisco
            );
            $totalActual += $tamano;
        }
    } finally {
        $finfo = null;
    }

    return $guardados;
}

function Borradores_ExtraerImagenesBase64(string $cuerpoHtml, int $borradorId, int $usuarioId): array
{
    $imagenesGuardadas = [];
    if ($cuerpoHtml === '' || stripos($cuerpoHtml, 'data:image/') === false) {
        return ['html' => $cuerpoHtml, 'imagenes' => $imagenesGuardadas];
    }

    $subCarpetaRel = "storage/borradores/{$usuarioId}/{$borradorId}/inline";
    $dirDestino = rtrim(Borradores_RaizProyecto(), '/\\') . '/' . $subCarpetaRel;

    if (!is_dir($dirDestino) && !mkdir($dirDestino, 0775, true) && !is_dir($dirDestino)) {
        throw new RuntimeException('No se pudo crear el directorio de imágenes del borrador.');
    }

    // SVG excluido a propósito: puede contener scripts y se serviría desde una URL pública.
    $extMap = [
        'jpeg' => 'jpg',
        'jpg'  => 'jpg',
        'png'  => 'png',
        'gif'  => 'gif',
        'webp' => 'webp',
        'bmp'  => 'bmp',
    ];
    $mimeMap = [
        'jpg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'bmp' => 'image/bmp',
    ];

    // Imágenes en línea ya guardadas, por ruta: la misma imagen no se guarda dos veces.
    $existentes = [];
    foreach (Borradores_ObtenerAdjuntos($borradorId, $usuarioId) as $adj) {
        if (!empty($adj['es_inline'])) {
            $existentes[$adj['ruta_relativa']] = $adj;
        }
    }

    $htmlActualizado = preg_replace_callback(
        '/(<img\b[^>]*?(?<![\w-])src=["\'])(data:image\/([a-zA-Z0-9+.-]+);base64,([^"\']+))(["\'][^>]*>)/i',
        function ($matches) use ($dirDestino, $subCarpetaRel, $borradorId, $usuarioId, $extMap, $mimeMap, &$existentes, &$imagenesGuardadas) {
            $prefijo = $matches[1];
            $subtipo = strtolower((string) $matches[3]);
            $base64Data = preg_replace('/\s+/', '', str_replace(' ', '+', (string) $matches[4])) ?? '';
            $sufijo = $matches[5];

            if (!isset($extMap[$subtipo])) {
                return $matches[0];
            }

            $binario = base64_decode($base64Data, true);
            if ($binario === false || strlen($binario) === 0 || strlen($binario) > BORRADORES_MAX_ARCHIVO_BYTES) {
                return $matches[0];
            }

            // Debe ser realmente una imagen.
            if (function_exists('getimagesizefromstring') && @getimagesizefromstring($binario) === false) {
                return $matches[0];
            }

            $ext = $extMap[$subtipo];
            $nombreDisco = 'img_' . md5($binario) . '.' . $ext;
            $rutaFisica = $dirDestino . '/' . $nombreDisco;
            $rutaRelativa = $subCarpetaRel . '/' . $nombreDisco;

            if (!is_file($rutaFisica) && file_put_contents($rutaFisica, $binario) === false) {
                return $matches[0];
            }

            if (isset($existentes[$rutaRelativa])) {
                $registro = $existentes[$rutaRelativa];
            } else {
                $registro = Borradores_RegistrarAdjunto(
                    $borradorId,
                    $usuarioId,
                    $nombreDisco,          // coincide con el nombre del src para que el envío pueda emparejarla
                    $rutaRelativa,
                    $mimeMap[$ext] ?? 'image/' . $ext,
                    strlen($binario),
                    true,
                    $nombreDisco
                );
                $existentes[$rutaRelativa] = $registro;
            }

            $imagenesGuardadas[$rutaRelativa] = $registro;

            return $prefijo . $registro['url'] . $sufijo;
        },
        $cuerpoHtml
    );

    return [
        'html'     => is_string($htmlActualizado) ? $htmlActualizado : $cuerpoHtml,
        'imagenes' => array_values($imagenesGuardadas),
    ];
}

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

        Borradores_Responder([
            'borrador_id' => $borradorId,
            'id'          => $borradorId,
            'cuerpo_html' => $cuerpoHtmlFinal,
            'adjuntos'    => $adjuntosFinales,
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