<?php

/** Imágenes data:image/... del cuerpo (nuevas, aún no guardadas en el borrador) -> temporales con CID. */
function Correo_ExtraerDataUrlImagenes(string $html, array &$archivosTemporales): array
{
    if ($html === '' || stripos($html, 'data:image/') === false) {
        return ['html' => $html, 'embebidas' => [], 'hashes' => []];
    }

    $embebidas = [];
    $porHash = [];
    $indice = 0;

    $htmlActualizado = preg_replace_callback(
        '/<img\b([^>]*?)(?<![\w-])src=["\'](data:image\/([a-zA-Z0-9+.-]+);base64,([^"\']+))["\']([^>]*)>/i',
        static function (array $m) use (&$archivosTemporales, &$embebidas, &$porHash, &$indice): string {
            $antes = $m[1];
            $subtipo = strtolower(trim($m[3]));
            $base64Data = preg_replace('/\s+/', '', str_replace(' ', '+', trim($m[4]))) ?? '';
            $despues = $m[5];

            if (!in_array($subtipo, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'], true)) {
                return $m[0];
            }

            $binario = base64_decode($base64Data, true);
            if ($binario === false || strlen($binario) === 0) {
                return $m[0];
            }

            $hash = md5($binario);

            if (isset($porHash[$hash])) {
                $cid = $porHash[$hash];
            } else {
                $ext = $subtipo === 'jpeg' ? 'jpg' : $subtipo;
                $tmpBase = tempnam(sys_get_temp_dir(), 'gc_img_');
                if ($tmpBase === false) {
                    return $m[0];
                }

                $rutaTmp = $tmpBase . '.' . $ext;
                if (!@rename($tmpBase, $rutaTmp)) {
                    $rutaTmp = $tmpBase;
                }
                $archivosTemporales[] = $rutaTmp;

                if (@file_put_contents($rutaTmp, $binario) === false) {
                    return $m[0];
                }

                $cid = Correo_SanitizarCidBase('inline_' . $ext, $indice);
                $indice++;
                $porHash[$hash] = $cid;

                $embebidas[] = [
                    'ruta'   => $rutaTmp,
                    'cid'    => $cid,
                    'nombre' => 'imagen_' . $indice . '.' . $ext,
                    'tipo'   => 'image/' . ($subtipo === 'jpg' ? 'jpeg' : $subtipo),
                    'tamano' => strlen($binario),
                    'origen' => 'subido',
                    'hash'   => $hash,
                ];
            }

            [$antes, $despues] = Correo_AplicarEstiloImg($antes, $despues, 'max-width:100%;height:auto;display:block;');

            return '<img' . $antes . ' src="cid:' . $cid . '"' . $despues . '>';
        },
        $html
    ) ?? $html;

    return [
        'html'      => $htmlActualizado,
        'embebidas' => $embebidas,
        'hashes'    => array_keys($porHash),
    ];
}

/**
 * Imágenes del cuerpo que ya viven en la carpeta del borrador
 * (src = .../storage/borradores/{borradorId}/inline/img_xxx.png).
 * Se toman directamente de esa carpeta y se incrustan con CID.
 */
function Correo_IncrustarImagenesDeBorrador(string $html, int $usuarioId, int $borradorId, array &$embebidas): string
{
    if ($borradorId <= 0 || stripos($html, 'storage/borradores/') === false) {
        return $html;
    }

    $porRuta = [];
    $indice = 100; // evita colisión con los CID de data:image

    return preg_replace_callback(
        '/<img\b([^>]*?)(?<![\w-])src=["\']([^"\']*storage\/borradores\/[^"\']+)["\']([^>]*)>/i',
        static function (array $m) use ($usuarioId, $borradorId, &$embebidas, &$porRuta, &$indice): string {
            $ruta = Correo_ResolverRutaAdjuntoBase(
                html_entity_decode($m[2], ENT_QUOTES | ENT_HTML5, 'UTF-8'),
                $borradorId,
                $usuarioId
            );
            if ($ruta === '' || !Correo_EsImagenBase($ruta, basename($ruta))) {
                return $m[0];
            }

            if (!isset($porRuta[$ruta])) {
                $cid = Correo_SanitizarCidBase(basename($ruta), $indice++);
                $porRuta[$ruta] = $cid;

                $tipo = function_exists('mime_content_type') ? (string) (@mime_content_type($ruta) ?: '') : '';
                if (strpos($tipo, 'image/') !== 0) {
                    $ext = strtolower(pathinfo($ruta, PATHINFO_EXTENSION));
                    $tipo = 'image/' . ($ext === 'jpg' ? 'jpeg' : $ext);
                }

                $embebidas[] = [
                    'ruta'   => $ruta,
                    'cid'    => $cid,
                    'nombre' => basename($ruta),
                    'tipo'   => $tipo,
                    'tamano' => (int) (@filesize($ruta) ?: 0),
                    'origen' => 'borrador',
                    'hash'   => (string) (@md5_file($ruta) ?: ''),
                ];
            }

            [$antes, $despues] = Correo_AplicarEstiloImg($m[1], $m[3], 'max-width:100%;height:auto;display:block;');
            return '<img' . $antes . ' src="cid:' . $porRuta[$ruta] . '"' . $despues . '>';
        },
        $html
    ) ?? $html;
}

/** Separa imágenes referenciadas en el cuerpo (incrustadas) de los adjuntos normales. */
function Correo_PrepararImagenesYAdjuntos(string $html, array $archivos, bool $soloAdjuntos = false): array
{
    $adjuntosNormales = [];
    $embebidas = [];
    $htmlActualizado = $html;
    $contadorCid = 0;

    foreach ($archivos as $arch) {
        if (empty($arch['es_imagen']) || $soloAdjuntos) {
            if (empty($arch['es_inline'])) {
                $adjuntosNormales[] = $arch;
            }
            continue;
        }

        $cid = Correo_SanitizarCidBase($arch['nombre'], 200 + $contadorCid);
        $patron = '/<img\b([^>]*?)(?<![\w-])src=["\']([^"\']*' . preg_quote($arch['nombre'], '/') . '[^"\']*)["\']([^>]*)>/i';
        $reemplazos = 0;

        $nuevoHtml = preg_replace_callback(
            $patron,
            static function (array $m) use ($cid): string {
                [$antes, $despues] = Correo_AplicarEstiloImg($m[1], $m[3], 'max-width:100%;height:auto;display:block;');
                return '<img' . $antes . ' src="cid:' . $cid . '"' . $despues . '>';
            },
            $htmlActualizado,
            -1,
            $reemplazos
        );

        if ($nuevoHtml !== null && $reemplazos > 0) {
            $htmlActualizado = $nuevoHtml;
            $contadorCid++;
            $embebidas[] = [
                'ruta'   => $arch['ruta'],
                'cid'    => $cid,
                'nombre' => $arch['nombre'],
                'tipo'   => $arch['tipo'],
                'tamano' => $arch['tamano'] ?? (@filesize($arch['ruta']) ?: 0),
                'origen' => $arch['origen'] ?? 'subido',
            ];
        } elseif (empty($arch['es_inline'])) {
            // Imagen que no está en el cuerpo: se envía como adjunto normal.
            $adjuntosNormales[] = $arch;
        }
        // Imagen es_inline que ya no aparece en el cuerpo: se descarta (el usuario la quitó).
    }

    return [
        'html'      => $htmlActualizado,
        'embebidas' => $embebidas,
        'adjuntos'  => $adjuntosNormales,
    ];
}