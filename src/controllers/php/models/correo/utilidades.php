<?php

function Correo_EsImagenBase(string $ruta, string $nombre, string $mimeType = ''): bool
{
    $mime = strtolower(trim($mimeType));
    if (strpos($mime, 'image/') === 0) {
        return true;
    }

    $ext = strtolower(pathinfo($nombre !== '' ? $nombre : $ruta, PATHINFO_EXTENSION));
    return in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'], true);
}

function Correo_SanitizarCidBase(string $base, int $indice): string
{
    $limpio = preg_replace('/[^a-zA-Z0-9_-]/', '_', pathinfo($base, PATHINFO_FILENAME));
    $limpio = trim((string) $limpio, '_');
    if ($limpio === '') {
        $limpio = 'img';
    }
    return 'cid_' . $indice . '_' . substr($limpio, 0, 32);
}

function Correo_ObtenerUsuarioIdActual(array $data = []): int
{
    if (session_status() !== PHP_SESSION_ACTIVE && !headers_sent()) {
        @session_start();
    }

    if (function_exists('Borradores_ObtenerUsuarioId')) {
        $uid = (int) Borradores_ObtenerUsuarioId();
        if ($uid > 0) {
            return $uid;
        }
    }

    if (isset($_SESSION['usuario']) && is_array($_SESSION['usuario']) && is_numeric($_SESSION['usuario']['id'] ?? null)) {
        return (int) $_SESSION['usuario']['id'];
    }

    $uidSesion = (int) (
        $_SESSION['usuario_id']
        ?? $_SESSION['user_id']
        ?? $_SESSION['id_usuario']
        ?? 0
    );
    if ($uidSesion > 0) {
        return $uidSesion;
    }

    // Último recurso: el valor enviado por el cliente (no es confiable si hay sesión).
    if (isset($data['usuario_id']) && is_numeric($data['usuario_id']) && (int) $data['usuario_id'] > 0) {
        return (int) $data['usuario_id'];
    }

    return 0;
}

/**
 * Combina el estilo base con el estilo existente de la imagen (esté antes o después de src).
 * El estilo existente va al final, así que conserva el tamaño/alineación que eligió el usuario.
 */
function Correo_AplicarEstiloImg(string $antes, string $despues, string $estiloBase): array
{
    $existente = '';
    $extraer = static function (string $s) use (&$existente): string {
        return preg_replace_callback(
            '/\sstyle\s*=\s*(["\'])(.*?)\1/is',
            static function (array $m) use (&$existente): string {
                $v = trim($m[2]);
                if ($v !== '') {
                    $existente .= rtrim($v, ';') . ';';
                }
                return '';
            },
            $s
        ) ?? $s;
    };

    $antes = $extraer($antes);
    $despues = $extraer($despues);
    $estilo = htmlspecialchars($estiloBase . $existente, ENT_QUOTES | ENT_HTML5, 'UTF-8', false);

    return [$antes, $despues . ' style="' . $estilo . '"'];
}

function Correo_MensajeErrorSubida(int $codigo): string
{
    switch ($codigo) {
        case UPLOAD_ERR_INI_SIZE:
        case UPLOAD_ERR_FORM_SIZE:
            return 'excede el tamaño permitido por el servidor';
        case UPLOAD_ERR_PARTIAL:
            return 'se recibió incompleto';
        case UPLOAD_ERR_NO_TMP_DIR:
        case UPLOAD_ERR_CANT_WRITE:
            return 'el servidor no pudo guardarlo';
        default:
            return 'error de subida (' . $codigo . ')';
    }
}