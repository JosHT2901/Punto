<?php

/* ===== Núcleo: constantes, respuestas y utilidades ===== */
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

/* ===== Rutas y sistema de archivos ===== */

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