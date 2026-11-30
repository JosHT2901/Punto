<?php

declare(strict_types=1);

function Descargar_Imagen_Desde_Url(array $data = []): void
{
    try {
        $input = !empty($data) ? $data : $_POST;
        $url = trim((string) ($input['url'] ?? ''));

        if ($url === '' || !filter_var($url, FILTER_VALIDATE_URL)) {
            JsonResponse::error("URL de imagen no válida.", null, 400);
            return;
        }

        $partes = parse_url($url);
        $esquema = strtolower((string) ($partes['scheme'] ?? ''));
        $host = strtolower((string) ($partes['host'] ?? ''));

        if (!in_array($esquema, ['http', 'https'], true) || $host === '') {
            JsonResponse::error("Solo se permiten URLs http o https.", null, 400);
            return;
        }

        if (in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
            JsonResponse::error("Host no permitido.", null, 400);
            return;
        }

        $ips = gethostbynamel($host);
        if (is_array($ips)) {
            foreach ($ips as $ip) {
                $esPublica = filter_var(
                    $ip,
                    FILTER_VALIDATE_IP,
                    FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
                );
                if ($esPublica === false) {
                    JsonResponse::error("Dirección IP no permitida.", null, 400);
                    return;
                }
            }
        }

        $maxBytes = 10 * 1024 * 1024; // 10 MB

        $contexto = stream_context_create([
            'http' => [
                'method'          => 'GET',
                'timeout'         => 20,
                'follow_location' => 1,
                'max_redirects'   => 4,
                'header'          => "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36\r\nAccept: image/*,*/*;q=0.8\r\n",
                'ignore_errors'   => true,
            ],
            'ssl' => [
                'verify_peer'      => true,
                'verify_peer_name' => true,
            ],
        ]);

        $httpResponseHeader = [];
        $contenido = @file_get_contents($url, false, $contexto);
        $cabeceras = $http_response_header ?? [];

        $httpCode = 0;
        if (is_array($cabeceras)) {
            foreach ($cabeceras as $cabecera) {
                if (preg_match('#^HTTP/\S+\s+(\d{3})#i', (string) $cabecera, $coincidencia)) {
                    $httpCode = (int) $coincidencia[1];
                } elseif (preg_match('#^Content-Length:\s*(\d+)#i', (string) $cabecera, $tamMatch)) {
                    if ((int) $tamMatch[1] > $maxBytes) {
                        JsonResponse::error("La imagen excede el tamaño máximo permitido (10 MB).", null, 413);
                        return;
                    }
                }
            }
        }

        if ($contenido === false || $contenido === '' || $httpCode < 200 || $httpCode >= 300) {
            error_log("Error al descargar imagen ({$url}): HTTP {$httpCode}");
            JsonResponse::error("No se pudo descargar la imagen desde el enlace.", null, 502);
            return;
        }

        if (strlen($contenido) > $maxBytes) {
            JsonResponse::error("La imagen excede el tamaño máximo permitido (10 MB).", null, 413);
            return;
        }

        $mime = '';
        if (class_exists('finfo')) {
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = strtolower((string) ($finfo->buffer($contenido) ?: ''));
        } elseif (function_exists('getimagesizefromstring')) {
            $infoImg = @getimagesizefromstring($contenido);
            $mime = strtolower((string) ($infoImg['mime'] ?? ''));
        }

        $extPorMime = [
            'image/jpeg' => 'jpg',
            'image/pjpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
            'image/gif'  => 'gif',
        ];

        if (!isset($extPorMime[$mime])) {
            JsonResponse::error("El enlace no devolvió una imagen válida.", null, 422);
            return;
        }

        $ext = $extPorMime[$mime];
        $nombreRuta = basename((string) ($partes['path'] ?? ''));
        $nombreLimpio = preg_replace('/[^a-zA-Z0-9._-]/', '_', $nombreRuta) ?: '';
        if ($nombreLimpio === '' || !preg_match('/\.(jpe?g|png|webp|gif)$/i', $nombreLimpio)) {
            $nombreLimpio = 'imagen_' . bin2hex(random_bytes(4)) . '.' . $ext;
        }

        JsonResponse::success("Imagen descargada.", [
            'nombre' => $nombreLimpio,
            'mime'   => $mime,
            'base64' => base64_encode($contenido),
        ], 200);
    } catch (Throwable $e) {
        error_log("Error en Descargar_Imagen_Desde_Url: " . $e->getMessage());
        JsonResponse::error("Error interno al descargar la imagen.", $e->getMessage(), 500);
    }
}