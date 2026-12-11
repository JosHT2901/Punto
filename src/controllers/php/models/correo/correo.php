<?php

/**
 * Punto de entrada del envío de correo general.
 * Debe quedar en la MISMA carpeta donde estaba el archivo original, junto a la carpeta .
 * CORREO_DIR_BASE conserva esa ubicación para que las rutas relativas (config/smtp.php, raíz del proyecto)
 * sigan funcionando aunque los módulos estén en una subcarpeta.
 */
if (!defined('CORREO_DIR_BASE')) {
    define('CORREO_DIR_BASE', __DIR__);
}

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/utilidades.php';
require_once __DIR__ . '/rutas.php';
require_once __DIR__ . '/imagenes.php';
require_once __DIR__ . '/archivos.php';
require_once __DIR__ . '/destinatarios.php';
require_once __DIR__ . '/historial.php';
require_once __DIR__ . '/envio.php';