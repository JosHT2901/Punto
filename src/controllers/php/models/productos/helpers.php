<?php

/**
 * Resuelve la imagen de portada del producto desde disco y la convierte a base64 (`data:image/...`).
 * Si no existe o no es legible en disco, retorna null.
 */
function Resolver_Imagen_Portada_Base64(array $fila): ?string
{
    $candidatoRaw = trim((string) (
        $fila['Imagen_Portada']
        ?? $fila['Imagen_Ruta']
        ?? $fila['Imagen_Archivo']
        ?? $fila['Imagen_Nombre']
        ?? ''
    ));

    if ($candidatoRaw === '' || strtoupper($candidatoRaw) === 'NO IMAGEN' || strtoupper($candidatoRaw) === 'SIN IMAGEN') {
        return null;
    }

    if (str_starts_with($candidatoRaw, 'data:image/')) {
        return $candidatoRaw;
    }

    $raizProyecto = dirname(__DIR__, 3);
    $baseUploads = realpath($raizProyecto . '/uploads');
    if ($baseUploads === false) {
        return null;
    }

    $limpio = ltrim(str_replace(['\\', '/'], DIRECTORY_SEPARATOR, $candidatoRaw), DIRECTORY_SEPARATOR);

    $posiblesRutas = [
        $baseUploads . DIRECTORY_SEPARATOR . 'productos' . DIRECTORY_SEPARATOR . basename($limpio),
        $baseUploads . DIRECTORY_SEPARATOR . $limpio,
    ];

    if (str_starts_with(str_replace('\\', '/', $limpio), 'uploads/')) {
        $posiblesRutas[] = $raizProyecto . DIRECTORY_SEPARATOR . $limpio;
    }

    $rutaReal = false;
    foreach ($posiblesRutas as $posible) {
        $real = realpath($posible);
        if (
            $real !== false
            && str_starts_with($real, $baseUploads . DIRECTORY_SEPARATOR)
            && is_file($real)
            && is_readable($real)
        ) {
            $rutaReal = $real;
            break;
        }
    }

    if ($rutaReal === false) {
        return null;
    }

    $binario = file_get_contents($rutaReal);
    if ($binario === false || $binario === '') {
        return null;
    }

    $mime = '';
    if (class_exists('finfo')) {
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = strtolower((string) $finfo->file($rutaReal));
    }

    if (!str_starts_with($mime, 'image/')) {
        $ext = strtolower(pathinfo($rutaReal, PATHINFO_EXTENSION));
        $mapaExt = [
            'jpg'  => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png'  => 'image/png',
            'webp' => 'image/webp',
            'gif'  => 'image/gif',
        ];
        $mime = $mapaExt[$ext] ?? 'image/png';
    }

    return 'data:' . $mime . ';base64,' . base64_encode($binario);
}

/**
 * Extrae un valor escalar limpio desde filtros planos o anidados.
 */
function Extraer_Valor_Filtro_Escalar(array $params, array $claves): string
{
    foreach ($claves as $clave) {
        if (!array_key_exists($clave, $params)) {
            continue;
        }
        $val = $params[$clave];
        if (is_array($val)) {
            $val = $val[0] ?? '';
        }
        if ($val !== null && trim((string) $val) !== '') {
            return trim((string) $val);
        }
    }
    return '';
}

function Preparar_Contexto_Consulta_Productos(PDO $pdo, array $params): array
{
    if (isset($params['filtros']) && is_array($params['filtros'])) {
        $params = array_merge($params, $params['filtros']);
    }

    $paginaRaw    = $params['pagina'] ?? 1;
    $registrosRaw = $params['registros_por_p'] ?? ($params['registros'] ?? 25);

    $pagina = max(1, (int) $paginaRaw);
    $registrosPorPagina = (int) $registrosRaw;
    if (!in_array($registrosPorPagina, [10, 25, 50, 100], true)) {
        $registrosPorPagina = ($registrosPorPagina > 0 && $registrosPorPagina <= 200) ? $registrosPorPagina : 25;
    }

    $ignorarSucursal = !empty($params['ignorar_sucursal']);
    $sucursalId = $ignorarSucursal ? 0 : (int) ($params['sucursal_id'] ?? ($params['id_sucursal'] ?? 0));
    $bindParams = [];

    // 1. Filtro Existencias (`disponible` | `agotado`)
    $filtroExistencias = strtolower(Extraer_Valor_Filtro_Escalar($params, ['existencias', 'f-existencias']));
    $necesitaJoinExistencias = in_array($filtroExistencias, ['disponible', 'agotado'], true);

    // 2. Filtro Rango de precios (`0-100` | `100-300` | `300+`)
    $filtroRangoPrecio = Extraer_Valor_Filtro_Escalar($params, ['rango_precio', 'f-rango-precio']);
    $necesitaJoinPrecios = in_array($filtroRangoPrecio, ['0-100', '100-300', '300+'], true);

    $joins = [
        "LEFT JOIN categorias c ON c.ID = p.ID_Categoria",
        "LEFT JOIN marcas m ON m.ID = p.ID_Marca",
        "LEFT JOIN producto_imagenes pi ON pi.ID = (
            SELECT pi2.ID
            FROM producto_imagenes pi2
            WHERE pi2.ID_Producto = p.ID
              AND pi2.Habilitado = 1
            ORDER BY pi2.Es_Portada DESC, pi2.ID ASC
            LIMIT 1
        )"
    ];

    if ($sucursalId > 0) {
        $joins[] = "INNER JOIN producto_sucursales ps_filtro
                    ON ps_filtro.ID_Producto = p.ID
                   AND ps_filtro.ID_Sucursal = :filtro_sucursal_id
                   AND ps_filtro.Habilitado = 1";
        $bindParams[':filtro_sucursal_id'] = $sucursalId;
    }

    if ($necesitaJoinExistencias) {
        $condSucursalExist = $sucursalId > 0 ? " AND pex_f.ID_Sucursal = :exist_sucursal_id" : "";
        if ($sucursalId > 0) {
            $bindParams[':exist_sucursal_id'] = $sucursalId;
        }
        $joins[] = "LEFT JOIN (
            SELECT
                pex_f.ID_Producto,
                SUM(COALESCE(pex_f.Existencia_Actual, pex_f.Existencia_Base, 0)) AS existencia_total
            FROM producto_existencias pex_f
            WHERE pex_f.Habilitado = 1{$condSucursalExist}
            GROUP BY pex_f.ID_Producto
        ) pex_filtro ON pex_filtro.ID_Producto = p.ID";
    }

    if ($necesitaJoinPrecios) {
        $joins[] = "LEFT JOIN (
            SELECT
                ppc_f.producto_id,
                MIN(COALESCE(ppp_f.precio_final, ppp_f.precio, 0)) AS precio_minimo
            FROM producto_precios_config ppc_f
            INNER JOIN producto_precios_presentaciones ppp_f
                ON ppp_f.precios_config_id = ppc_f.id
               AND ppp_f.habilitado = 1
            GROUP BY ppc_f.producto_id
        ) ppp_filtro ON ppp_filtro.producto_id = p.ID";
    }

    $where = ['1 = 1'];

    // 3. Filtro Estado (`activo` / `inactivo` o 1 / 0)
    $estadoRaw = Extraer_Valor_Filtro_Escalar($params, ['habilitado', 'estado', 'f-estado']);
    if ($estadoRaw !== '') {
        $estadoNorm = strtolower($estadoRaw);
        if ($estadoNorm === 'activo' || $estadoNorm === '1') {
            $where[] = 'p.Habilitado = :habilitado';
            $bindParams[':habilitado'] = 1;
        } elseif ($estadoNorm === 'inactivo' || $estadoNorm === '0') {
            $where[] = 'p.Habilitado = :habilitado';
            $bindParams[':habilitado'] = 0;
        }
    }

    // Aplicar condición de Existencias
    if ($filtroExistencias === 'disponible') {
        $where[] = 'COALESCE(pex_filtro.existencia_total, 0) > 0';
    } elseif ($filtroExistencias === 'agotado') {
        $where[] = 'COALESCE(pex_filtro.existencia_total, 0) <= 0';
    }

    // Aplicar condición de Rango de precios
    if ($filtroRangoPrecio === '0-100') {
        $where[] = 'COALESCE(ppp_filtro.precio_minimo, 0) >= :precio_min_0_100 AND COALESCE(ppp_filtro.precio_minimo, 0) <= :precio_max_0_100';
        $bindParams[':precio_min_0_100'] = 0.0;
        $bindParams[':precio_max_0_100'] = 100.0;
    } elseif ($filtroRangoPrecio === '100-300') {
        $where[] = 'COALESCE(ppp_filtro.precio_minimo, 0) > :precio_min_100_300 AND COALESCE(ppp_filtro.precio_minimo, 0) <= :precio_max_100_300';
        $bindParams[':precio_min_100_300'] = 100.0;
        $bindParams[':precio_max_100_300'] = 300.0;
    } elseif ($filtroRangoPrecio === '300+') {
        $where[] = 'COALESCE(ppp_filtro.precio_minimo, 0) >= :precio_min_300_mas';
        $bindParams[':precio_min_300_mas'] = 300.0;
    }

    // 4. Búsqueda textual
    $buscar = trim((string) ($params['buscar'] ?? ''));
    if ($buscar !== '') {
        $where[] = '(p.Nombre LIKE :buscar_nombre OR p.Codigo LIKE :buscar_codigo OR p.SKU LIKE :buscar_sku)';
        $terminoLike = '%' . $buscar . '%';
        $bindParams[':buscar_nombre'] = $terminoLike;
        $bindParams[':buscar_codigo'] = $terminoLike;
        $bindParams[':buscar_sku']    = $terminoLike;
    }

    // 5. Filtros múltiples Categoría y Marca
    $mapaFiltrosMulti = [
        'categoria' => ['claves' => ['categoria', 'f-categoria'], 'col' => 'p.ID_Categoria'],
        'marca'     => ['claves' => ['marca', 'f-marca'],         'col' => 'p.ID_Marca'],
    ];

    foreach ($mapaFiltrosMulti as $clave => $meta) {
        $valorMulti = null;
        foreach ($meta['claves'] as $c) {
            if (array_key_exists($c, $params) && $params[$c] !== null && $params[$c] !== '') {
                $valorMulti = $params[$c];
                break;
            }
        }

        if ($valorMulti !== null && $valorMulti !== []) {
            $lista = is_array($valorMulti) ? $valorMulti : explode(',', (string) $valorMulti);
            $limpia = array_values(array_unique(array_filter(array_map('intval', $lista), fn($v) => $v > 0)));
            if (!empty($limpia)) {
                $phs = [];
                foreach ($limpia as $idx => $valId) {
                    $ph = ":{$clave}_{$idx}";
                    $phs[] = $ph;
                    $bindParams[$ph] = $valId;
                }
                $where[] = "{$meta['col']} IN (" . implode(', ', $phs) . ')';
            }
        }
    }

    return [
        'pagina'             => $pagina,
        'registrosPorPagina' => $registrosPorPagina,
        'sucursalId'         => $sucursalId,
        'joinsBase'          => implode("\n", $joins),
        'where'              => $where,
        'bindParams'         => $bindParams,
    ];
}

function Resolver_Orden_Productos(array $params, array $extras = []): string
{
    $permitidas = [
        'ID'         => 'p.ID',
        'Codigo'     => 'p.Codigo',
        'SKU'        => 'p.SKU',
        'Nombre'     => 'p.Nombre',
        'Habilitado' => 'p.Habilitado'
    ] + $extras;

    $colParam = (string) ($params['columna'] ?? 'ID');
    $colSql   = $permitidas[$colParam] ?? 'p.ID';
    $dirParam = strtoupper(trim((string) ($params['direccion'] ?? 'DESC')));
    $dirSql   = in_array($dirParam, ['ASC', 'DESC'], true) ? $dirParam : 'DESC';

    return "{$colSql} {$dirSql}";
}

function Ejecutar_Ids_Y_Paginacion(PDO $pdo, string $joinsSql, array $where, array $bindParams, string $ordenSql, int $pagina, int $registrosPorPagina): array
{
    if (!function_exists('Obtener_Paginacion')) {
        $rutaPaginador = __DIR__ . '/Paginador.php';
        if (is_file($rutaPaginador)) {
            require_once $rutaPaginador;
        }
    }

    $whereSql = implode(' AND ', $where);

    $ordenLimpio = preg_replace('/^(COALESCE\()?([a-zA-Z0-9_]+)\.[a-zA-Z0-9_]+.*$/', '$2', trim($ordenSql));
    $aliasBase = explode('.', $ordenLimpio)[0] ?? 'p';
    $ordenIds = in_array($aliasBase, ['p', 'c', 'm'], true) ? $ordenSql : 'p.ID DESC';

    $sqlIds = "SELECT DISTINCT p.ID
               FROM productos p
               {$joinsSql}
               WHERE {$whereSql}
               ORDER BY {$ordenIds}";

    $stmtIds = $pdo->prepare($sqlIds);
    foreach ($bindParams as $ph => $val) {
        if (str_contains($sqlIds, $ph)) {
            $stmtIds->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmtIds->execute();
    $todosLosIds = array_map('intval', $stmtIds->fetchAll(PDO::FETCH_COLUMN));
    $totalRegistros = count($todosLosIds);

    $pagHelper = function_exists('Obtener_Paginacion')
        ? Obtener_Paginacion($totalRegistros, $pagina, $registrosPorPagina)
        : [
            'total_registros'     => $totalRegistros,
            'total_paginas'       => max(1, (int) ceil($totalRegistros / max(1, $registrosPorPagina))),
            'pagina_actual'       => max(1, $pagina),
            'registros_por_p'     => max(1, $registrosPorPagina),
            'registros_en_pagina' => 0,
            'offset'              => (max(1, $pagina) - 1) * max(1, $registrosPorPagina),
            'limite'              => max(1, $registrosPorPagina),
            'desde'               => $totalRegistros > 0 ? ((max(1, $pagina) - 1) * max(1, $registrosPorPagina)) + 1 : 0,
            'hasta'               => min(max(1, $pagina) * max(1, $registrosPorPagina), $totalRegistros)
        ];

    return [
        'todos_los_ids'      => $todosLosIds,
        'registrosPorPagina' => (int) $pagHelper['limite'],
        'limite'             => (int) $pagHelper['limite'],
        'offset'             => (int) $pagHelper['offset'],
        'paginacion'         => $pagHelper
    ];
}

function Ejecutar_Filas_Productos(PDO $pdo, string $joinsSql, string $selectVista, array $where, array $bindParams, string $ordenSql, int $limit, int $offset): array
{
    $whereSql = implode(' AND ', $where);
    $selectExtra = trim($selectVista) !== '' ? ",\n                {$selectVista}" : '';

    $sql = "SELECT
                p.ID,
                p.Codigo,
                p.SKU,
                p.Nombre,
                p.ID_Categoria,
                p.ID_Marca,
                p.Habilitado,
                c.Nombre AS Categoria_Nombre,
                m.Nombre AS Marca_Nombre,
                COALESCE(pi.Ruta_Archivo, '') AS Imagen_Portada
                {$selectExtra}
            FROM productos p
            {$joinsSql}
            WHERE {$whereSql}
            ORDER BY {$ordenSql}
            LIMIT :limit OFFSET :offset";

    $stmt = $pdo->prepare($sql);
    foreach ($bindParams as $ph => $val) {
        if (str_contains($sql, $ph)) {
            $stmt->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmt->bindValue(':limit', max(1, $limit), PDO::PARAM_INT);
    $stmt->bindValue(':offset', max(0, $offset), PDO::PARAM_INT);
    $stmt->execute();

    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function Obtener_Atributos_Por_Productos(PDO $pdo, array $idsProductos): array
{
    if (empty($idsProductos)) return [];

    $idsUnicos = array_values(array_unique(array_filter(array_map('intval', $idsProductos), fn($v) => $v > 0)));
    if (empty($idsUnicos)) return [];

    $placeholders = [];
    $paramsAttr = [];
    foreach ($idsUnicos as $idx => $prodId) {
        $ph = ":pid_{$idx}";
        $placeholders[] = $ph;
        $paramsAttr[$ph] = $prodId;
    }

    $sql = "SELECT
                pa.ID_Producto,
                ca.Nombre_Atributo,
                pa.Valor_Texto,
                pa.Valor_Numerico,
                pa.Unidad_Medida
            FROM producto_atributos pa
            INNER JOIN categoria_atributos ca ON ca.ID = pa.ID_Categoria_Atributo
            WHERE pa.Habilitado = 1
              AND pa.ID_Producto IN (" . implode(', ', $placeholders) . ")
            ORDER BY ca.ID ASC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($paramsAttr);

    $resultado = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $pid = (int) $row['ID_Producto'];
        $nombreAttr = trim((string) ($row['Nombre_Atributo'] ?? ''));
        if ($nombreAttr === '') continue;

        $unidad = trim((string) ($row['Unidad_Medida'] ?? ''));

        if ($row['Valor_Texto'] !== null && trim((string) $row['Valor_Texto']) !== '') {
            $valFmt = trim((string) $row['Valor_Texto']) . ($unidad !== '' ? " {$unidad}" : '');
        } elseif ($row['Valor_Numerico'] !== null) {
            $valFmt = Formatear_Numero_Limpio($row['Valor_Numerico'], 4) . ($unidad !== '' ? " {$unidad}" : '');
        } else {
            $valFmt = '—';
        }

        $resultado[$pid][] = "{$nombreAttr}: {$valFmt}";
    }

    return $resultado;
}

function Mapear_Producto_Base(array $fila): array
{
    $imagenBase64 = Resolver_Imagen_Portada_Base64($fila);
    $tieneImagen = $imagenBase64 !== null;

    return [
        'ID'               => (int) $fila['ID'],
        'Codigo'           => $fila['Codigo'] ?? '',
        'SKU'              => $fila['SKU'] ?? '',
        'Nombre'           => $fila['Nombre'] ?? '',
        'ID_Categoria'     => isset($fila['ID_Categoria']) ? (int) $fila['ID_Categoria'] : null,
        'ID_Marca'         => isset($fila['ID_Marca']) ? (int) $fila['ID_Marca'] : null,
        'Categoria_Nombre' => $fila['Categoria_Nombre'] ?? '',
        'Marca_Nombre'     => $fila['Marca_Nombre'] ?? '',
        'Imagen_Portada'   => $imagenBase64,
        'Tiene_Imagen'     => $tieneImagen,
        'Estado_Imagen'    => $tieneImagen ? 'disponible' : 'sin_imagen',
        'Imagen_Texto'     => $tieneImagen ? 'Imagen disponible' : 'No imagen',
        'Habilitado'       => (int) ($fila['Habilitado'] ?? 1)
    ];
}

function Formatear_Numero_Limpio($valor, int $decimales = 2): string
{
    return rtrim(rtrim(number_format((float) $valor, $decimales, '.', ''), '0'), '.');
}