<?php
/**
 * Configuración de IMAP
 */

declare(strict_types=1);

$limpiarEnv = static function (string $clave, string $defecto = ''): string {
    $valor = $_ENV[$clave]
        ?? ($_SERVER[$clave]
        ?? (getenv($clave) !== false ? getenv($clave) : $defecto));

    $limpio = preg_replace('/[\x00-\x1F\x7F]/', '', (string) $valor) ?? '';
    return trim($limpio, " \t\n\r\0\x0B\"'");
};

$hostCrudo = $limpiarEnv('IMAP_HOST', 'imap.ionos.mx');
// Si por error pusieron un correo en IMAP_HOST, cae a imap.ionos.mx
$host = ($hostCrudo === '' || str_contains($hostCrudo, '@')) ? 'imap.ionos.mx' : $hostCrudo;

$usuario = $limpiarEnv('IMAP_USERNAME', $limpiarEnv('IMAP_USER', 'contacto@tiendas-etcetera.com'));
$password = $limpiarEnv('IMAP_PASSWORD', $limpiarEnv('IMAP_PASS', ''));
$fromEmail = $limpiarEnv('SMTP_FROM_EMAIL', $usuario);
$fromName = $limpiarEnv('SMTP_FROM_NAME', 'Etcétera de México');

return [
    'host'   => $host,
    'port'   => (int) $limpiarEnv('IMAP_PORT', '993'),
    'user'   => $usuario,
    'pass'   => $password,
    'secure' => strtolower($limpiarEnv('IMAP_SECURE', 'ssl')),
    'from'   => [
        'email' => $fromEmail,
        'name'  => $fromName,
    ],
];