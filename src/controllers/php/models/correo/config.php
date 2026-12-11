<?php

const CORREO_MAX_ARCHIVO_BYTES = 25 * 1024 * 1024; // por archivo
const CORREO_MAX_TOTAL_BYTES   = 35 * 1024 * 1024; // adjuntos + imágenes

if (!function_exists('array_is_list')) {
    function array_is_list(array $a): bool
    {
        return $a === [] || array_keys($a) === range(0, count($a) - 1);
    }
}