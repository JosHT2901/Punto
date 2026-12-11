<?php

function Normalizar_Parametros_Filtros_Relacionados(array $params = []): array
{
    if (isset($params['filtros']) && is_array($params['filtros'])) {
        $params = array_merge($params, $params['filtros']);
    }

    if (!isset($params['habilitado']) && isset($params['estado'])) {
        $estado = strtolower(trim((string) $params['estado']));
        if ($estado === 'activo' || $estado === '1') {
            $params['habilitado'] = 1;
        } elseif ($estado === 'inactivo' || $estado === '0') {
            $params['habilitado'] = 0;
        }
    }

    if (isset($params['existencias']) && is_array($params['existencias'])) {
        $params['existencias'] = (string) ($params['existencias'][0] ?? '');
    }

    if (isset($params['rango_precio']) && is_array($params['rango_precio'])) {
        $params['rango_precio'] = (string) ($params['rango_precio'][0] ?? '');
    }

    foreach (['categoria', 'marca'] as $campoMulti) {
        if (isset($params[$campoMulti])) {
            if (is_string($params[$campoMulti])) {
                $partes = array_filter(array_map('trim', explode(',', $params[$campoMulti])), static fn($v) => $v !== '');
                $params[$campoMulti] = array_values($partes);
            } elseif (!is_array($params[$campoMulti])) {
                $val = trim((string) $params[$campoMulti]);
                $params[$campoMulti] = $val !== '' ? [$val] : [];
            }
        }
    }

    return $params;
}

function Obtener_Productos_Vista_Relacionados(PDO $pdo, array $params = []): array
{
    $params = Normalizar_Parametros_Filtros_Relacionados($params);
    $ctx = Preparar_Contexto_Consulta_Productos($pdo, $params);
    $joinsSql = implode("\n", [
        $ctx['joinsBase'],
        "LEFT JOIN producto_relacionados pr_ord ON pr_ord.producto_id = p.ID"
    ]);

    $ordenSql = Resolver_Orden_Productos($params, [
        'Total_Relacionados' => 'COUNT(pr_ord.id)',
        'Fecha_Relacion'     => 'MAX(pr_ord.fecha_actualizacion)'
    ]);

    $whereSql = implode(' AND ', $ctx['where']);
    $sqlIds = "SELECT DISTINCT p.ID
               FROM productos p
               {$joinsSql}
               WHERE {$whereSql}
               ORDER BY p.ID DESC";

    $stmtIds = $pdo->prepare($sqlIds);
    foreach ($ctx['bindParams'] as $ph => $val) {
        if (str_contains($sqlIds, $ph)) {
            $stmtIds->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmtIds->execute();

    $todosLosIds = array_map('intval', $stmtIds->fetchAll(PDO::FETCH_COLUMN) ?: []);
    $paginacion = function_exists('Obtener_Paginacion')
        ? Obtener_Paginacion(count($todosLosIds), (int) $ctx['pagina'], (int) $ctx['registrosPorPagina'])
        : [
            'total_registros'     => count($todosLosIds),
            'total_paginas'       => max(1, (int) ceil(count($todosLosIds) / max(1, (int) $ctx['registrosPorPagina']))),
            'pagina_actual'       => max(1, (int) $ctx['pagina']),
            'registros_por_p'     => max(1, (int) $ctx['registrosPorPagina']),
            'registros_en_pagina' => 0,
            'offset'              => (max(1, (int) $ctx['pagina']) - 1) * max(1, (int) $ctx['registrosPorPagina']),
            'limite'              => max(1, (int) $ctx['registrosPorPagina']),
            'desde'               => 0,
            'hasta'               => 0
        ];

    $sqlFilas = "SELECT
                    p.ID,
                    p.Codigo,
                    p.SKU,
                    p.Nombre,
                    p.Descripcion,
                    p.ID_Categoria,
                    p.ID_Marca,
                    p.Habilitado,
                    c.Nombre AS Categoria_Nombre,
                    m.Nombre AS Marca_Nombre,
                    COALESCE(pi.Ruta_Archivo, '') AS Imagen_Portada,
                    COUNT(DISTINCT pr_ord.id) AS Total_Relacionados_Raw,
                    MAX(pr_ord.fecha_creacion) AS Fecha_Relacion_Creacion,
                    MAX(pr_ord.fecha_actualizacion) AS Fecha_Relacion_Actualizacion
                FROM productos p
                {$joinsSql}
                WHERE {$whereSql}
                GROUP BY
                    p.ID,
                    p.Codigo,
                    p.SKU,
                    p.Nombre,
                    p.Descripcion,
                    p.ID_Categoria,
                    p.ID_Marca,
                    p.Habilitado,
                    c.Nombre,
                    m.Nombre,
                    pi.Ruta_Archivo
                ORDER BY {$ordenSql}
                LIMIT :limit OFFSET :offset";

    $stmtFilas = $pdo->prepare($sqlFilas);
    foreach ($ctx['bindParams'] as $ph => $val) {
        if (str_contains($sqlFilas, $ph)) {
            $stmtFilas->bindValue($ph, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
    $stmtFilas->bindValue(':limit', (int) $paginacion['limite'], PDO::PARAM_INT);
    $stmtFilas->bindValue(':offset', (int) $paginacion['offset'], PDO::PARAM_INT);
    $stmtFilas->execute();
    $filas = $stmtFilas->fetchAll(PDO::FETCH_ASSOC) ?: [];

    // Deduplica filas por ID de producto si el contexto base genera múltiples filas
    $filasUnicas = [];
    foreach ($filas as $fila) {
        $idProd = (int) ($fila['ID'] ?? 0);
        if ($idProd > 0 && !isset($filasUnicas[$idProd])) {
            $filasUnicas[$idProd] = $fila;
        }
    }
    $filasUnicas = array_values($filasUnicas);

    // Consulta todos los productos relacionados y su imagen principal por producto en la página
    $idsPagina = array_values(array_filter(array_map(
        static fn(array $r): int => (int) ($r['ID'] ?? 0),
        $filasUnicas
    )));

    $relacionadosPorProducto = [];
    if (!empty($idsPagina)) {
        $placeholders = implode(',', array_fill(0, count($idsPagina), '?'));
        $sqlRel = "
            SELECT
                pr.id AS Relacion_ID,
                pr.producto_id AS ID_Producto,
                pr.producto_relacionado_id AS ID_Relacionado,
                pr.fecha_creacion,
                pr.fecha_actualizacion,
                rel.Codigo AS Codigo_Relacionado,
                rel.Nombre AS Nombre_Relacionado,
                (
                    SELECT pi.Ruta_Archivo
                    FROM producto_imagenes pi
                    WHERE pi.ID_Producto = rel.ID
                      AND pi.Habilitado = 1
                    ORDER BY pi.Es_Portada DESC, pi.Orden ASC, pi.ID ASC
                    LIMIT 1
                ) AS Imagen_Relacionado
            FROM producto_relacionados pr
            INNER JOIN productos rel
                ON rel.ID = pr.producto_relacionado_id
            WHERE pr.producto_id IN ({$placeholders})
            ORDER BY rel.Nombre ASC, pr.id ASC
        ";
        $stmtRel = $pdo->prepare($sqlRel);
        $stmtRel->execute($idsPagina);
        foreach ($stmtRel->fetchAll(PDO::FETCH_ASSOC) ?: [] as $rowRel) {
            $idP = (int) $rowRel['ID_Producto'];
            $codigoRel = trim((string) ($rowRel['Codigo_Relacionado'] ?? ''));
            $nombreRel = trim((string) ($rowRel['Nombre_Relacionado'] ?? 'Producto relacionado'));
            $imagenRel = trim((string) ($rowRel['Imagen_Relacionado'] ?? ''));

            $relacionadosPorProducto[$idP][] = [
                'relacion_id'         => (int) $rowRel['Relacion_ID'],
                'id'                  => (int) $rowRel['ID_Relacionado'],
                'codigo'              => $codigoRel,
                'nombre'              => $nombreRel,
                'imagen'              => $imagenRel,
                'tipo'                => 'Relacionado',
                'fecha_creacion'      => (string) ($rowRel['fecha_creacion'] ?? ''),
                'fecha_actualizacion' => (string) ($rowRel['fecha_actualizacion'] ?? '')
            ];
        }
    }

    $datos = array_map(static function (array $fila) use ($relacionadosPorProducto): array {
        $idProd = (int) ($fila['ID'] ?? 0);
        $relacionados = $relacionadosPorProducto[$idProd] ?? [];
        $totalRel = count($relacionados);

        $nombresList = [];
        $resumenFmtList = [];
        foreach ($relacionados as $rel) {
            $nom = trim((string) ($rel['nombre'] ?? 'Producto relacionado'));
            $cod = trim((string) ($rel['codigo'] ?? ''));
            $nombresList[] = $nom;
            $resumenFmtList[] = $cod !== '' ? "{$nom} (Cód: {$cod})" : $nom;
        }

        $totalFmt = $totalRel > 0
            ? ($totalRel . ' ' . ($totalRel === 1 ? 'relacionado' : 'relacionados'))
            : 'Sin relacionados';

        $detalleFmt = $totalRel > 0
            ? implode(', ', $nombresList)
            : 'Sin productos relacionados asociados';

        return Mapear_Producto_Base($fila) + [
            'Total_Relacionados'           => $totalRel,
            'Total_Relacionados_Fmt'       => $totalFmt,
            'Productos_Relacionados'       => $relacionados,
            'Relacionados_Resumen_Fmt'     => !empty($resumenFmtList) ? implode(' | ', $resumenFmtList) : 'Sin relacionados',
            'Relacionados_Detalle_Fmt'     => $detalleFmt,
            'Fecha_Relacion_Creacion'      => (string) ($fila['Fecha_Relacion_Creacion'] ?? ''),
            'Fecha_Relacion_Actualizacion' => (string) ($fila['Fecha_Relacion_Actualizacion'] ?? '')
        ];
    }, $filasUnicas);

    $paginacion['registros_en_pagina'] = count($datos);
    if ((int) $paginacion['total_registros'] > 0) {
        $paginacion['desde'] = (int) $paginacion['offset'] + 1;
        $paginacion['hasta'] = min((int) $paginacion['offset'] + count($datos), (int) $paginacion['total_registros']);
    }

    return [
        'datos'         => $datos,
        'todos_los_ids' => $todosLosIds,
        'paginacion'    => $paginacion
    ];
}