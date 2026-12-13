<?php

declare(strict_types=1);

if (function_exists('ob_get_level') && function_exists('ob_start') && ob_get_level() === 0) {
    @ob_start();
}

require_once __DIR__ . '/../services/IonosSyncService.php';

/** Carpetas que se sincronizan con la acción `sincronizar_todas`. */
const CORREO_IONOS_CARPETAS_SYNC = ['inbox', 'sent', 'drafts', 'spam', 'trash'];

/** Máximo de correos que se pide importar por carpeta en una sola sincronización. */
const CORREO_IONOS_LIMITE_MAX = 200;

/**
 * Limpia errores/alertas pendientes de la extensión IMAP y cualquier salida previa en búfer.
 */
function Correo_Ionos_LimpiarBuffersImap(): void
{
    if (function_exists('imap_errors')) {
        @imap_errors();
    }
    if (function_exists('imap_alerts')) {
        @imap_alerts();
    }
    if (function_exists('ob_get_level') && function_exists('ob_end_clean')) {
        while (ob_get_level() > 0) {
            @ob_end_clean();
        }
    }
}

/**
 * Carga y valida la configuración IMAP desde config/imap.php.
 *
 * @return array<string, mixed>
 */
function Correo_Ionos_ObtenerConfig(): array
{
    $rutaConfigImap = __DIR__ . '/../../../config/imap.php';
    if (!file_exists($rutaConfigImap)) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('El archivo de configuración IMAP no existe en el servidor.', null, 200);
    }

    $imapConfig = include $rutaConfigImap;

    if (
        !is_array($imapConfig) ||
        empty($imapConfig['host']) ||
        empty($imapConfig['user']) ||
        empty($imapConfig['pass'])
    ) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('La configuración IMAP no está completa (host, user, pass).', null, 200);
    }

    return $imapConfig;
}

/**
 * Obtiene el ID de usuario actual desde sesión o petición.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerUsuarioId(array $data = []): int
{
    if (session_status() === PHP_SESSION_NONE) {
        @session_start();
    }

    $id = $_SESSION['usuario_id']
        ?? ($_SESSION['id_usuario']
        ?? ($data['usuario_id']
        ?? ($_GET['usuario_id'] ?? 0)));

    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }

    return is_numeric($id) ? max(0, (int) $id) : 0;
}

/**
 * Límite de correos a importar por carpeta (entre 1 y CORREO_IONOS_LIMITE_MAX).
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerLimite(array $data = []): int
{
    if (isset($data['limite']) && is_numeric($data['limite'])) {
        return min(CORREO_IONOS_LIMITE_MAX, max(1, (int) $data['limite']));
    }

    return 30;
}

/**
 * Indica si se pidió reimportar todo ignorando el último UID guardado.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerForzar(array $data = []): bool
{
    return !empty($data['forzar']) || !empty($_GET['forzar']);
}

/**
 * Instancia IonosSyncService apuntando a punto_1/storage.
 */
function Correo_Ionos_CrearServicio(?array $imapConfig = null): IonosSyncService
{
    $config = $imapConfig ?? Correo_Ionos_ObtenerConfig();
    $storageDir = realpath(__DIR__ . '/../../../../storage') ?: (__DIR__ . '/../../../../storage');

    return new IonosSyncService(
        $config,
        $storageDir,
        '/storage'
    );
}

/**
 * Sincroniza una carpeta de IONOS hacia la base de datos.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Sincronizar(array $data = []): void
{
    try {
        @set_time_limit(180);

        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $carpetaRaw = (string) ($data['carpeta'] ?? ($_GET['carpeta'] ?? 'inbox'));
        $carpeta = strtolower(trim($carpetaRaw));
        if ($carpeta === '') {
            $carpeta = 'inbox';
        }

        $limite = Correo_Ionos_ObtenerLimite($data);
        $forzar = Correo_Ionos_ObtenerForzar($data);

        $service = Correo_Ionos_CrearServicio();
        $resSync = $service->sincronizarCarpeta($usuarioId, $carpeta, $limite, $forzar);
        $service->cerrar();

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Sincronización IMAP completada.', $resSync, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error en el servicio de correo IMAP: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Sincroniza todas las carpetas con UNA sola conexión IMAP.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_SincronizarTodas(array $data = []): void
{
    try {
        @set_time_limit(300);

        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $limite = Correo_Ionos_ObtenerLimite($data);
        $forzar = Correo_Ionos_ObtenerForzar($data);

        $service = Correo_Ionos_CrearServicio();
        $resultado = $service->sincronizarVarias(
            $usuarioId,
            CORREO_IONOS_CARPETAS_SYNC,
            $limite,
            $forzar
        );

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Sincronización IMAP completada.', $resultado, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error en el servicio de correo IMAP: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Lista mensajes almacenados en BD para una carpeta y filtro de búsqueda.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Listar(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $carpeta = (string) ($data['carpeta'] ?? ($_GET['carpeta'] ?? 'inbox'));
        $buscar = trim((string) ($data['buscar'] ?? ($_GET['buscar'] ?? '')));
        $carpetaFiltro = strtolower(trim($carpeta));

        $sql = 'SELECT id, carpeta, imap_uid, message_id, de_texto, de_email, para_texto, asunto, snippet, leido, destacado, tiene_adjuntos, fecha_mensaje
                FROM correo_ionos_mensajes
                WHERE usuario_id = :usuario_id';
        $params = [':usuario_id' => $usuarioId];

        if ($carpetaFiltro === 'starred') {
            $sql .= ' AND destacado = 1 AND carpeta != :papelera';
            $params[':papelera'] = 'trash';
        } elseif ($carpetaFiltro !== '' && $carpetaFiltro !== 'all') {
            $sql .= ' AND carpeta = :carpeta';
            $params[':carpeta'] = $carpetaFiltro;
        }

        if ($buscar !== '') {
            $sql .= ' AND (asunto LIKE :b1 OR de_texto LIKE :b2 OR de_email LIKE :b3 OR cuerpo_texto LIKE :b4)';
            $like = '%' . $buscar . '%';
            $params[':b1'] = $like;
            $params[':b2'] = $like;
            $params[':b3'] = $like;
            $params[':b4'] = $like;
        }

        $sql .= ' ORDER BY fecha_mensaje DESC, id DESC LIMIT 100';
        $resultado = Consultar_PDO($sql, $params);
        $mensajes = is_array($resultado) ? $resultado : [];

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Mensajes cargados.', [
            'mensajes' => $mensajes,
            'total'    => count($mensajes),
        ], 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al listar correos: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Obtiene un mensaje por ID y sus registros reales en correo_ionos_adjuntos.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Obtener(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $id = (int) ($data['id'] ?? ($data['mensaje_id'] ?? ($_GET['id'] ?? 0)));
        if ($id <= 0) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('ID de mensaje inválido.', null, 200);
        }

        $filas = Consultar_PDO(
            'SELECT * FROM correo_ionos_mensajes WHERE id = :id AND usuario_id = :usuario_id LIMIT 1',
            [':id' => $id, ':usuario_id' => $usuarioId]
        );
        if (empty($filas)) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('Mensaje no encontrado.', null, 200);
        }

        $mensaje = $filas[0];
        $adjuntos = Consultar_PDO(
            'SELECT id, mensaje_id, nombre_original, nombre_guardado, ruta_relativa, url_publica, mime_type, tamano_bytes, es_inline, cid
             FROM correo_ionos_adjuntos
             WHERE mensaje_id = :mensaje_id
             ORDER BY es_inline ASC, id ASC',
            [':mensaje_id' => (int) $mensaje['id']]
        );
        $mensaje['adjuntos'] = is_array($adjuntos) ? $adjuntos : [];

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Mensaje cargado.', $mensaje, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al obtener el correo: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Devuelve un adjunto en base64 (incluyendo ruta_relativa) o descarga directa.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Adjunto(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $adjuntoId = (int) ($data['adjunto_id'] ?? ($data['id'] ?? ($_GET['adjunto_id'] ?? ($_GET['id'] ?? 0))));
        if ($adjuntoId <= 0) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('ID de adjunto inválido.', null, 200);
        }

        $service = Correo_Ionos_CrearServicio();
        $descargaDirecta = !empty($data['descarga']) || !empty($_GET['descarga']);
        if ($descargaDirecta) {
            $enLinea = !empty($data['inline']) || !empty($_GET['inline']);
            $service->enviarDescarga($usuarioId, $adjuntoId, $enLinea);
            return;
        }

        $info = $service->obtenerAdjuntoBase64($usuarioId, $adjuntoId);
        $service->cerrar();

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Adjunto cargado.', $info, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al obtener adjunto: ' . $e->getMessage(), null, 200);
    }
}

// Enrutador de acciones (soporta `accion` o `ejecutar`)
$peticion = !empty($_POST) ? $_POST : $_GET;
$operacion = strtolower(trim((string) ($peticion['accion'] ?? ($peticion['ejecutar'] ?? 'listar'))));

if ($operacion === 'sincronizar_todas') {
    Correo_Ionos_SincronizarTodas($peticion);
} elseif ($operacion === 'sincronizar' || $operacion === 'sincronizar_ionos') {
    Correo_Ionos_Sincronizar($peticion);
} elseif ($operacion === 'obtener' || $operacion === 'obtener_ionos') {
    Correo_Ionos_Obtener($peticion);
} elseif ($operacion === 'adjunto' || $operacion === 'obtener_adjunto_ionos' || $operacion === 'descargar_adjunto_ionos') {
    Correo_Ionos_Adjunto($peticion);
} else {
    Correo_Ionos_Listar($peticion);
}