<?php

declare(strict_types=1);

require_once __DIR__ . '/IonosConexionTrait.php';
require_once __DIR__ . '/IonosSincronizacionTrait.php';
require_once __DIR__ . '/IonosMensajeTrait.php';
require_once __DIR__ . '/IonosMimeTrait.php';
require_once __DIR__ . '/IonosAdjuntosTrait.php';

class IonosSyncService
{
    use IonosConexionTrait;
    use IonosSincronizacionTrait;
    use IonosMensajeTrait;
    use IonosMimeTrait;
    use IonosAdjuntosTrait;

    private string $host;
    private int $port;
    private string $username;
    private string $password;
    private string $secure;
    private string $storageBaseDir;
    private string $urlBaseAdjuntos;

    /** @var resource|\IMAP\Connection|null */
    private $conexion = null;

    /** Referencia base {host:puerto/flags} de la sesión abierta. */
    private ?string $baseRef = null;
    /** Slug de la carpeta abierta actualmente. */
    private ?string $carpetaActual = null;
    /** Ruta completa del buzón abierto (para imap_status). */
    private ?string $rutaActual = null;
    /** @var array<string, string>|null slug => ruta completa, resuelto con un solo imap_list */
    private ?array $mapaBuzones = null;

    /**
     * Nombres posibles (en minúscula) de cada carpeta especial en distintos servidores/idiomas.
     *
     * @var array<string, string[]>
     */
    private const CANDIDATOS_CARPETA = [
        'sent'   => ['sent', 'sent items', 'sent messages', 'sent mail', 'enviados', 'elementos enviados', 'mensajes enviados', 'gesendet'],
        'drafts' => ['drafts', 'draft', 'borradores', 'entwürfe', 'entwurfe'],
        'spam'   => ['spam', 'junk', 'junk e-mail', 'junk email', 'bulk mail', 'correo no deseado', 'no deseado', 'correo basura'],
        'trash'  => ['trash', 'deleted items', 'deleted messages', 'papelera', 'elementos eliminados', 'papierkorb'],
    ];

    public function __construct(array $config, string $storageBaseDir = '', string $urlBaseAdjuntos = '')
    {
        if (!function_exists('imap_open')) {
            throw new \RuntimeException('La extensión PHP IMAP (ext-imap) no está habilitada en el servidor.');
        }

        $this->host     = (string) ($config['host'] ?? $config['imap_host'] ?? 'imap.ionos.mx');
        $this->port     = (int) ($config['port'] ?? $config['imap_port'] ?? 993);
        $this->username = (string) ($config['user'] ?? $config['username'] ?? '');
        $this->password = (string) ($config['pass'] ?? $config['password'] ?? '');
        $this->secure   = strtolower(trim((string) ($config['secure'] ?? 'ssl')));

        if (function_exists('Descifrar_Payload') && $this->password !== '') {
            $descifrado = Descifrar_Payload($this->password);
            if (is_string($descifrado) && $descifrado !== '') {
                $this->password = $descifrado;
            }
        }

        $raizProyecto = dirname(__DIR__, 4);
        $this->storageBaseDir = $storageBaseDir !== ''
            ? rtrim($storageBaseDir, '/\\')
            : $raizProyecto . DIRECTORY_SEPARATOR . 'storage';

        if (!is_dir($this->storageBaseDir)) {
            @mkdir($this->storageBaseDir, 0775, true);
        }

        $this->urlBaseAdjuntos = rtrim($urlBaseAdjuntos, '/');
    }

    public function __destruct()
    {
        $this->cerrar();
    }
}