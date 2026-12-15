<?php
/**
 * Controlador de Correo
 * Centraliza y enruta las peticiones AJAX de manera segura.
 */

declare(strict_types=1);

if (function_exists('ob_get_level') && function_exists('ob_start') && ob_get_level() === 0) {
    @ob_start();
}

require_once __DIR__ . '/../main/controller.php';
require_once __DIR__ . '/../models/correo.php';
require_once __DIR__ . '/../services/IonosSyncService.php';

/** Respuesta JSON uniforme para errores propios de este controlador. */
function Correo_ResponderError(string $mensaje, int $codigo = 400): void
{
    if (class_exists('JsonResponse')) {
        JsonResponse::error($mensaje, null, $codigo);
        return;
    }

    if (ob_get_level() > 0) {
        @ob_end_clean();
    }
    http_response_code($codigo);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'ok'      => false,
        'status'  => false,
        'mensaje' => $mensaje,
        'data'    => null,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Verifica permiso en servidor si existe helper o permisos en sesión. */
function Correo_TienePermiso(string $permiso): bool
{
    if ($permiso === '') {
        return true;
    }

    if (function_exists('Tiene_Permiso')) {
        return (bool) Tiene_Permiso($permiso);
    }

    if (session_status() === PHP_SESSION_NONE) {
        @session_start();
    }

    $permisosSesion = $_SESSION['permisos'] ?? null;
    if (is_array($permisosSesion) && !empty($permisosSesion)) {
        return in_array($permiso, $permisosSesion, true);
    }

    return true;
}

// Validar estrictamente que la petición sea por POST (seguridad básica para AJAX)
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    Correo_ResponderError('Método no permitido.', 405);
}

// Si el cuerpo supera post_max_size, PHP deja $_POST y $_FILES vacíos sin avisar.
$tamanoPeticion = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($tamanoPeticion > 0 && empty($_POST) && empty($_FILES)) {
    error_log('[Correo] Petición descartada por PHP: CONTENT_LENGTH=' . $tamanoPeticion
        . ' post_max_size=' . ini_get('post_max_size')
        . ' upload_max_filesize=' . ini_get('upload_max_filesize'));
    Correo_ResponderError(
        'El correo es demasiado grande para el servidor (límite actual: ' . ini_get('post_max_size')
        . '). Reduce el tamaño de los adjuntos o aumenta post_max_size y upload_max_filesize en PHP.',
        413
    );
}

// Obtener la acción de forma segura eliminando espacios en blanco accidentales
$accion = strtolower(trim((string) ($_POST['accion'] ?? $_POST['ejecutar'] ?? '')));

if ($accion === '') {
    Correo_ResponderError('Acción no especificada.', 400);
}

// Normalizamos en $_POST['accion'] para DespacharAccion
$_POST['accion'] = $accion;

// Mapeo de acciones permitidas
$accionesPermitidas = [
    'enviar_correo_general'      => 'Enviar_Correo_General',
    'sincronizar_ionos'          => 'Correo_Ionos_Sincronizar',
    'sincronizar'                => 'Correo_Ionos_Sincronizar',
    'sincronizar_todas'          => 'Correo_Ionos_SincronizarTodas',
    'listar_ionos'               => 'Correo_Ionos_Listar',
    'listar_correos'             => 'Correo_Ionos_Listar',
    'obtener_mensajes_no_leidos' => 'Correo_Ionos_ObtenerNoLeidos',
    'no_leidos'                  => 'Correo_Ionos_ObtenerNoLeidos',
    'obtener_ionos'              => 'Correo_Ionos_Obtener',
    'obtener_adjunto_ionos'      => 'Correo_Ionos_Adjunto',
    'descargar_adjunto_ionos'    => 'Correo_Ionos_Adjunto',
    'marcar_leido'               => 'Correo_Ionos_MarcarLeido',
    'eliminar_mensajes'          => 'Correo_Ionos_EliminarMensajes',
    'eliminar_seleccionados'     => 'Correo_Ionos_EliminarMensajes',
];

if (!array_key_exists($accion, $accionesPermitidas)) {
    Correo_ResponderError('Acción no permitida.', 400);
}

$permisosPorAccion = [
    'enviar_correo_general'      => 'enviar_correo',
    'sincronizar_ionos'          => 'sincronizar_correo',
    'sincronizar'                => 'sincronizar_correo',
    'sincronizar_todas'          => 'sincronizar_correo',
    'listar_ionos'               => 'ver_correo',
    'listar_correos'             => 'ver_correo',
    'obtener_mensajes_no_leidos' => 'ver_correo',
    'no_leidos'                  => 'ver_correo',
    'obtener_ionos'              => 'ver_correo',
    'obtener_adjunto_ionos'      => 'ver_correo',
    'descargar_adjunto_ionos'    => 'ver_correo',
    'marcar_leido'               => 'ver_correo',
    'eliminar_mensajes'          => 'eliminar_correo',
    'eliminar_seleccionados'     => 'eliminar_correo',
];

$permisoRequerido = $permisosPorAccion[$accion] ?? '';
if ($permisoRequerido !== '' && !Correo_TienePermiso($permisoRequerido)) {
    Correo_ResponderError('No tienes permiso para realizar esta acción.', 403);
}

$funcionDestino = $accionesPermitidas[$accion];
if (!function_exists($funcionDestino)) {
    Correo_ResponderError('La acción solicitada no está implementada en el servidor.', 501);
}

// Ejecutar el despachador central
try {
    DespacharAccion($accionesPermitidas);
} catch (Throwable $e) {
    error_log('[Correo] Error no controlado en el controlador: ' . $e->getMessage()
        . ' en ' . $e->getFile() . ':' . $e->getLine());
    Correo_ResponderError('Error inesperado al procesar el correo.', 500);
}