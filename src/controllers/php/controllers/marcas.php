<?php
/**
 * Controlador de Usuarios
 * Centraliza y enruta las peticiones AJAX de manera segura.
 */

// Evitar salidas accidentales antes de tiempo
declare(strict_types=1);

// Cabecera opcional para asegurar respuesta en formato JSON (descomenta si aplica en tu proyecto)
// header('Content-Type: application/json; charset=UTF-8');

require_once __DIR__ . '/../models/marcas.php';
require_once __DIR__ . '/../main/controller.php';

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
    'obtener_marcas'         => 'Obtener_Marcas',
    'gestionar_marcas'=>'Gestionar_Marcas',
    'obtener_marcas_paginadas'=>'Obtener_Marcas_Paginadas',
    'obtener_informacion_marca'=>'Obtener_Informacion_Marca',
    'actualizar_marca'=>'Editar_Marca',
    'eliminar_marca'=>'Eliminar_Marca',
    'habilitar_marca'=>'Habilitar_Marca',
    'habilitar_masivo_marcas'=>'Habilitar_Masivo_Marcas',
    'deshabilitar_masivo_marcas'=>'Deshabilitar_Masivo_Marcas',
    'exportar_marcas'=>'Exportar_Marcas',
    'importar_marcas'=>'Importar_Marcas'
];

// Ejecutar el despachador central
DespacharAccion($accionesPermitidas);