<?php

function Correo_BasesProyecto(): array
{
    $bases = [];
    if (defined('RUTA_RAIZ') && is_dir((string) RUTA_RAIZ)) {
        $bases[] = rtrim((string) RUTA_RAIZ, '/\\');
    }
    if (function_exists('Borradores_RaizProyecto')) {
        $raizDraft = (string) Borradores_RaizProyecto();
        if ($raizDraft !== '' && is_dir($raizDraft)) {
            $bases[] = rtrim($raizDraft, '/\\');
        }
    }
    // Se calcula desde la carpeta del archivo de entrada, no desde este módulo.
    $bases[] = dirname(CORREO_DIR_BASE, 5);

    return array_values(array_unique($bases));
}

function Correo_RaizProyectoBase(): string
{
    return Correo_BasesProyecto()[0];
}

/**
 * Carpetas posibles de un borrador. La estructura es:
 *   storage/borradores/{borradorId}/inline/...
 *   storage/borradores/{borradorId}/adjuntos/...
 * (también se acepta la variante antigua storage/borradores/{usuarioId}/{borradorId}/...)
 */
function Correo_DirectoriosBorrador(int $borradorId, int $usuarioId = 0): array
{
    if ($borradorId <= 0) {
        return [];
    }

    $dirs = [];
    foreach (Correo_BasesProyecto() as $base) {
        $dirs[] = "{$base}/storage/borradores/{$borradorId}";
        if ($usuarioId > 0) {
            $dirs[] = "{$base}/storage/borradores/{$usuarioId}/{$borradorId}";
        }
    }

    return array_values(array_unique($dirs));
}

/**
 * Solo se permiten archivos dentro de la carpeta del borrador actual
 * o de storage/enviados/{usuario}.
 */
function Correo_RutaPermitida(string $rutaReal, int $borradorId, int $usuarioId): bool
{
    if ($rutaReal === '') {
        return false;
    }

    $rutaNorm = str_replace('\\', '/', $rutaReal);
    $permitidas = Correo_DirectoriosBorrador($borradorId, $usuarioId);

    if ($usuarioId > 0) {
        foreach (Correo_BasesProyecto() as $base) {
            $permitidas[] = "{$base}/storage/enviados/{$usuarioId}";
        }
    }

    foreach ($permitidas as $dir) {
        $real = @realpath($dir);
        if ($real === false) {
            continue;
        }
        $dirNorm = rtrim(str_replace('\\', '/', $real), '/') . '/';
        if (strpos($rutaNorm, $dirNorm) === 0) {
            return true;
        }
    }

    return false;
}

/**
 * Resuelve la ruta física de un archivo del borrador.
 * Acepta: ruta relativa (storage/borradores/286/adjuntos/x.pdf), URL pública
 * (http://host/proyecto/storage/borradores/286/inline/x.png), una ruta relativa a la carpeta
 * del borrador (adjuntos/x.pdf) o solo el nombre del archivo (se busca en adjuntos/ e inline/).
 */
function Correo_ResolverRutaAdjuntoBase(string $ruta, int $borradorId = 0, int $usuarioId = 0): string
{
    $limpia = trim(str_replace('\\', '/', $ruta));
    if ($limpia === '' || strpos($limpia, '..') !== false || ($borradorId <= 0 && $usuarioId <= 0)) {
        return '';
    }

    $sinQuery = preg_replace('/[?#].*$/', '', $limpia) ?? $limpia;
    if (preg_match('#^https?://[^/]+(/.*)$#i', $sinQuery, $mUrl)) {
        $sinQuery = $mUrl[1];
    }
    $sinQuery = rawurldecode($sinQuery);
    if (strpos($sinQuery, '..') !== false) {
        return '';
    }

    $candidatas = [$sinQuery];
    $sinSlash = ltrim($sinQuery, '/');
    $nombre = basename($sinSlash);
    $dirsBorrador = Correo_DirectoriosBorrador($borradorId, $usuarioId);

    foreach (Correo_BasesProyecto() as $base) {
        $candidatas[] = $base . '/' . $sinSlash;

        // URL pública con prefijo del proyecto: /proyecto/storage/borradores/...
        $posStorage = strpos($sinSlash, 'storage/');
        if ($posStorage !== false) {
            $candidatas[] = $base . '/' . substr($sinSlash, $posStorage);
        }

        // Ruta relativa a storage/borradores (ej. 286/adjuntos/x.pdf)
        $candidatas[] = $base . '/storage/borradores/' . $sinSlash;
    }

    foreach ($dirsBorrador as $dirDraft) {
        // Ruta relativa a la carpeta del borrador (ej. adjuntos/x.pdf o inline/x.png)
        $candidatas[] = $dirDraft . '/' . $sinSlash;

        // Solo el nombre: se busca en las subcarpetas del borrador.
        if ($nombre !== '' && $nombre !== '.' && $nombre !== '/') {
            $candidatas[] = "{$dirDraft}/adjuntos/{$nombre}";
            $candidatas[] = "{$dirDraft}/inline/{$nombre}";
            $candidatas[] = "{$dirDraft}/{$nombre}";
        }
    }

    foreach ($candidatas as $cand) {
        if (!is_file($cand)) {
            continue;
        }
        $real = @realpath($cand);
        if ($real !== false && Correo_RutaPermitida($real, $borradorId, $usuarioId)) {
            return $real;
        }
    }

    // Último recurso: buscar por nombre en cualquier subcarpeta del borrador.
    if ($nombre !== '' && $nombre !== '.') {
        foreach ($dirsBorrador as $dirDraft) {
            if (!is_dir($dirDraft)) {
                continue;
            }
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($dirDraft, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if ($f->isFile() && $f->getFilename() === $nombre) {
                    $real = @realpath($f->getPathname());
                    if ($real !== false && Correo_RutaPermitida($real, $borradorId, $usuarioId)) {
                        return $real;
                    }
                }
            }
        }
    }

    return '';
}