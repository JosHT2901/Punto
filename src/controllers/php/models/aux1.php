<?php

declare(strict_types=1);

/**
 * Ejecuta una consulta preparada sobre una instancia PDO existente
 * (manteniendo la misma lógica de Consultar_PDO dentro de una transacción).
 */
function Ejecutar_PDO_Tx(PDO $pdo, string $sql, array $params = [], bool $returnId = false)
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $sqlTrimmed = ltrim($sql);

    if (stripos($sqlTrimmed, 'SELECT') === 0) {
        return $stmt->fetchAll();
    }

    if ($returnId && stripos($sqlTrimmed, 'INSERT') === 0) {
        return (int) $pdo->lastInsertId();
    }

    return $stmt->rowCount();
}

/**
 * Registra un producto completo en todas las tablas del wizard (pasos 1 a 10)
 * dentro de una única transacción MySQL/InnoDB.
 * Recibe únicamente $data y obtiene usuario y sucursal desde $_SESSION.
 *
 * @param array $data
 * @return int ID del producto registrado
 * @throws Throwable
 */
function Registrar_Producto_Completo(array $data): int
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    $uid = (int) (
        $_SESSION['usuario']['id']
        ?? $_SESSION['usuario']['ID']
        ?? 0
    );
    $uidOrNull = $uid > 0 ? $uid : null;

    $sid = (int) ($_SESSION['usuario']['sucursal_actual'] ?? 0);
    $sucursalSesion = $sid > 0 ? $sid : null;

    if ($uidOrNull === null) {
        throw new RuntimeException('Sesión de usuario no válida o expirada para registrar el producto.');
    }

    $pdo = Conexion();

    try {
        $pdo->beginTransaction();

        // 1. Producto base (Pasos 1 y 2: identificación + información básica)
        $idProducto = Insertar_Producto_Base($pdo, $data, $uidOrNull);

        // 2. Imágenes (Paso 3) — soporta lista directa o ['galeria' => [...]]
        $imagenesLista = Extraer_Lista_Imagenes($data);
        if (!empty($imagenesLista)) {
            Insertar_Producto_Imagenes($pdo, $idProducto, $imagenesLista, $uidOrNull);
        }

        // 3. Empaque y niveles (Paso 4) -> regresa mapa [clave_presentacion => id_nivel]
        $mapaNivelesEmpaque = Insertar_Producto_Empaque($pdo, $idProducto, $data['empaque'] ?? [], $uidOrNull);

        // 4. Datos fiscales y unidades SAT por presentación (Paso 5)
        Insertar_Producto_Fiscal($pdo, $idProducto, $data['fiscal'] ?? [], $mapaNivelesEmpaque, $uidOrNull);

        // 5. Costos y prorrateo por presentación (Paso 6)
        Insertar_Producto_Costos($pdo, $idProducto, $data['costos'] ?? [], $mapaNivelesEmpaque, $uidOrNull);

        // 6. Precios generales y por presentación (Paso 7)
        Insertar_Producto_Precios($pdo, $idProducto, $data['precios'] ?? [], $mapaNivelesEmpaque, $uidOrNull);

        // 7. Atributos dinámicos según categoría (Paso 8)
        if (!empty($data['atributos']) && is_array($data['atributos'])) {
            Insertar_Producto_Atributos($pdo, $idProducto, $data['atributos'], $uidOrNull);
        }

        // 8. Sucursales y ubicación física (Paso 9)
        $sucursalesData = Extraer_Lista_Sucursales($data, $sucursalSesion);
        if (!empty($sucursalesData)) {
            Insertar_Producto_Sucursales($pdo, $idProducto, $sucursalesData, $uidOrNull);
        }

        // 9. Existencias iniciales por sucursal (Paso 10)
        $existenciasData = Extraer_Lista_Existencias($data, $sucursalesData, $sucursalSesion);
        if (!empty($existenciasData)) {
            Insertar_Producto_Existencias($pdo, $idProducto, $existenciasData, $mapaNivelesEmpaque, $uidOrNull);
        }

        $pdo->commit();

        $nombreProd = (string) ($data['nombre'] ?? $data['basico']['nombre'] ?? ('ID #' . $idProducto));
        RegistrarMovimiento(
            $pdo,
            'productos',
            'CREATE',
            $idProducto,
            "Alta de producto completo: {$nombreProd} (ID: {$idProducto})"
        );

        return $idProducto;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        AuditoriaLog(
            "Error al registrar producto completo: " . $e->getMessage(),
            'ERROR'
        );

        throw $e;
    }
}

/**
 * Handler AJAX que resuelve la entrada, ejecuta Registrar_Producto_Completo($data)
 * y responde de forma estandarizada mediante JsonResponse.
 */
function Registrar_Producto_Completo_Ajax(array $data = []): void
{
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        $uid = (int) (
            $_SESSION['usuario']['id']
            ?? $_SESSION['usuario']['ID']
            ?? 0
        );
        if ($uid <= 0) {
            JsonResponse::error('Sesión no válida o expirada. Inicia sesión nuevamente.', null, 401);
            return;
        }

        $entrada = !empty($data) ? $data : $_POST;
        if (empty($entrada)) {
            $raw = file_get_contents('php://input');
            if ($raw !== false && trim($raw) !== '') {
                $decoded = json_decode($raw, true);
                if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
                    JsonResponse::error('El cuerpo de la petición no contiene un JSON válido.', null, 400);
                    return;
                }
                $entrada = $decoded;
            }
        }

        if (isset($entrada['datos']) && is_string($entrada['datos'])) {
            $datosDecodificados = json_decode($entrada['datos'], true);
            if (json_last_error() !== JSON_ERROR_NONE || !is_array($datosDecodificados)) {
                JsonResponse::error('El campo "datos" no tiene un formato JSON válido.', null, 400);
                return;
            }
            $payload = $datosDecodificados;
        } elseif (isset($entrada['datos']) && is_array($entrada['datos'])) {
            $payload = $entrada['datos'];
        } else {
            $payload = is_array($entrada) ? $entrada : [];
        }

        if (empty($payload)) {
            JsonResponse::error('No se recibieron datos del producto para registrar.', null, 400);
            return;
        }

        $idProducto = Registrar_Producto_Completo($payload);

        JsonResponse::success(
            'Producto registrado correctamente.',
            [
                'id_producto' => $idProducto,
            ],
            201
        );
    } catch (InvalidArgumentException $e) {
        JsonResponse::error($e->getMessage(), null, 400);
    } catch (RuntimeException $e) {
        $code = stripos($e->getMessage(), 'sesión') !== false || stripos($e->getMessage(), 'sesion') !== false ? 401 : 400;
        JsonResponse::error($e->getMessage(), null, $code);
    } catch (Throwable $e) {
        error_log("Error en Registrar_Producto_Completo_Ajax: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error al registrar el producto.', null, 500);
    }
}

function Extraer_Lista_Imagenes(array $data): array
{
    $raw = $data['imagenes'] ?? [];
    if (!is_array($raw)) {
        return [];
    }

    if (isset($raw['galeria']) && is_array($raw['galeria'])) {
        return array_values($raw['galeria']);
    }

    return array_values($raw);
}


function Insertar_Producto_Base(PDO $pdo, array $data, ?int $uid): int
{
    $ident = $data['identificacion'] ?? [];
    $basico = $data['basico'] ?? $data['basicos'] ?? [];

    $codigo = strtoupper(trim((string) ($data['codigo'] ?? $ident['codigo'] ?? '')));
    $skuRaw = trim((string) ($data['sku'] ?? $ident['sku'] ?? ''));
    $sku = $skuRaw !== '' ? strtoupper($skuRaw) : null;

    $nombre = strtoupper(trim((string) ($data['nombre'] ?? $basico['nombre'] ?? '')));
    $descRaw = trim((string) ($data['descripcion'] ?? $basico['descripcion'] ?? ''));
    $descripcion = $descRaw !== '' ? $descRaw : null;

    $idCategoriaRaw = $data['categoria_id']
        ?? $data['id_categoria']
        ?? $basico['categoria_id']
        ?? $basico['id_categoria']
        ?? null;
    $idCategoria = (int) $idCategoriaRaw;

    $idMarcaRaw = $data['marca_id']
        ?? $data['id_marca']
        ?? $basico['marca_id']
        ?? $basico['id_marca']
        ?? null;
    $idMarca = (!empty($idMarcaRaw) && (int) $idMarcaRaw > 0) ? (int) $idMarcaRaw : null;

    if ($codigo === '') {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        JsonResponse::error('El código del producto es obligatorio.', ['campo' => 'codigo'], 400);
    }

    if ($nombre === '') {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        JsonResponse::error('El nombre del producto es obligatorio.', ['campo' => 'nombre'], 400);
    }

    if ($idCategoria <= 0) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        JsonResponse::error('La categoría del producto es obligatoria.', $data, 400);
    }

    $sql = "INSERT INTO productos (
                Codigo, SKU, Nombre, Descripcion, ID_Categoria, ID_Marca,
                Habilitado, Registrado_Por, Modificado_Por
            ) VALUES (
                :codigo, :sku, :nombre, :descripcion, :id_categoria, :id_marca,
                1, :reg_por, :mod_por
            )";

    return (int) Ejecutar_PDO_Tx($pdo, $sql, [
        'codigo'       => $codigo,
        'sku'          => $sku,
        'nombre'       => $nombre,
        'descripcion'  => $descripcion,
        'id_categoria' => $idCategoria,
        'id_marca'     => $idMarca,
        'reg_por'      => $uid,
        'mod_por'      => $uid,
    ], true);
}

function Insertar_Producto_Imagenes(PDO $pdo, int $idProducto, array $imagenes, ?int $uid): void
{
    $limite = array_slice(array_values($imagenes), 0, 12);

    $sql = "INSERT INTO producto_imagenes (
                ID_Producto, Identificador_Cliente, Ruta_Archivo, Url_Publica,
                Es_Portada, Orden, Tipo_Mime, Tamano_Bytes,
                Habilitado, Registrado_Por, Modificado_Por
            ) VALUES (
                :id_producto, :id_cliente, :ruta_archivo, :url_publica,
                :es_portada, :orden, :tipo_mime, :tamano_bytes,
                1, :reg_por, :mod_por
            )";

    foreach ($limite as $idx => $img) {
        if (!is_array($img)) {
            continue;
        }
        $ruta = trim((string) ($img['ruta_archivo'] ?? $img['ruta'] ?? $img['archivo'] ?? $img['archivoGuardado'] ?? ''));
        if ($ruta === '') {
            continue;
        }

        $esPortada = ($idx === 0) ? 1 : (int) !empty($img['es_portada'] ?? $img['esPortada'] ?? false);
        $orden = isset($img['orden']) ? (int) $img['orden'] : $idx;
        $tamano = isset($img['tamano_bytes']) && is_numeric($img['tamano_bytes']) ? (int) $img['tamano_bytes'] : null;

        Ejecutar_PDO_Tx($pdo, $sql, [
            'id_producto'  => $idProducto,
            'id_cliente'   => ($img['id'] ?? $img['identificador_cliente'] ?? null) !== null
                                ? (string) ($img['id'] ?? $img['identificador_cliente'])
                                : null,
            'ruta_archivo' => $ruta,
            'url_publica'  => !empty($img['url_publica'] ?? $img['url'] ?? null) ? (string) ($img['url_publica'] ?? $img['url']) : null,
            'es_portada'   => $esPortada,
            'orden'        => $orden,
            'tipo_mime'    => !empty($img['tipo_mime']) ? (string) $img['tipo_mime'] : null,
            'tamano_bytes' => $tamano,
            'reg_por'      => $uid,
            'mod_por'      => $uid,
        ]);
    }
}

/**
 * Inserta cabecera en producto_empaques y niveles en producto_empaque_niveles.
 * Retorna un arreglo asociativo [clave_presentacion => id_nivel] para enlazar pasos posteriores.
 */
function Insertar_Producto_Empaque(PDO $pdo, int $idProducto, array $empaque, ?int $uid): array
{
    $unidadBase = strtoupper(trim((string) ($empaque['unidad_base'] ?? 'PIEZA')));
    if ($unidadBase === '') {
        $unidadBase = 'PIEZA';
    }

    $sqlCab = "INSERT INTO producto_empaques (
                   ID_Producto, Unidad_Base, Habilitado, Registrado_Por, Modificado_Por
               ) VALUES (
                   :id_producto, :unidad_base, 1, :reg_por, :mod_por
               )";

    $idEmpaque = (int) Ejecutar_PDO_Tx($pdo, $sqlCab, [
        'id_producto'  => $idProducto,
        'unidad_base'  => $unidadBase,
        'reg_por'      => $uid,
        'mod_por'      => $uid,
    ], true);

    $mapaNiveles = [];
    $niveles = isset($empaque['niveles']) && is_array($empaque['niveles']) ? $empaque['niveles'] : [];

    usort($niveles, static function ($a, $b) {
        return ((int) ($a['nivel'] ?? 0)) <=> ((int) ($b['nivel'] ?? 0));
    });

    $sqlNiv = "INSERT INTO producto_empaque_niveles (
                   ID_Producto, ID_Producto_Empaque, Nivel, Nombre_Nivel,
                   Cantidad, Piezas_Total, Habilitado, Registrado_Por, Modificado_Por
               ) VALUES (
                   :id_producto, :id_empaque, :nivel, :nombre_nivel,
                   :cantidad, :piezas_total, 1, :reg_por, :mod_por
               )";

    $acumulado = 1.0;

    foreach ($niveles as $i => $niv) {
        if (!is_array($niv)) {
            continue;
        }
        $numeroNivel = isset($niv['nivel']) && (int) $niv['nivel'] > 0 ? (int) $niv['nivel'] : ($i + 1);
        $nombreNivel = strtoupper(trim((string) ($niv['nombre'] ?? $niv['nombre_nivel'] ?? ('NIVEL ' . $numeroNivel))));
        if ($nombreNivel === '') {
            continue;
        }

        $cantidad = max(0.0001, (float) str_replace(',', '', (string) ($niv['cantidad'] ?? 1)));
        $piezasTotalRaw = $niv['piezas_total'] ?? null;
        $piezasTotal = ($piezasTotalRaw !== null && is_numeric((string) $piezasTotalRaw) && (float) $piezasTotalRaw > 0)
            ? (float) $piezasTotalRaw
            : ($acumulado * $cantidad);

        $acumulado = $piezasTotal;

        $idNivel = (int) Ejecutar_PDO_Tx($pdo, $sqlNiv, [
            'id_producto'  => $idProducto,
            'id_empaque'   => $idEmpaque,
            'nivel'        => $numeroNivel,
            'nombre_nivel' => $nombreNivel,
            'cantidad'     => round($cantidad, 4),
            'piezas_total' => round($piezasTotal, 4),
            'reg_por'      => $uid,
            'mod_por'      => $uid,
        ], true);

        $slugNombre = preg_replace('/[^a-z0-9_]+/', '_', strtolower($nombreNivel));
        $slugNombre = trim((string) $slugNombre, '_');

        $clavesPosibles = array_filter([
            $niv['clave'] ?? null,
            $niv['clave_presentacion'] ?? null,
            "nivel_{$numeroNivel}_{$slugNombre}",
            "nivel_{$numeroNivel}",
            $slugNombre,
        ]);

        foreach ($clavesPosibles as $clave) {
            $mapaNiveles[(string) $clave] = $idNivel;
        }
    }

    return $mapaNiveles;
}

function Insertar_Producto_Fiscal(PDO $pdo, int $idProducto, array $fiscal, array $mapaNiveles, ?int $uid): void
{
    $claveSat = trim((string) ($fiscal['clave_sat'] ?? '01010101'));
    if ($claveSat === '') {
        $claveSat = '01010101';
    }

    $idEsquemaRaw = $fiscal['id_impuesto_esquema'] ?? $fiscal['perfil_impuesto_id'] ?? $fiscal['id_perfil_impuesto'] ?? null;
    $idEsquema = (!empty($idEsquemaRaw) && (int) $idEsquemaRaw > 0) ? (int) $idEsquemaRaw : null;

    $objetoImp = trim((string) ($fiscal['clave_objeto_impuesto'] ?? $fiscal['objeto_impuesto'] ?? '02'));
    if ($objetoImp === '') {
        $objetoImp = '02';
    }

    $sqlFiscal = "INSERT INTO producto_fiscal (
                      ID_Producto, Clave_SAT, ID_Impuesto_Esquema, Clave_Objeto_Impuesto,
                      Habilitado, Registrado_Por, Modificado_Por
                  ) VALUES (
                      :id_producto, :clave_sat, :id_esquema, :objeto_imp,
                      1, :reg_por, :mod_por
                  )";

    Ejecutar_PDO_Tx($pdo, $sqlFiscal, [
        'id_producto' => $idProducto,
        'clave_sat'   => $claveSat,
        'id_esquema'  => $idEsquema,
        'objeto_imp'  => $objetoImp,
        'reg_por'     => $uid,
        'mod_por'     => $uid,
    ]);

    $unidadesSat = isset($fiscal['unidades_sat']) && is_array($fiscal['unidades_sat']) ? $fiscal['unidades_sat'] : [];

    $sqlUnidad = "INSERT INTO producto_unidades_sat (
                      ID_Producto, ID_Producto_Empaque_Nivel, Clave_Presentacion,
                      Nombre_Presentacion, Clave_Unidad_SAT,
                      Habilitado, Registrado_Por, Modificado_Por
                  ) VALUES (
                      :id_producto, :id_nivel, :clave_pres,
                      :nombre_pres, :clave_unidad,
                      1, :reg_por, :mod_por
                  )";

    foreach ($unidadesSat as $clavePres => $infoUnidad) {
        if (is_array($infoUnidad)) {
            $claveStr = trim((string) ($infoUnidad['clave_presentacion'] ?? $clavePres));
            $nombreStr = strtoupper(trim((string) ($infoUnidad['nombre'] ?? $infoUnidad['nombre_presentacion'] ?? $claveStr)));
            $unidadSat = strtoupper(trim((string) ($infoUnidad['clave_sat'] ?? $infoUnidad['clave_unidad_sat'] ?? 'H87')));
        } else {
            $claveStr = trim((string) $clavePres);
            $nombreStr = strtoupper(str_replace('_', ' ', $claveStr));
            $unidadSat = strtoupper(trim((string) $infoUnidad));
        }

        if ($claveStr === '') {
            continue;
        }

        $idNivel = Resolver_Id_Nivel_Empaque($claveStr, $nombreStr, $mapaNiveles);

        Ejecutar_PDO_Tx($pdo, $sqlUnidad, [
            'id_producto'  => $idProducto,
            'id_nivel'     => $idNivel,
            'clave_pres'   => $claveStr,
            'nombre_pres'  => $nombreStr !== '' ? $nombreStr : strtoupper($claveStr),
            'clave_unidad' => $unidadSat !== '' ? $unidadSat : 'H87',
            'reg_por'      => $uid,
            'mod_por'      => $uid,
        ]);
    }
}

function Insertar_Producto_Costos(PDO $pdo, int $idProducto, array $costos, array $mapaNiveles, ?int $uid): void
{
    if (empty($costos)) {
        return;
    }

    $presentacionCompra = trim((string) ($costos['presentacion_compra'] ?? 'base_pieza'));
    $costoCompra = (float) str_replace(',', '', (string) ($costos['costo_compra'] ?? 0));
    $tipoMonto = (($costos['tipo_monto_impuestos'] ?? 'incluye') === 'antes') ? 'antes' : 'incluye';

    $sinImp = (float) str_replace(',', '', (string) ($costos['costo_sin_impuestos'] ?? $costoCompra));
    $impMonto = (float) str_replace(',', '', (string) ($costos['monto_impuestos'] ?? 0));
    $conImp = (float) str_replace(',', '', (string) ($costos['costo_con_impuestos'] ?? $costoCompra));

    $sqlCosto = "INSERT INTO producto_costos (
                     ID_Producto, Presentacion_Compra, Costo_Compra, Tipo_Monto_Impuestos,
                     Costo_Sin_Impuestos, Monto_Impuestos, Costo_Con_Impuestos,
                     Habilitado, Registrado_Por, Modificado_Por
                 ) VALUES (
                     :id_producto, :pres_compra, :costo_compra, :tipo_monto,
                     :sin_imp, :imp_monto, :con_imp,
                     1, :reg_por, :mod_por
                 )";

    Ejecutar_PDO_Tx($pdo, $sqlCosto, [
        'id_producto'  => $idProducto,
        'pres_compra'  => $presentacionCompra !== '' ? $presentacionCompra : 'base_pieza',
        'costo_compra' => round($costoCompra, 4),
        'tipo_monto'   => $tipoMonto,
        'sin_imp'      => round($sinImp, 4),
        'imp_monto'    => round($impMonto, 4),
        'con_imp'      => round($conImp, 4),
        'reg_por'      => $uid,
        'mod_por'      => $uid,
    ]);

    $presentaciones = isset($costos['presentaciones']) && is_array($costos['presentaciones'])
        ? $costos['presentaciones']
        : [];

    $sqlPres = "INSERT INTO producto_costo_presentaciones (
                    ID_Producto, ID_Producto_Empaque_Nivel, Clave_Presentacion,
                    Nombre_Presentacion, Equivalencia_Base, Costo_Sin_Impuestos,
                    Monto_Impuestos, Costo_Con_Impuestos, Es_Presentacion_Compra,
                    Habilitado, Registrado_Por, Modificado_Por
                ) VALUES (
                    :id_producto, :id_nivel, :clave_pres,
                    :nombre_pres, :equiv_base, :sin_imp,
                    :imp_monto, :con_imp, :es_compra,
                    1, :reg_por, :mod_por
                )";

    foreach ($presentaciones as $claveKey => $item) {
        if (!is_array($item)) {
            continue;
        }
        $clavePres = trim((string) ($item['clave_presentacion'] ?? $item['presentacion'] ?? $claveKey));
        if ($clavePres === '') {
            continue;
        }
        $nombrePres = strtoupper(trim((string) ($item['nombre'] ?? $item['nombre_presentacion'] ?? $clavePres)));
        $idNivel = Resolver_Id_Nivel_Empaque($clavePres, $nombrePres, $mapaNiveles);
        $equiv = max(0.0001, (float) str_replace(',', '', (string) ($item['equivalencia_base'] ?? $item['piezas'] ?? 1)));

        Ejecutar_PDO_Tx($pdo, $sqlPres, [
            'id_producto' => $idProducto,
            'id_nivel'    => $idNivel,
            'clave_pres'  => $clavePres,
            'nombre_pres' => $nombrePres,
            'equiv_base'  => round($equiv, 4),
            'sin_imp'     => round((float) str_replace(',', '', (string) ($item['costo_sin_impuestos'] ?? 0)), 4),
            'imp_monto'   => round((float) str_replace(',', '', (string) ($item['monto_impuestos'] ?? 0)), 4),
            'con_imp'     => round((float) str_replace(',', '', (string) ($item['costo_con_impuestos'] ?? 0)), 4),
            'es_compra'   => ($clavePres === $presentacionCompra || !empty($item['es_presentacion_compra'])) ? 1 : 0,
            'reg_por'     => $uid,
            'mod_por'     => $uid,
        ]);
    }
}

function Insertar_Producto_Precios(PDO $pdo, int $idProducto, array $precios, array $mapaNiveles, ?int $uid): void
{
    if (empty($precios)) {
        return;
    }

    $margenGeneralRaw = $precios['margen_general'] ?? null;
    $margenGeneral = ($margenGeneralRaw !== null && $margenGeneralRaw !== '' && is_numeric((string) $margenGeneralRaw))
        ? round((float) $margenGeneralRaw, 4)
        : null;
    $soloEnteros = !empty($precios['solo_enteros']) ? 1 : 0;

    $sqlGen = "INSERT INTO producto_precios (
                   ID_Producto, Margen_General, Solo_Enteros,
                   Habilitado, Registrado_Por, Modificado_Por
               ) VALUES (
                   :id_producto, :margen_gen, :solo_enteros,
                   1, :reg_por, :mod_por
               )";

    Ejecutar_PDO_Tx($pdo, $sqlGen, [
        'id_producto'  => $idProducto,
        'margen_gen'   => $margenGeneral,
        'solo_enteros' => $soloEnteros,
        'reg_por'      => $uid,
        'mod_por'      => $uid,
    ]);

    $items = isset($precios['presentaciones']) && is_array($precios['presentaciones'])
        ? $precios['presentaciones']
        : (isset($precios['items']) && is_array($precios['items']) ? $precios['items'] : []);

    $sqlItem = "INSERT INTO producto_presentacion_precios (
                    ID_Producto, ID_Producto_Empaque_Nivel, Clave_Presentacion,
                    Nombre_Presentacion, Equivalencia_Base, Codigo_Barras,
                    Precio_Venta, Margen_Porcentaje, Subtotal_Sin_Impuestos,
                    Impuestos_Traslado, Comision_Tarjeta, Costo_Base_Con_Impuestos,
                    Ganancia_Estimada, Personalizado, Habilitada_Venta,
                    Habilitado, Registrado_Por, Modificado_Por
                ) VALUES (
                    :id_producto, :id_nivel, :clave_pres,
                    :nombre_pres, :equiv_base, :codigo_barras,
                    :precio_venta, :margen_pct, :sub_sin_imp,
                    :imp_traslado, :com_tarjeta, :costo_base_imp,
                    :ganancia, :personalizado, :hab_venta,
                    1, :reg_por, :mod_por
                )";

    foreach ($items as $claveKey => $p) {
        if (!is_array($p)) {
            continue;
        }
        $clavePres = trim((string) ($p['clave_presentacion'] ?? $p['presentacion'] ?? $claveKey));
        if ($clavePres === '') {
            continue;
        }
        $nombrePres = strtoupper(trim((string) ($p['nombre'] ?? $p['nombre_presentacion'] ?? $clavePres)));
        $idNivel = Resolver_Id_Nivel_Empaque($clavePres, $nombrePres, $mapaNiveles);
        $equiv = max(0.0001, (float) str_replace(',', '', (string) ($p['equivalencia_base'] ?? $p['piezas'] ?? 1)));
        $codigoBarrasRaw = strtoupper(trim((string) ($p['codigo'] ?? $p['codigo_barras'] ?? '')));
        $codigoBarras = $codigoBarrasRaw !== '' ? $codigoBarrasRaw : null;

        Ejecutar_PDO_Tx($pdo, $sqlItem, [
            'id_producto'    => $idProducto,
            'id_nivel'       => $idNivel,
            'clave_pres'     => $clavePres,
            'nombre_pres'    => $nombrePres,
            'equiv_base'     => round($equiv, 4),
            'codigo_barras'  => $codigoBarras,
            'precio_venta'   => round((float) str_replace(',', '', (string) ($p['precio_venta'] ?? 0)), 4),
            'margen_pct'     => round((float) str_replace(',', '', (string) ($p['margen'] ?? $p['margen_porcentaje'] ?? 0)), 4),
            'sub_sin_imp'    => round((float) str_replace(',', '', (string) ($p['subtotal_sin_impuestos'] ?? 0)), 4),
            'imp_traslado'   => round((float) str_replace(',', '', (string) ($p['impuestos_traslado'] ?? 0)), 4),
            'com_tarjeta'    => round((float) str_replace(',', '', (string) ($p['comision_tarjeta'] ?? 0)), 4),
            'costo_base_imp' => round((float) str_replace(',', '', (string) ($p['costo_base_con_impuestos'] ?? $p['costo_con_impuestos'] ?? 0)), 4),
            'ganancia'       => round((float) str_replace(',', '', (string) ($p['ganancia_estimada'] ?? 0)), 4),
            'personalizado'  => !empty($p['personalizado']) ? 1 : 0,
            'hab_venta'      => isset($p['habilitado_venta']) ? (int) !empty($p['habilitado_venta']) : (isset($p['habilitado']) ? (int) !empty($p['habilitado']) : 1),
            'reg_por'        => $uid,
            'mod_por'        => $uid,
        ]);
    }
}

function Insertar_Producto_Atributos(PDO $pdo, int $idProducto, array $atributos, ?int $uid): void
{
    $sql = "INSERT INTO producto_atributos (
                ID_Producto, ID_Categoria_Atributo, Valor_Texto,
                Valor_Numerico, Unidad_Medida,
                Habilitado, Registrado_Por, Modificado_Por
            ) VALUES (
                :id_producto, :id_cat_atr, :valor_texto,
                :valor_num, :unidad,
                1, :reg_por, :mod_por
            )";

    foreach ($atributos as $claveKey => $atr) {
        if (!is_array($atr)) {
            continue;
        }
        $idCatAtr = (int) ($atr['atributo_id'] ?? $atr['id_categoria_atributo'] ?? $claveKey);
        if ($idCatAtr <= 0) {
            continue;
        }

        $rawVal = trim((string) ($atr['valor'] ?? ''));
        $unidadRaw = trim((string) ($atr['unidad'] ?? $atr['unidad_medida'] ?? ''));
        $unidad = $unidadRaw !== '' ? $unidadRaw : null;

        $cleanedNum = str_replace(',', '', $rawVal);
        $valorNum = ($rawVal !== '' && is_numeric($cleanedNum)) ? round((float) $cleanedNum, 4) : null;
        $valorTexto = $rawVal !== '' ? $rawVal : null;

        if ($valorTexto === null && $valorNum === null && $unidad === null) {
            continue;
        }

        Ejecutar_PDO_Tx($pdo, $sql, [
            'id_producto' => $idProducto,
            'id_cat_atr'  => $idCatAtr,
            'valor_texto' => $valorTexto,
            'valor_num'   => $valorNum,
            'unidad'      => $unidad,
            'reg_por'     => $uid,
            'mod_por'     => $uid,
        ]);
    }
}

function Extraer_Lista_Sucursales(array $data, ?int $sucursalSesion = null): array
{
    $raw = $data['sucursales'] ?? $data['ubicacion_sucursales'] ?? [];
    if (!is_array($raw)) {
        return [];
    }

    $fuente = (isset($raw['items']) && is_array($raw['items'])) ? $raw['items'] : $raw;
    $lista = [];

    foreach ($fuente as $key => $val) {
        if (!is_array($val)) {
            continue;
        }
        if (!isset($val['id']) && !isset($val['sucursal_id'])) {
            if (is_numeric((string) $key) && (int) $key > 0) {
                $val['sucursal_id'] = (int) $key;
            } elseif ($sucursalSesion !== null && $sucursalSesion > 0) {
                $val['sucursal_id'] = $sucursalSesion;
            }
        }
        $lista[] = $val;
    }

    return $lista;
}

function Insertar_Producto_Sucursales(PDO $pdo, int $idProducto, array $sucursales, ?int $uid): void
{
    $sql = "INSERT INTO producto_sucursales (
                ID_Producto, ID_Sucursal, Activa, Ubicacion,
                Habilitado, Registrado_Por, Modificado_Por
            ) VALUES (
                :id_producto, :id_sucursal, :activa, :ubicacion,
                1, :reg_por, :mod_por
            )";

    foreach ($sucursales as $s) {
        if (!is_array($s)) {
            continue;
        }
        $idSucursal = (int) ($s['sucursal_id'] ?? $s['id'] ?? 0);
        if ($idSucursal <= 0) {
            continue;
        }

        $activa = !empty($s['activa']) ? 1 : 0;
        $ubicRaw = strtoupper(trim((string) ($s['ubicacion'] ?? '')));
        $ubicacion = ($activa === 1 && $ubicRaw !== '') ? mb_substr($ubicRaw, 0, 50) : null;

        Ejecutar_PDO_Tx($pdo, $sql, [
            'id_producto'  => $idProducto,
            'id_sucursal'  => $idSucursal,
            'activa'       => $activa,
            'ubicacion'    => $ubicacion,
            'reg_por'      => $uid,
            'mod_por'      => $uid,
        ]);
    }
}

function Extraer_Lista_Existencias(array $data, array $sucursalesFallback, ?int $sucursalSesion = null): array
{
    $ex = $data['existencias'] ?? [];
    $lista = [];

    if (is_array($ex)) {
        $fuente = (isset($ex['items']) && is_array($ex['items'])) ? $ex['items'] : $ex;
        foreach ($fuente as $key => $val) {
            if (!is_array($val)) {
                continue;
            }
            if (!isset($val['sucursal_id']) && !isset($val['id'])) {
                if (is_numeric((string) $key) && (int) $key > 0) {
                    $val['sucursal_id'] = (int) $key;
                } elseif ($sucursalSesion !== null && $sucursalSesion > 0) {
                    $val['sucursal_id'] = $sucursalSesion;
                }
            }
            $lista[] = $val;
        }
    }

    if (!empty($lista)) {
        return $lista;
    }

    foreach ($sucursalesFallback as $s) {
        if (is_array($s) && isset($s['existencia_inicial'])) {
            $lista[] = $s;
        }
    }

    return $lista;
}

function Insertar_Producto_Existencias(PDO $pdo, int $idProducto, array $existencias, array $mapaNiveles, ?int $uid): void
{
    $sql = "INSERT INTO producto_existencias (
                ID_Producto, ID_Sucursal, ID_Producto_Empaque_Nivel,
                Existencia_Inicial, Presentacion_Existencia, Factor_Conversion,
                Existencia_Base, Existencia_Actual,
                Habilitado, Registrado_Por, Modificado_Por
            ) VALUES (
                :id_producto, :id_sucursal, :id_nivel,
                :ex_inicial, :pres_ex, :factor,
                :ex_base, :ex_actual,
                1, :reg_por, :mod_por
            )";

    foreach ($existencias as $item) {
        if (!is_array($item)) {
            continue;
        }
        $idSucursal = (int) ($item['sucursal_id'] ?? $item['id'] ?? 0);
        if ($idSucursal <= 0) {
            continue;
        }

        $exInicial = max(0.0, (float) str_replace(',', '', (string) ($item['existencia_inicial'] ?? 0)));
        $presEx = strtolower(trim((string) ($item['presentacion_existencia'] ?? 'pieza')));
        if ($presEx === '') {
            $presEx = 'pieza';
        }

        $factor = max(0.0001, (float) str_replace(',', '', (string) ($item['factor_conversion'] ?? 1)));
        $exBaseRaw = $item['existencia_base'] ?? null;
        $exBase = ($exBaseRaw !== null && is_numeric((string) $exBaseRaw))
            ? max(0.0, (float) $exBaseRaw)
            : round($exInicial * $factor, 4);

        $idNivel = ($presEx !== 'pieza') ? Resolver_Id_Nivel_Empaque($presEx, strtoupper($presEx), $mapaNiveles) : null;

        Ejecutar_PDO_Tx($pdo, $sql, [
            'id_producto' => $idProducto,
            'id_sucursal' => $idSucursal,
            'id_nivel'    => $idNivel,
            'ex_inicial'  => round($exInicial, 4),
            'pres_ex'     => $presEx,
            'factor'      => round($factor, 4),
            'ex_base'     => round($exBase, 4),
            'ex_actual'   => round($exBase, 4),
            'reg_por'     => $uid,
            'mod_por'     => $uid,
        ]);
    }
}

function Resolver_Id_Nivel_Empaque(string $clavePresentacion, string $nombrePresentacion, array $mapaNiveles): ?int
{
    $candidatos = [
        $clavePresentacion,
        strtolower(trim($clavePresentacion)),
        strtolower(trim($nombrePresentacion)),
    ];

    foreach ($candidatos as $c) {
        if ($c !== '' && isset($mapaNiveles[$c])) {
            return (int) $mapaNiveles[$c];
        }
    }

    return null;
}