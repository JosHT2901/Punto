<?php
/**
 * Controlador de Correo
 * Centraliza y enruta las peticiones AJAX de manera segura.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');

require_once __DIR__ . '/../main/controller.php';
require_once __DIR__ . '/../models/correo.php';
require_once __DIR__ . '/../services/IonosSyncService.php'; // ajusta la ruta al archivo de funciones IMAP

/** Respuesta JSON uniforme para errores propios de este controlador. */
function Correo_ResponderError(string $mensaje, int $codigo): void
{
    http_response_code($codigo);
    echo json_encode([
        'ok'      => false,
        'status'  => false,
        'mensaje' => $mensaje,
        'data'    => null,
    ], JSON_UNESCAPED_UNICODE);
    exit;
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

// Si viene como 'ejecutar', lo normalizamos en $_POST['accion'] para DespacharAccion
if ($accion !== '' && !isset($_POST['accion'])) {
    $_POST['accion'] = $accion;
}

// Mapeo de acciones permitidas
$accionesPermitidas = [
    'enviar_correo_general' => 'Enviar_Correo_General',
    'sincronizar_ionos'     => 'Correo_Ionos_Sincronizar',
    'sincronizar'           => 'Correo_Ionos_Sincronizar',
    'listar_ionos'          => 'Correo_Ionos_Listar',
    'listar_correos'        => 'Correo_Ionos_Listar',
];

// Ejecutar el despachador central
try {
    DespacharAccion($accionesPermitidas);
} catch (Throwable $e) {
    error_log('[Correo] Error no controlado en el controlador: ' . $e->getMessage()
        . ' en ' . $e->getFile() . ':' . $e->getLine());
    Correo_ResponderError('Error inesperado al procesar el correo.', 500);
}