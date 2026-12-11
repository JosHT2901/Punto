<?php

function Correo_ParsearDestinatariosBase($raw, string $nombrePorDefecto = 'Usuario'): array
{
    $items = [];

    if (is_array($raw)) {
        $items = array_is_list($raw) ? $raw : [$raw];
    } elseif (is_string($raw)) {
        $trim = trim($raw);
        if ($trim !== '' && $trim !== '[]' && $trim !== 'null') {
            if ($trim[0] === '[' || $trim[0] === '{') {
                $decoded = json_decode($trim, true);
                if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                    $items = array_is_list($decoded) ? $decoded : [$decoded];
                }
            } else {
                $items = array_values(array_filter(
                    preg_split('/[\s,;]+/', $trim) ?: [],
                    static fn($v) => trim((string) $v) !== ''
                ));
            }
        }
    }

    $validos = [];
    $vistos = [];

    foreach ($items as $item) {
        $email = '';
        $nombre = $nombrePorDefecto;

        if (is_string($item)) {
            $str = trim($item);
            if (preg_match('/^(.*?)<([^>]+)>$/', $str, $m)) {
                $nombreExtraido = trim($m[1], " \t\n\r\0\x0B\"'");
                $email = trim($m[2]);
                if ($nombreExtraido !== '') {
                    $nombre = $nombreExtraido;
                }
            } else {
                $email = $str;
            }
        } elseif (is_array($item)) {
            if ((array_key_exists('valido', $item) && $item['valido'] === false) || !empty($item['excluido'])) {
                continue;
            }
            $email = trim((string) ($item['email'] ?? $item['correo'] ?? $item['mail'] ?? $item['valor'] ?? ''));
            $nombreItem = trim((string) ($item['nombre'] ?? $item['name'] ?? ''));
            if ($nombreItem !== '') {
                $nombre = $nombreItem;
            }
        } else {
            continue;
        }

        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            continue;
        }

        $clave = strtolower($email);
        if (isset($vistos[$clave])) {
            continue;
        }
        $vistos[$clave] = true;

        $validos[] = [
            'email'  => $email,
            'nombre' => $nombre,
        ];
    }

    return $validos;
}