<?php

/**
 * Sección 10 (Existencias): Guarda las existencias iniciales por sucursal en `producto_existencias`
 * a partir de `existencias_sucursales`, resolviendo factor de conversión y nivel de empaque.
 *
 * @param array $datos
 * @return array
 */
function _Guardar_Seccion_Producto_Existencias(array $datos): array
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
        JsonResponse::error('No se encontró un ID de producto válido para guardar existencias.', ['campo' => 'ID_Producto'], 422);
    }

    $existenciasRaw = $datos['existencias_sucursales']
        ?? $datos['Existencias_Sucursales']
        ?? $datos['existencias']
        ?? [];

    if (is_string($existenciasRaw) && trim($existenciasRaw) !== '') {
        $decodedEx = json_decode($existenciasRaw, true);
        $existenciasRaw = (json_last_error() === JSON_ERROR_NONE && is_array($decodedEx))
            ? $decodedEx
            : [];
    }

    if (is_array($existenciasRaw) && isset($existenciasRaw['items']) && is_array($existenciasRaw['items'])) {
        $existenciasRaw = $existenciasRaw['items'];
    }

    if (!is_array($existenciasRaw)) {
        $existenciasRaw = [];
    }

    // Mapear niveles de empaque del producto para vincular ID_Producto_Empaque_Nivel
    $mapaNivelPorNombre = [];
    $mapaNivelPorNumero = [];
    $nivelesBd = Consultar_PDO(
        'SELECT n.ID, n.nivel, n.nombre
         FROM producto_empaque_niveles n
         INNER JOIN producto_empaque_config c ON c.id = n.empaque_config_id
         WHERE c.producto_id = :producto_id',
        [':producto_id' => $idProducto]
    );
    foreach ($nivelesBd as $nb) {
        $numNiv = (int)($nb['nivel'] ?? 0);
        $nomUpper = mb_strtoupper(trim((string)($nb['nombre'] ?? '')), 'UTF-8');
        if ($numNiv > 0) {
            $mapaNivelPorNumero[$numNiv] = (int)$nb['ID'];
            if ($nomUpper !== '') {
                $mapaNivelPorNombre[$nomUpper] = (int)$nb['ID'];
            }
        }
    }

    // Consultar existencias actuales previas para conservar movimientos posteriores si ya existía el registro
    $existenciasPrevias = [];
    $filasPrevias = Consultar_PDO(
        'SELECT ID, ID_Sucursal, Existencia_Base, Existencia_Actual
         FROM producto_existencias
         WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );
    foreach ($filasPrevias as $fp) {
        $existenciasPrevias[(int)$fp['ID_Sucursal']] = $fp;
    }

    $candidatosPorSucursal = [];
    foreach ($existenciasRaw as $claveKey => $item) {
        if (!is_array($item)) {
            continue;
        }

        $sucRaw = $item['sucursal_id']
            ?? $item['ID_Sucursal']
            ?? $item['id_sucursal']
            ?? $item['id']
            ?? $item['ID']
            ?? (is_numeric($claveKey) ? (int)$claveKey : 0);

        if (!is_numeric($sucRaw) || (int)$sucRaw <= 0) {
            continue;
        }
        $idSucursal = (int)$sucRaw;

        $cantidadRaw = $item['cantidad']
            ?? $item['Existencia_Inicial']
            ?? $item['existencia_inicial']
            ?? 0;
        $existenciaInicial = is_numeric($cantidadRaw) ? round((float)$cantidadRaw, 4) : 0.0;

        $presentacionRaw = trim((string)(
            $item['presentacion']
            ?? $item['Presentacion_Existencia']
            ?? $item['presentacion_existencia']
            ?? $item['unidad_base']
            ?? 'PIEZA'
        ));
        $presentacionExistencia = mb_substr($presentacionRaw !== '' ? $presentacionRaw : 'PIEZA', 0, 100, 'UTF-8');

        $factorRaw = $item['factor']
            ?? $item['Factor_Conversion']
            ?? $item['factor_conversion']
            ?? 1;
        $factorConversion = (is_numeric($factorRaw) && (float)$factorRaw > 0)
            ? round((float)$factorRaw, 4)
            : 1.0;

        $totalPiezasRaw = $item['total_piezas']
            ?? $item['Existencia_Base']
            ?? $item['existencia_base']
            ?? null;
        $existenciaBase = ($totalPiezasRaw !== null && is_numeric($totalPiezasRaw))
            ? round((float)$totalPiezasRaw, 4)
            : round($existenciaInicial * $factorConversion, 4);

        if (isset($existenciasPrevias[$idSucursal])) {
            $prevBase = (float)$existenciasPrevias[$idSucursal]['Existencia_Base'];
            $prevActual = (float)$existenciasPrevias[$idSucursal]['Existencia_Actual'];
            $deltaMovimientos = $prevActual - $prevBase;
            $existenciaActual = round(max(0.0, $existenciaBase + $deltaMovimientos), 4);
        } else {
            $existenciaActual = $existenciaBase;
        }

        $nivelIdRaw = $item['ID_Producto_Empaque_Nivel']
            ?? $item['id_producto_empaque_nivel']
            ?? $item['empaque_nivel_id']
            ?? null;
        $idNivelEmpaque = ($nivelIdRaw !== null && $nivelIdRaw !== '' && is_numeric($nivelIdRaw) && (int)$nivelIdRaw > 0)
            ? (int)$nivelIdRaw
            : null;

        if ($idNivelEmpaque === null) {
            $presUpper = mb_strtoupper($presentacionExistencia, 'UTF-8');
            if (isset($mapaNivelPorNombre[$presUpper])) {
                $idNivelEmpaque = $mapaNivelPorNombre[$presUpper];
            } elseif (isset($item['nivel']) && is_numeric($item['nivel'])) {
                $idNivelEmpaque = $mapaNivelPorNumero[(int)$item['nivel']] ?? null;
            }
        }

        $habRaw = $item['activa']
            ?? $item['Habilitado']
            ?? $item['habilitado']
            ?? $item['activo']
            ?? 1;
        $habilitado = (is_bool($habRaw) || is_numeric($habRaw))
            ? ((int)$habRaw === 1 ? 1 : 0)
            : 1;

        $candidatosPorSucursal[$idSucursal] = [
            'ID_Sucursal'               => $idSucursal,
            'ID_Producto_Empaque_Nivel' => $idNivelEmpaque,
            'Existencia_Inicial'        => $existenciaInicial,
            'Presentacion_Existencia'   => $presentacionExistencia,
            'Factor_Conversion'         => $factorConversion,
            'Existencia_Base'           => $existenciaBase,
            'Existencia_Actual'         => $existenciaActual,
            'Habilitado'                => $habilitado
        ];
    }

    $usuarioId = _Obtener_Usuario_Id_Producto($datos);

    Consultar_PDO(
        'DELETE FROM producto_existencias WHERE ID_Producto = :id_producto',
        [':id_producto' => $idProducto]
    );

    $guardadas = [];
    foreach ($candidatosPorSucursal as $reg) {
        $exId = (int)Consultar_PDO(
            'INSERT INTO producto_existencias (
                ID_Producto,
                ID_Sucursal,
                ID_Producto_Empaque_Nivel,
                Existencia_Inicial,
                Presentacion_Existencia,
                Factor_Conversion,
                Existencia_Base,
                Existencia_Actual,
                Habilitado,
                Registrado_Por,
                Modificado_Por
            ) VALUES (
                :id_producto,
                :id_sucursal,
                :id_nivel,
                :existencia_inicial,
                :presentacion_existencia,
                :factor_conversion,
                :existencia_base,
                :existencia_actual,
                :habilitado,
                :registrado_por,
                :modificado_por
            )',
            [
                ':id_producto'             => $idProducto,
                ':id_sucursal'             => $reg['ID_Sucursal'],
                ':id_nivel'                => $reg['ID_Producto_Empaque_Nivel'],
                ':existencia_inicial'      => $reg['Existencia_Inicial'],
                ':presentacion_existencia' => $reg['Presentacion_Existencia'],
                ':factor_conversion'       => $reg['Factor_Conversion'],
                ':existencia_base'         => $reg['Existencia_Base'],
                ':existencia_actual'       => $reg['Existencia_Actual'],
                ':habilitado'              => $reg['Habilitado'],
                ':registrado_por'          => $usuarioId,
                ':modificado_por'          => $usuarioId
            ],
            true
        );

        $guardadas[] = [
            'ID'                          => $exId,
            'ID_Producto'                 => $idProducto,
            'ID_Sucursal'                 => $reg['ID_Sucursal'],
            'ID_Producto_Empaque_Nivel' => $reg['ID_Producto_Empaque_Nivel'],
            'Existencia_Inicial'          => $reg['Existencia_Inicial'],
            'Presentacion_Existencia'     => $reg['Presentacion_Existencia'],
            'Factor_Conversion'           => $reg['Factor_Conversion'],
            'Existencia_Base'             => $reg['Existencia_Base'],
            'Existencia_Actual'           => $reg['Existencia_Actual'],
            'Habilitado'                  => $reg['Habilitado']
        ];
    }

    return [
        'producto_id' => $idProducto,
        'total'       => count($guardadas),
        'existencias' => $guardadas
    ];
}