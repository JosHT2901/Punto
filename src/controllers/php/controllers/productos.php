<?php
/**
 * Controlador de Usuarios
 * Centraliza y enruta las peticiones AJAX de manera segura.
 */

// Evitar salidas accidentales antes de tiempo
declare(strict_types=1);

// Cabecera opcional para asegurar respuesta en formato JSON (descomenta si aplica en tu proyecto)
// header('Content-Type: application/json; charset=UTF-8');
require_once __DIR__ . '/../main/controller.php';
require_once __DIR__ . '/../models/productos/helpers.php';
require_once __DIR__ . '/../models/productos/detalle.php';
require_once __DIR__ . '/../models/productos/empaques.php';
require_once __DIR__ . '/../models/productos/existencias.php';
require_once __DIR__ . '/../models/productos/precios.php';
require_once __DIR__ . '/../models/productos/ubicacion.php';
require_once __DIR__ . '/../models/productos/fiscal.php';
require_once __DIR__ . '/../models/productos/relacionados.php';
require_once __DIR__ . '/../models/productos.php';

// Validar estrictamente que la petición sea por POST (seguridad básica para AJAX)
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405); // Method Not Allowed
    echo json_encode([
        'status' => false,
        'mensaje' => 'Método no permitido.'
    ]);
    exit;
}

// Obtener la acción de forma segura eliminando espacios en blanco accidentales
$accion = trim($_POST['accion'] ?? '');

// Mapeo de acciones permitidas
$accionesPermitidas = [
    'obtener_codigos_productos'         => 'Obtener_Codigos_Productos',
    'obtener_detalle_borrador'=>'Obtener_Detalle_Borrador',
    'obtener_borradores_usuario'=>'Obtener_Borradores_Usuario',
    'eliminar_borrador'=>'Eliminar_Borrador',
    'eliminar_borradores_masivo'=>'Eliminar_Masivo_Borradores',
    'registrar_producto_completo'=>'Registrar_Producto_Completo',
    'buscar_productos_servicio'=>'Buscar_Productos_Servicio',
    'obtener_productos_paginados'=>'Obtener_Productos_Paginados',
];

// Ejecutar el despachador central
DespacharAccion($accionesPermitidas);