<?php
/**
 * Controlador de Borradores de Correo
 * Centraliza y enruta las peticiones AJAX de manera segura.
 */

declare(strict_types=1);

require_once __DIR__ . '/../main/controller.php';
require_once __DIR__ . '/../models/borradores.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'ok'      => false,
        'status'  => false,
        'mensaje' => 'Método no permitido.',
        'data'    => null
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$accionesPermitidas = [
    'guardar_borrador'  => 'Guardar_Borrador',
    'guardar'           => 'Guardar_Borrador',
    'obtener_borrador'  => 'Obtener_Borrador',
    'obtener'           => 'Obtener_Borrador',
    'listar_borradores' => 'Listar_Borradores',
    'listar'            => 'Listar_Borradores',
    'eliminar_borrador' => 'Eliminar_Borrador',
    'eliminar'          => 'Eliminar_Borrador',
];

DespacharAccion($accionesPermitidas);