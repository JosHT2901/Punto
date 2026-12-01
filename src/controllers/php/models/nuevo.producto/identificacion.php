<?php
function _Guardar_Seccion_Producto_Base(array $datos): array
{
    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    $identificacion = is_array($datos['identificacion'] ?? null) ? $datos['identificacion'] : [];
    $basicos = is_array($datos['basicos'] ?? null) ? $datos['basicos'] : [];

    $codigo = trim((string)(
        $datos['Codigo']
        ?? $datos['codigo']
        ?? $identificacion['codigo']
        ?? $identificacion['Codigo']
        ?? ''
    ));

    $skuRaw = trim((string)(
        $datos['SKU']
        ?? $datos['sku']
        ?? $identificacion['sku']
        ?? $identificacion['SKU']
        ?? ''
    ));
    $sku = $skuRaw !== '' ? $skuRaw : null;

    $nombre = trim((string)(
        $datos['Nombre']
        ?? $datos['nombre']
        ?? $basicos['nombre']
        ?? $basicos['Nombre']
        ?? ''
    ));

    $descripcionRaw = $datos['Descripcion']
        ?? $datos['descripcion']
        ?? $basicos['descripcion']
        ?? $basicos['Descripcion']
        ?? null;
    $descripcion = ($descripcionRaw !== null && trim((string)$descripcionRaw) !== '')
        ? trim((string)$descripcionRaw)
        : null;

    $catRaw = $datos['ID_Categoria']
        ?? $datos['id_categoria']
        ?? $datos['categoria_id']
        ?? $basicos['ID_Categoria']
        ?? $basicos['id_categoria']
        ?? $basicos['categoria_id']
        ?? 0;
    $idCategoria = (is_numeric($catRaw) && (int)$catRaw > 0) ? (int)$catRaw : 0;

    $marcaRaw = $datos['ID_Marca']
        ?? $datos['id_marca']
        ?? $datos['marca_id']
        ?? $basicos['ID_Marca']
        ?? $basicos['id_marca']
        ?? $basicos['marca_id']
        ?? null;
    $idMarca = ($marcaRaw !== null && $marcaRaw !== '' && is_numeric($marcaRaw) && (int)$marcaRaw > 0)
        ? (int)$marcaRaw
        : null;

    $habilitadoRaw = $datos['Habilitado'] ?? $datos['habilitado'] ?? $basicos['habilitado'] ?? 1;
    $habilitado = (is_bool($habilitadoRaw) || is_numeric($habilitadoRaw))
        ? ((int)$habilitadoRaw === 1 ? 1 : 0)
        : 1;

    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    if ($codigo === '') {
        JsonResponse::error('El código de barras del producto es obligatorio.', ['campo' => 'Codigo'], 422);
    }

    if ($nombre === '') {
        JsonResponse::error('El nombre comercial del producto es obligatorio.', ['campo' => 'Nombre'], 422);
    }

    if ($idCategoria <= 0) {
        JsonResponse::error('La categoría del producto es obligatoria.', ['campo' => 'ID_Categoria'], 422);
    }

    $catRows = Consultar_PDO(
        'SELECT ID FROM categorias WHERE ID = :id_categoria LIMIT 1',
        [':id_categoria' => $idCategoria]
    );
    if (empty($catRows)) {
        JsonResponse::error('La categoría seleccionada no existe.', ['campo' => 'ID_Categoria'], 422);
    }

    if ($idMarca !== null) {
        $marcaRows = Consultar_PDO(
            'SELECT ID FROM marcas WHERE ID = :id_marca LIMIT 1',
            [':id_marca' => $idMarca]
        );
        if (empty($marcaRows)) {
            JsonResponse::error('La marca seleccionada no existe.', ['campo' => 'ID_Marca'], 422);
        }
    }

    if (!empty(Consultar_PDO(
        'SELECT ID FROM productos WHERE Codigo = :codigo LIMIT 1',
        [':codigo' => $codigo]
    ))) {
        JsonResponse::error('Ya existe un producto registrado con ese código de barras.', [
            'campo' => 'Codigo',
            'codigo' => $codigo
        ], 409);
    }

    if ($sku !== null && !empty(Consultar_PDO(
        'SELECT ID FROM productos WHERE SKU = :sku LIMIT 1',
        [':sku' => $sku]
    ))) {
        JsonResponse::error('Ya existe un producto registrado con ese SKU.', [
            'campo' => 'SKU',
            'sku' => $sku
        ], 409);
    }

    $idProducto = Consultar_PDO(
        'INSERT INTO productos (
            Codigo,
            SKU,
            Nombre,
            Descripcion,
            ID_Categoria,
            ID_Marca,
            Habilitado,
            Registrado_Por,
            Modificado_Por
        ) VALUES (
            :codigo,
            :sku,
            :nombre,
            :descripcion,
            :id_categoria,
            :id_marca,
            :habilitado,
            :registrado_por,
            :modificado_por
        )',
        [
            ':codigo' => $codigo,
            ':sku' => $sku,
            ':nombre' => $nombre,
            ':descripcion' => $descripcion,
            ':id_categoria' => $idCategoria,
            ':id_marca' => $idMarca,
            ':habilitado' => $habilitado,
            ':registrado_por' => $usuarioId,
            ':modificado_por' => $usuarioId
        ],
        true
    );

    $registro = Consultar_PDO(
        'SELECT ID, Codigo, SKU, Nombre, Descripcion, ID_Categoria, ID_Marca, Habilitado, Fecha_Registro, Registrado_Por, Ultima_Actualizacion, Modificado_Por
         FROM productos
         WHERE ID = :id
         LIMIT 1',
        [':id' => $idProducto]
    );

    return [
        'producto_id' => (int)$idProducto,
        'accion' => 'creado',
        'producto' => $registro[0] ?? null
    ];
}