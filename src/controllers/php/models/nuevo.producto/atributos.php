<?php

/**
 * Sección 7 (Atributos): Guarda los valores de atributos dinámicos del producto en `producto_atributos`
 * según la categoría del producto y la definición en `categoria_atributos`.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Atributos(array $datos): array
{
    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    $idRaw = $datos['ID_Producto']
        ?? $datos['id_producto']
        ?? $datos['producto_id']
        ?? $datos['ID']
        ?? $datos['id']
        ?? 0;
    $idProducto = (is_numeric($idRaw) && (int)$idRaw > 0) ? (int)$idRaw : 0;

    if ($idProducto <= 0) {
        JsonResponse::error('No se encontró un ID de producto válido para guardar los atributos.', ['campo' => 'ID_Producto'], 422);
    }

    $prodRows = Consultar_PDO(
        'SELECT ID, ID_Categoria FROM productos WHERE ID = :id LIMIT 1',
        [':id' => $idProducto]
    );
    if (empty($prodRows)) {
        JsonResponse::error('El producto indicado no existe para guardar atributos.', ['campo' => 'ID_Producto'], 404);
    }

    $atributosRaw = $datos['atributos']
        ?? $datos['Atributos']
        ?? [];

    if (is_string($atributosRaw) && trim($atributosRaw) !== '') {
        $decodedAtr = json_decode($atributosRaw, true);
        $atributosRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedAtr))
            ? $decodedAtr
            : [];
    }

    $catRaw = (is_array($atributosRaw) ? ($atributosRaw['categoria_id'] ?? $atributosRaw['ID_Categoria'] ?? null) : null)
        ?? $datos['ID_Categoria']
        ?? $datos['id_categoria']
        ?? $prodRows[0]['ID_Categoria']
        ?? 0;
    $idCategoria = (is_numeric($catRaw) && (int)$catRaw > 0) ? (int)$catRaw : 0;

    if (is_array($atributosRaw) && isset($atributosRaw['items']) && is_array($atributosRaw['items'])) {
        $atributosRaw = $atributosRaw['items'];
    }

    if (!is_array($atributosRaw)) {
        $atributosRaw = [];
    }

    $atributosDef = Consultar_PDO(
        'SELECT ID, ID_Categoria, Nombre_Atributo, Tipo_Dato
         FROM categoria_atributos' . ($idCategoria > 0 ? ' WHERE ID_Categoria = :id_cat' : ''),
        $idCategoria > 0 ? [':id_cat' => $idCategoria] : []
    );

    $mapaPorId = [];
    $mapaPorNombre = [];
    foreach ($atributosDef as $def) {
        $atrId = (int)$def['ID'];
        $mapaPorId[$atrId] = $def;
        $keyNom = mb_strtolower(trim((string)$def['Nombre_Atributo']), 'UTF-8');
        if ($keyNom !== '' && !isset($mapaPorNombre[$keyNom])) {
            $mapaPorNombre[$keyNom] = $def;
        }
    }

    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    Consultar_PDO(
        'DELETE FROM producto_atributos WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $guardados = [];
    $procesadosIds = [];

    foreach ($atributosRaw as $claveKey => $item) {
        if (!is_array($item)) {
            $item = ['valor' => $item];
        }

        $atrIdRaw = $item['ID_Categoria_Atributo']
            ?? $item['id_categoria_atributo']
            ?? $item['atributo_id']
            ?? $item['id_atributo']
            ?? $item['id']
            ?? (is_numeric($claveKey) ? (int)$claveKey : null);

        $defAtributo = null;
        if ($atrIdRaw !== null && $atrIdRaw !== '' && is_numeric($atrIdRaw) && (int)$atrIdRaw > 0) {
            $defAtributo = $mapaPorId[(int)$atrIdRaw] ?? null;
        }

        if ($defAtributo === null) {
            $nombreAtrRaw = trim((string)(
                $item['Nombre_Atributo']
                ?? $item['nombre_atributo']
                ?? $item['etiqueta']
                ?? $item['nombre']
                ?? $item['atributo']
                ?? (is_string($claveKey) ? $claveKey : '')
            ));
            if ($nombreAtrRaw !== '') {
                $defAtributo = $mapaPorNombre[mb_strtolower($nombreAtrRaw, 'UTF-8')] ?? null;
            }
        }

        if ($defAtributo === null) {
            continue;
        }

        $idCatAtributo = (int)$defAtributo['ID'];
        if (isset($procesadosIds[$idCatAtributo])) {
            continue;
        }
        $procesadosIds[$idCatAtributo] = true;

        $tipoDato = strtolower((string)(
            $item['tipo']
            ?? $defAtributo['Tipo_Dato']
            ?? 'texto'
        ));
        if (!in_array($tipoDato, ['texto', 'numero', 'peso', 'volumen', 'longitud', 'seleccion', 'color', 'booleano'], true)) {
            $tipoDato = strtolower((string)($defAtributo['Tipo_Dato'] ?? 'texto'));
        }

        $habRaw = $item['Habilitado'] ?? $item['habilitado'] ?? 1;
        $habilitado = (is_bool($habRaw) || is_numeric($habRaw))
            ? ((int)$habRaw === 1 ? 1 : 0)
            : 1;

        $unidadRaw = trim((string)(
            $item['Unidad_Medida']
            ?? $item['unidad_medida']
            ?? $item['unidad']
            ?? ''
        ));
        $unidadMedida = $unidadRaw !== ''
            ? mb_substr($unidadRaw, 0, 30, 'UTF-8')
            : null;

        $valorNumRaw = $item['Valor_Numerico']
            ?? $item['valor_numerico']
            ?? null;
        $valorTxtRaw = $item['Valor_Texto']
            ?? $item['valor_texto']
            ?? $item['valor']
            ?? null;

        $valorNumerico = null;
        $valorTexto = null;

        if ($tipoDato === 'booleano') {
            $boolVal = null;
            if (is_bool($valorTxtRaw)) {
                $boolVal = $valorTxtRaw ? 1 : 0;
            } elseif (is_numeric($valorTxtRaw)) {
                $boolVal = ((int)$valorTxtRaw === 1) ? 1 : 0;
            } elseif (is_string($valorTxtRaw)) {
                $lower = mb_strtolower(trim($valorTxtRaw), 'UTF-8');
                if (in_array($lower, ['1', 'true', 'si', 'sí', 'activo', 'yes'], true)) {
                    $boolVal = 1;
                } elseif (in_array($lower, ['0', 'false', 'no', 'inactivo'], true)) {
                    $boolVal = 0;
                }
            }
            if ($boolVal !== null) {
                $valorNumerico = (float)$boolVal;
                $valorTexto = (string)$boolVal;
            }
            $unidadMedida = null;
        } elseif (in_array($tipoDato, ['numero', 'peso', 'volumen', 'longitud'], true)) {
            if ($valorNumRaw !== null && $valorNumRaw !== '' && is_numeric($valorNumRaw)) {
                $valorNumerico = round((float)$valorNumRaw, 4);
            } elseif ($valorTxtRaw !== null && $valorTxtRaw !== '' && is_numeric($valorTxtRaw)) {
                $valorNumerico = round((float)$valorTxtRaw, 4);
            }

            if ($valorTxtRaw !== null && trim((string)$valorTxtRaw) !== '') {
                $valorTexto = mb_substr(trim((string)$valorTxtRaw), 0, 255, 'UTF-8');
            } elseif ($valorNumerico !== null) {
                $valorTexto = (string)$valorNumerico;
            }

            if ($tipoDato === 'numero') {
                $unidadMedida = null;
            }
        } else {
            if ($valorTxtRaw !== null && trim((string)$valorTxtRaw) !== '') {
                $valorTexto = mb_substr(trim((string)$valorTxtRaw), 0, 255, 'UTF-8');
            }
            if ($valorNumRaw !== null && $valorNumRaw !== '' && is_numeric($valorNumRaw)) {
                $valorNumerico = round((float)$valorNumRaw, 4);
            }
            $unidadMedida = null;
        }

        if ($valorTexto === null && $valorNumerico === null) {
            continue;
        }

        $atrRegistroId = (int)Consultar_PDO(
            'INSERT INTO producto_atributos (
                ID_Producto,
                ID_Categoria_Atributo,
                Valor_Texto,
                Valor_Numerico,
                Unidad_Medida,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :id_cat_atributo,
                :valor_texto,
                :valor_numerico,
                :unidad_medida,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'     => $idProducto,
                ':id_cat_atributo' => $idCatAtributo,
                ':valor_texto'     => $valorTexto,
                ':valor_numerico'  => $valorNumerico,
                ':unidad_medida'   => $unidadMedida,
                ':habilitado'      => $habilitado,
                ':registrado_por'  => $usuarioId,
                ':modificado_por'  => $usuarioId
            ],
            true
        );

        $guardados[] = [
            'ID'                    => $atrRegistroId,
            'ID_Producto'           => $idProducto,
            'ID_Categoria_Atributo' => $idCatAtributo,
            'Nombre_Atributo'       => $defAtributo['Nombre_Atributo'],
            'Tipo_Dato'             => $tipoDato,
            'Valor_Texto'           => $valorTexto,
            'Valor_Numerico'        => $valorNumerico,
            'Unidad_Medida'         => $unidadMedida,
            'Habilitado'            => $habilitado
        ];
    }

    return [
        'producto_id' => $idProducto,
        'total'       => count($guardados),
        'atributos'   => $guardados
    ];
}