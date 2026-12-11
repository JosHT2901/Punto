<?php 

function Obtener_Marcas(): void
{
    try {
        $sql = "SELECT 
                    ID, 
                    Nombre, 
                    Habilitado, 
                    Fecha_Registro, 
                    Registrado_Por, 
                    Ultima_Actualizacion, 
                    Modificado_Por 
                FROM marcas 
                WHERE Habilitado = 1
                ORDER BY Nombre ASC";

        $marcas = Consultar_PDO($sql);

        if (!is_array($marcas)) {
            JsonResponse::error("No se pudo obtener el listado de marcas.", null, 500);
            return;
        }

        JsonResponse::success("Marcas obtenidas correctamente", $marcas);
    } catch (Throwable $e) {
        error_log("Error crítico al obtener marcas: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error inesperado al consultar las marcas.", null, 500);
    }
}
function Gestionar_Marcas(array $datos): void {
    try {
        // 1. Asegurar que la sesión esté iniciada
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 2. Obtener la instancia única de PDO mediante tu función Conexion()
        $pdo = Conexion();

        // 3. Validar que exista una sesión de usuario activa y obtener su ID y Sesión ID correctamente
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        $sesionId  = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa. Por favor, inicia sesión nuevamente.', null, 401);
        }

        // 4. Determinar el tipo de operación recibida ('unica', 'editar', 'masivo')
        $tipo = trim($datos['tipo'] ?? 'unica');

        // 5. Validar permisos usando tu función TienePermiso()
        $permisoRequerido = ($tipo === 'editar') ? 'editar_marcas' : 'crear_marcas';
        
        if (!TienePermiso($pdo, $permisoRequerido)) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
        }

        // --- FLUJO A: EDICIÓN DE UNA MARCA ---
        if ($tipo === 'editar') {
            $idMarca = !empty($datos['id']) ? intval($datos['id']) : 0;
            $nombre  = strtoupper(trim($datos['nombre'] ?? ''));

            if ($idMarca <= 0) {
                JsonResponse::error('El ID de la marca a editar no es válido.');
            }
            if (empty($nombre)) {
                JsonResponse::error('El nombre de la marca es obligatorio.');
            }

            // Obtener valor anterior para la auditoría comparativa
            $stmtAnt = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id");
            $stmtAnt->execute([':id' => $idMarca]);
            $valorAnterior = $stmtAnt->fetch(PDO::FETCH_ASSOC);

            if (!$valorAnterior) {
                JsonResponse::error('La marca que intentas editar no existe.');
            }

            // Validar si el nuevo nombre ya pertenece a OTRA marca diferente
            $stmtCheck = $pdo->prepare("SELECT ID FROM marcas WHERE Nombre = :nombre AND ID != :id LIMIT 1");
            $stmtCheck->execute([':nombre' => $nombre, ':id' => $idMarca]);
            if ($stmtCheck->fetch()) {
                JsonResponse::error('La marca ingresada ya se encuentra registrada en el sistema.');
            }

            $sql = "UPDATE marcas SET 
                        Nombre = :nombre, 
                        Modificado_Por = :modificado_por,
                        Ultima_Actualizacion = NOW()
                    WHERE ID = :id";

            $paramsUpdate = [
                ':nombre'         => $nombre,
                ':modificado_por' => $usuarioId,
                ':id'             => $idMarca
            ];

            $stmt = $pdo->prepare($sql);
            $stmt->execute($paramsUpdate);

            // Registro centralizado de bitácora y auditoría
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'MARCAS',
                'EDITAR',
                $idMarca,
                "Se actualizó la marca ID: {$idMarca} a '{$nombre}'",
                $valorAnterior,
                $paramsUpdate
            );

            JsonResponse::success('Marca actualizada exitosamente.', [
                'id'     => $idMarca,
                'nombre' => $nombre
            ]);
        }

        // --- FLUJO B: CREACIÓN MASIVA DE MARCAS ---
        if ($tipo === 'masivo') {
            $marcas = $datos['marcas'] ?? [];

            if (empty($marcas) || !is_array($marcas)) {
                JsonResponse::error('No hay marcas válidas para procesar de forma masiva.');
            }

            // Iniciamos transacción para asegurar que se guarden todas o ninguna si hay error
            $pdo->beginTransaction();

            $sql = "INSERT INTO marcas (Nombre, Registrado_Por, Habilitado) VALUES (:nombre, :registrado_por, 1)";
            $stmt = $pdo->prepare($sql);
            $stmtCheck = $pdo->prepare("SELECT ID FROM marcas WHERE Nombre = :nombre LIMIT 1");

            $insertadas = 0;
            foreach ($marcas as $item) {
                $nombre = strtoupper(trim($item['nombre'] ?? ''));
                if (empty($nombre)) {
                    continue; // Omite vacíos por seguridad
                }

                // Verificar si ya existe en la base de datos antes de insertar
                $stmtCheck->execute([':nombre' => $nombre]);
                if ($stmtCheck->fetch()) {
                    $pdo->rollBack();
                    JsonResponse::error("La marca '$nombre' ya se encuentra registrada en el sistema.");
                }

                $stmt->execute([
                    ':nombre'         => $nombre,
                    ':registrado_por' => $usuarioId
                ]);
                
                $nuevoId = $pdo->lastInsertId();
                $insertadas++;

                // Registro centralizado por cada elemento insertado masivamente
                RegistrarBitacoraAccion(
                    $usuarioId,
                    $sesionId,
                    'MARCAS',
                    'CREAR_MASIVO',
                    $nuevoId,
                    "Se registró masivamente la marca: {$nombre}",
                    null,
                    ['nombre' => $nombre, 'registrado_por' => $usuarioId]
                );
            }

            if ($insertadas === 0) {
                $pdo->rollBack();
                JsonResponse::error('No se pudo registrar ninguna marca porque los nombres venían vacíos.');
            }

            $pdo->commit();

            JsonResponse::success("Se registraron $insertadas marcas exitosamente.", [
                'total' => $insertadas
            ], 201);
        }

        // --- FLUJO C: CREACIÓN DE UNA ÚNICA MARCA ---
        $nombre = strtoupper(trim($datos['nombre'] ?? ''));

        if (empty($nombre)) {
            JsonResponse::error('El nombre de la marca es obligatorio.');
        }

        // Validar previamente si ya existe para evitar errores de excepción
        $stmtCheck = $pdo->prepare("SELECT ID FROM marcas WHERE Nombre = :nombre LIMIT 1");
        $stmtCheck->execute([':nombre' => $nombre]);
        if ($stmtCheck->fetch()) {
            JsonResponse::error('La marca ingresada ya se encuentra registrada en el sistema.');
        }

        $sql = "INSERT INTO marcas (Nombre, Registrado_Por, Habilitado) VALUES (:nombre, :registrado_por, 1)";
        $stmt = $pdo->prepare($sql);
        $paramsInsert = [
            ':nombre'         => $nombre,
            ':registrado_por' => $usuarioId
        ];
        $stmt->execute($paramsInsert);

        $nuevoId = $pdo->lastInsertId();

        // Registro centralizado de bitácora y auditoría
        RegistrarBitacoraAccion(
            $usuarioId,
            $sesionId,
            'MARCAS',
            'CREAR',
            $nuevoId,
            "Se registró la marca: {$nombre} (ID: {$nuevoId})",
            null,
            $paramsInsert
        );

        JsonResponse::success('Marca registrada exitosamente.', [
            'id'     => $nuevoId,
            'nombre' => $nombre
        ], 201);

    } catch (PDOException $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }

        if ($e->getCode() == '23000') {
            $errorMsg = $e->getMessage();
            if (strpos($errorMsg, 'uk_nombre_marca') !== false || strpos($errorMsg, 'Nombre') !== false) {
                JsonResponse::error('La marca ingresada ya se encuentra registrada en el sistema.');
            }
            JsonResponse::error('Ya existe un registro duplicado en la base de datos.');
        }

        error_log("Error de BD al gestionar marca: " . $e->getMessage());
        JsonResponse::error('Error de BD: ' . $e->getMessage(), null, 500);

    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al procesar marca: " . $e->getMessage());
        JsonResponse::error($e->getMessage() ?: 'Ocurrió un error inesperado en el servidor.', null, 500);
    }
}

function Obtener_Marcas_Paginadas(array $params = []): void
{
    try {
        // 1. Unificar filtros si vienen anidados en `filtros` o planos
        if (isset($params['filtros']) && is_array($params['filtros'])) {
            $params = array_merge($params, $params['filtros']);
        }

        // 2. Condiciones SQL adicionales (solo columnas reales de `marcas`)
        $condicionesExtra = [];
        $estadoVal = $params['Habilitado'] ?? $params['habilitado'] ?? null;

        if ($estadoVal !== null && $estadoVal !== '') {
            $estadoInt = (int) $estadoVal;
            if ($estadoInt === 0 || $estadoInt === 1) {
                $condicionesExtra[] = "Habilitado = {$estadoInt}";
            }
        }
        unset($params['Habilitado'], $params['habilitado']);

        $customWhereSQL = "";
        if (!empty($condicionesExtra)) {
            $customWhereSQL = implode(" AND ", $condicionesExtra);
            $params['custom_where'] = empty($params['custom_where'])
                ? $customWhereSQL
                : "({$params['custom_where']}) AND ({$customWhereSQL})";
        }

        // 3. Whitelists basadas en `CREATE TABLE marcas`
        $configuracionSeguridad = [
            'columnas_busqueda' => [
                'Nombre'
            ],
            'filtros_permitidos' => [],
            'columnas_orden' => [
                'ID',
                'Nombre',
                'Habilitado',
                'Fecha_Registro',
                'Registrado_Por',
                'Ultima_Actualizacion',
                'Modificado_Por'
            ]
        ];

        $resultado = PaginacionService::obtenerPaginados('marcas', $params, $configuracionSeguridad);

        if (empty($resultado['exito'])) {
            JsonResponse::error("Ocurrió un error al consultar las marcas", null, 500);
            return;
        }

        // Obtener conexión PDO usando Conexion() o $GLOBALS['pdo']
        $conexionDb = null;
        if (function_exists('Conexion')) {
            $conexionDb = Conexion();
        } elseif (isset($GLOBALS['pdo']) && $GLOBALS['pdo'] instanceof PDO) {
            $conexionDb = $GLOBALS['pdo'];
        }

        $datos = is_array($resultado['datos'] ?? null) ? $resultado['datos'] : [];

        // 4. Enriquecer marcas de la página actual con conteo de productos (ID_Marca) y nombres de usuarios
        $productosPorMarca = [];
        $usuariosPorId = [];

        if (!empty($datos) && $conexionDb instanceof PDO) {
            $idsPagina = array_values(array_unique(array_filter(array_map(static function ($marca) {
                return (int) ($marca['ID'] ?? $marca['id'] ?? 0);
            }, $datos), static function ($id) {
                return $id > 0;
            })));

            if (!empty($idsPagina)) {
                try {
                    $placeholdersProd = implode(',', array_fill(0, count($idsPagina), '?'));
                    $sqlProductos = "SELECT ID_Marca, COUNT(*) AS total
                                     FROM productos
                                     WHERE ID_Marca IN ({$placeholdersProd})
                                     GROUP BY ID_Marca";
                    $stmtProd = $conexionDb->prepare($sqlProductos);
                    $stmtProd->execute($idsPagina);

                    foreach ($stmtProd->fetchAll(PDO::FETCH_ASSOC) as $filaProd) {
                        $idMarcaRef = (int) ($filaProd['ID_Marca'] ?? 0);
                        if ($idMarcaRef > 0) {
                            $productosPorMarca[$idMarcaRef] = (int) ($filaProd['total'] ?? 0);
                        }
                    }
                } catch (Throwable $exProd) {
                    error_log("Aviso al consultar productos por marca: " . $exProd->getMessage());
                }
            }

            $idsUsuarios = [];
            foreach ($datos as $marca) {
                $regPor = (int) ($marca['Registrado_Por'] ?? $marca['registrado_por'] ?? 0);
                $modPor = (int) ($marca['Modificado_Por'] ?? $marca['modificado_por'] ?? 0);
                if ($regPor > 0) {
                    $idsUsuarios[] = $regPor;
                }
                if ($modPor > 0) {
                    $idsUsuarios[] = $modPor;
                }
            }
            $idsUsuarios = array_values(array_unique($idsUsuarios));

            if (!empty($idsUsuarios)) {
                try {
                    $placeholdersUsers = implode(',', array_fill(0, count($idsUsuarios), '?'));
                    $sqlUsuarios = "SELECT ID, nombre_usuario
                                    FROM usuarios
                                    WHERE ID IN ({$placeholdersUsers})";
                    $stmtUsers = $conexionDb->prepare($sqlUsuarios);
                    $stmtUsers->execute($idsUsuarios);

                    foreach ($stmtUsers->fetchAll(PDO::FETCH_ASSOC) as $u) {
                        $usuariosPorId[(int) $u['ID']] = (string) ($u['nombre_usuario'] ?? '');
                    }
                } catch (Throwable $exUsers) {
                    error_log("Aviso al consultar usuarios de auditoría en marcas: " . $exUsers->getMessage());
                }
            }
        }

        foreach ($datos as &$marca) {
            $idMarca = (int) ($marca['ID'] ?? $marca['id'] ?? 0);
            $regPor  = (int) ($marca['Registrado_Por'] ?? $marca['registrado_por'] ?? 0);
            $modPor  = (int) ($marca['Modificado_Por'] ?? $marca['modificado_por'] ?? 0);

            $marca['ID']                      = $idMarca;
            $marca['Nombre']                  = (string) ($marca['Nombre'] ?? '');
            $marca['Habilitado']              = (int) ($marca['Habilitado'] ?? 0);
            $marca['Registrado_Por']          = $regPor > 0 ? $regPor : null;
            $marca['Modificado_Por']          = $modPor > 0 ? $modPor : null;
            $marca['Fecha_Registro']          = $marca['Fecha_Registro'] ?? null;
            $marca['Ultima_Actualizacion']    = $marca['Ultima_Actualizacion'] ?? null;
            $marca['total_productos']         = $productosPorMarca[$idMarca] ?? 0;
            $marca['creado_por_usuario']      = $regPor > 0 ? ($usuariosPorId[$regPor] ?? null) : null;
            $marca['actualizado_por_usuario'] = $modPor > 0 ? ($usuariosPorId[$modPor] ?? null) : null;
        }
        unset($marca);

        // 5. Obtener todos los IDs filtrados respetando búsqueda y orden
        $todosLosIds = [];
        try {
            if ($conexionDb instanceof PDO) {
                $sqlTodosIds = "SELECT ID FROM marcas";
                $whereParts = [];
                $bindIds = [];

                if (!empty($customWhereSQL)) {
                    $whereParts[] = $customWhereSQL;
                }

                $terminoBusqueda = trim((string) ($params['buscar'] ?? $params['search'] ?? ''));
                if ($terminoBusqueda !== '') {
                    $whereParts[] = "Nombre LIKE ?";
                    $bindIds[] = '%' . $terminoBusqueda . '%';
                }

                if (!empty($whereParts)) {
                    $sqlTodosIds .= " WHERE " . implode(" AND ", $whereParts);
                }

                $columnaOrden = (string) ($params['ordenar_por'] ?? $params['columna'] ?? 'ID');
                $direccionOrden = strtoupper(trim((string) ($params['direccion'] ?? 'DESC')));

                if (
                    in_array($columnaOrden, $configuracionSeguridad['columnas_orden'], true) &&
                    in_array($direccionOrden, ['ASC', 'DESC'], true)
                ) {
                    $sqlTodosIds .= " ORDER BY {$columnaOrden} {$direccionOrden}";
                } else {
                    $sqlTodosIds .= " ORDER BY ID DESC";
                }

                $stmtIds = $conexionDb->prepare($sqlTodosIds);
                $stmtIds->execute($bindIds);
                $todosLosIds = array_map('strval', $stmtIds->fetchAll(PDO::FETCH_COLUMN));
            }
        } catch (Throwable $exQuery) {
            error_log("Aviso al consultar todos los IDs globales de marcas: " . $exQuery->getMessage());
        }

        if (empty($todosLosIds) && !empty($datos)) {
            $todosLosIds = array_map(static function ($row) {
                return (string) ($row['ID'] ?? $row['id'] ?? '');
            }, $datos);
        }

        JsonResponse::success("Marcas obtenidas correctamente", [
            'datos'         => $datos,
            'paginacion'    => $resultado['paginacion'],
            'todos_los_ids' => $todosLosIds,
            'params'        => $params
        ]);
    } catch (Throwable $e) {
        error_log("Error en Obtener_Marcas_Paginadas: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener las marcas", $e->getMessage(), 500);
    }
}

function Obtener_Informacion_Marca(array $params = []): void {
    try {
        $idMarca = (int) $params['marca_id'];

        if ($idMarca <= 0) {
            JsonResponse::error("ID de marca no válido", null, 400);
            return;
        }

        $sql = "SELECT
                    ID,
                    Nombre,
                    Habilitado,
                    Fecha_Registro,
                    Registrado_Por,
                    Ultima_Actualizacion,
                    Modificado_Por
                FROM marcas
                WHERE ID = ?
                LIMIT 1";

        $filas = Consultar_PDO($sql, [$idMarca]);
        $marca = $filas[0] ?? null;

        if (!$marca) {
            JsonResponse::error("Marca no encontrada", null, 404);
            return;
        }

        $marca['ID'] = (int)$marca['ID'];
        $marca['Habilitado'] = (int)$marca['Habilitado'];

        JsonResponse::success("Información de la marca obtenida correctamente", $marca);

    } catch (Throwable $e) {
        error_log("Error en Obtener_Marca: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener la información de la marca", $e->getMessage(), 500);
    }
}


function Editar_Marca(array $datos): void {
    try {
        // 1. Asegurar que la sesión esté iniciada
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 2. Obtener la instancia única de PDO mediante la función Conexion()
        $pdo = Conexion();

        // 3. Validar sesión de usuario activa y obtener su ID y Sesión ID de forma segura
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        $sesionId  = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa. Por favor, inicia sesión nuevamente.', null, 401);
            return;
        }

        // 4. Validar permisos usando la función TienePermiso()
        if (!TienePermiso($pdo, 'editar_marcas')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Validar y normalizar datos de entrada
        $idMarca = !empty($datos['marca_id'])
            ? intval($datos['marca_id'])
            : (!empty($datos['id_marca'])
                ? intval($datos['id_marca'])
                : (!empty($datos['ID']) ? intval($datos['ID']) : intval($datos['id'] ?? 0)));

        $nombreMarca = trim((string)($datos['Nombre'] ?? ($datos['nombre'] ?? ($datos['nombre_marca'] ?? ''))));

        if ($idMarca <= 0) {
            JsonResponse::error('El ID de la marca a editar no es válido.');
            return;
        }

        if ($nombreMarca === '') {
            JsonResponse::error('El nombre de la marca es obligatorio.');
            return;
        }

        if (mb_strlen($nombreMarca, 'UTF-8') > 150) {
            JsonResponse::error('El nombre de la marca no puede exceder los 150 caracteres.');
            return;
        }

        // 6. Obtener datos anteriores para la auditoría comparativa
        $stmtAnt = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id LIMIT 1");
        $stmtAnt->execute([':id' => $idMarca]);
        $valorAnterior = $stmtAnt->fetch(PDO::FETCH_ASSOC);

        if (!$valorAnterior) {
            JsonResponse::error('La marca que intentas editar no existe.', null, 404);
            return;
        }

        // 7. Validar si el nuevo nombre ya pertenece a OTRA marca diferente
        $stmtCheck = $pdo->prepare("SELECT ID FROM marcas WHERE Nombre = :nombre AND ID != :id LIMIT 1");
        $stmtCheck->execute([
            ':nombre' => $nombreMarca,
            ':id'     => $idMarca
        ]);
        if ($stmtCheck->fetch()) {
            JsonResponse::error('Ya existe otra marca con este nombre.', null, 409);
            return;
        }

        // 8. Iniciar transacción y actualizar la marca
        $pdo->beginTransaction();

        $sqlMarca = "UPDATE marcas SET
                        Nombre = :nombre,
                        Modificado_Por = :modificado_por,
                        Ultima_Actualizacion = NOW()
                     WHERE ID = :id";

        $stmtMarca = $pdo->prepare($sqlMarca);
        $stmtMarca->execute([
            ':nombre'         => $nombreMarca,
            ':modificado_por' => $usuarioId,
            ':id'             => $idMarca
        ]);

        // 9. Registrar en bitácora y auditoría
        RegistrarBitacoraAccion(
            $usuarioId,
            $sesionId,
            'MARCAS',
            'EDITAR',
            $idMarca,
            "Actualización de la marca '{$nombreMarca}'.",
            $valorAnterior,
            ['nombre' => $nombreMarca]
        );

        $pdo->commit();

        JsonResponse::success('Marca actualizada exitosamente.', [
            'id'     => $idMarca,
            'ID'     => $idMarca,
            'nombre' => $nombreMarca,
            'Nombre' => $nombreMarca
        ]);

    } catch (PDOException $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }

        // Manejo de índices únicos violados (ej. uk_nombre_marca)
        if ($e->getCode() == '23000') {
            $errorMsg = $e->getMessage();
            if (strpos($errorMsg, 'uk_nombre_marca') !== false || stripos($errorMsg, 'Nombre') !== false) {
                JsonResponse::error('Ya existe otra marca con este nombre.', null, 409);
                return;
            }
            JsonResponse::error('Ya existe un registro duplicado en la base de datos.', null, 409);
            return;
        }

        error_log("Error de BD al editar marca: " . $e->getMessage());
        JsonResponse::error('Error de BD: ' . $e->getMessage(), null, 500);

    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al editar marca: " . $e->getMessage());
        JsonResponse::error($e->getMessage() ?: 'Ocurrió un error inesperado en el servidor.', null, 500);
    }
}

function Eliminar_Marca(array $params = []): void {
    try {
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        $pdo = function_exists('Conexion') ? Conexion() : null;

        $usuarioId = $_SESSION['usuario']['id']
            ?? $_SESSION['usuario_id']
            ?? $_SESSION['id_usuario']
            ?? $_SESSION['ID']
            ?? null;
        $sesionId  = $_SESSION['sesion_id']
            ?? $_SESSION['usuario']['sesion_id']
            ?? $_SESSION['id_sesion']
            ?? null;

        if (empty($usuarioId)) {
            JsonResponse::error("No hay una sesión activa. Por favor, inicia sesión nuevamente.", null, 401);
            return;
        }

        if (function_exists('TienePermiso') && !TienePermiso($pdo, 'eliminar_marcas')) {
            JsonResponse::error("No cuentas con los permisos necesarios para eliminar marcas.", "Permiso denegado", 403);
            return;
        }

        if (isset($params['datos']) && is_array($params['datos'])) {
            $params = array_merge($params, $params['datos']);
        }

        $idRaw = $params['id'] ?? $params['ID'] ?? $params['marca_id'] ?? $params['id_marca'] ?? null;
        $id = (int)$idRaw;

        if ($id <= 0) {
            JsonResponse::error("El ID de la marca es obligatorio", "ID no proporcionado", 400);
            return;
        }

        // Verificar si la marca existe
        $sqlVerificar = "SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id LIMIT 1";
        $resultado = Consultar_PDO($sqlVerificar, ['id' => $id]);
        $marca = (!empty($resultado) && is_array($resultado)) ? $resultado[0] : null;

        if (!$marca) {
            JsonResponse::error("La marca solicitada no existe", "Registro no encontrado", 404);
            return;
        }

        $nombreMarca = $marca['Nombre'] ?? 'Desconocida';

        // Validar que no tenga productos asociados (activos o registrados con marca_id)
        $sqlProductos = "SELECT COUNT(*) AS total FROM productos WHERE marca_id = :id";
        $resProductos = Consultar_PDO($sqlProductos, ['id' => $id]);
        $totalProductos = (!empty($resProductos) && isset($resProductos[0]['total']))
            ? (int)$resProductos[0]['total']
            : 0;

        if ($totalProductos > 0) {
            JsonResponse::error(
                "No se puede eliminar la marca '{$nombreMarca}' porque tiene {$totalProductos} producto(s) asociado(s).",
                "Marca en uso",
                409
            );
            return;
        }

        // Borrado lógico (importante porque fk_productos_marcas tiene ON DELETE CASCADE)
        $sqlEliminar = "UPDATE marcas
                        SET Habilitado = 0,
                            Modificado_Por = :modificado_por,
                            Ultima_Actualizacion = NOW()
                        WHERE ID = :id";

        Consultar_PDO($sqlEliminar, [
            'id'             => $id,
            'modificado_por' => $usuarioId
        ]);

        if (function_exists('RegistrarBitacoraAccion')) {
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'MARCAS',
                'ELIMINAR',
                $id,
                "Desactivación/eliminación lógica de la marca '{$nombreMarca}'.",
                $marca,
                ['id' => $id, 'nombre' => $nombreMarca, 'Habilitado' => 0]
            );
        }

        JsonResponse::success("Marca eliminada correctamente", [
            'id' => $id
        ]);

    } catch (Throwable $e) {
        error_log("Error crítico al eliminar la marca: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al intentar eliminar la marca", $e->getMessage(), 500);
    }
}

function Habilitar_Marca(array $params = []): void {
    try {
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        $pdo = function_exists('Conexion') ? Conexion() : null;

        $usuarioId = $_SESSION['usuario']['id']
            ?? $_SESSION['usuario_id']
            ?? $_SESSION['id_usuario']
            ?? $_SESSION['ID']
            ?? null;
        $sesionId  = $_SESSION['sesion_id']
            ?? $_SESSION['usuario']['sesion_id']
            ?? $_SESSION['id_sesion']
            ?? null;

        if (empty($usuarioId)) {
            JsonResponse::error("No hay una sesión activa. Por favor, inicia sesión nuevamente.", null, 401);
            return;
        }

        if (function_exists('TienePermiso') && !TienePermiso($pdo, 'editar_marcas')) {
            JsonResponse::error("No cuentas con los permisos necesarios para habilitar marcas.", "Permiso denegado", 403);
            return;
        }

        if (isset($params['datos']) && is_array($params['datos'])) {
            $params = array_merge($params, $params['datos']);
        }

        $idRaw = $params['id'] ?? $params['ID'] ?? $params['marca_id'] ?? $params['id_marca'] ?? null;
        $id = (int)$idRaw;

        if ($id <= 0) {
            JsonResponse::error("El ID de la marca es obligatorio", "ID no proporcionado", 400);
            return;
        }

        // Verificar si la marca existe
        $sqlVerificar = "SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id LIMIT 1";
        $resultado = Consultar_PDO($sqlVerificar, ['id' => $id]);
        $marca = (!empty($resultado) && is_array($resultado)) ? $resultado[0] : null;

        if (!$marca) {
            JsonResponse::error("La marca solicitada no existe", "Registro no encontrado", 404);
            return;
        }

        $nombreMarca = $marca['Nombre'] ?? 'Desconocida';

        // Evitar actualización innecesaria si ya está habilitada
        if ((int)$marca['Habilitado'] === 1) {
            JsonResponse::success("La marca ya se encuentra habilitada", [
                'id' => $id
            ]);
            return;
        }

        // Reactivar marca (Habilitado = 1)
        $sqlHabilitar = "UPDATE marcas
                         SET Habilitado = 1,
                             Modificado_Por = :modificado_por,
                             Ultima_Actualizacion = NOW()
                         WHERE ID = :id";

        Consultar_PDO($sqlHabilitar, [
            'id'             => $id,
            'modificado_por' => $usuarioId
        ]);

        if (function_exists('RegistrarBitacoraAccion')) {
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'MARCAS',
                'HABILITAR',
                $id,
                "Habilitación de la marca '{$nombreMarca}'.",
                $marca,
                ['id' => $id, 'nombre' => $nombreMarca, 'Habilitado' => 1]
            );
        }

        JsonResponse::success("Marca habilitada correctamente", [
            'id' => $id
        ]);

    } catch (Throwable $e) {
        error_log("Error crítico al habilitar la marca: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al intentar habilitar la marca", $e->getMessage(), 500);
    }
}

function Habilitar_Masivo_Marcas(array $datosCrudos): void {
    try {
        // 1. Asegurar sesión activa
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        // 2. Obtener PDO
        $pdo = Conexion();

        // 3. Validar sesión e ID de usuario
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa para realizar esta acción.', null, 401);
            return;
        }

        // 4. Validar permiso estrictamente para edición/habilitación
        if (!TienePermiso($pdo, 'editar_marcas')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Obtener los IDs enviados (soporta JSON body, POST clásico o envío individual 'id')
        $ids = $datosCrudos['ids'] ?? ($_POST['ids'] ?? []);
        if (empty($ids) && isset($datosCrudos['id'])) {
            $ids = [$datosCrudos['id']];
        }

        if (is_string($ids)) {
            $ids = json_decode($ids, true) ?? [];
        }

        if (empty($ids) || !is_array($ids)) {
            JsonResponse::error('No se han proporcionado marcas válidas para habilitar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $pdo->beginTransaction();

        $stmtVerificar = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id LIMIT 1");
        $stmtHabilitar = $pdo->prepare("UPDATE marcas SET Habilitado = 1, Ultima_Actualizacion = NOW(), Modificado_Por = :modificado_por WHERE ID = :id");

        foreach ($ids as $id) {
            $idInt = (int)$id;

            if ($idInt <= 0) {
                continue;
            }

            // Verificar si existe la marca
            $stmtVerificar->execute([':id' => $idInt]);
            $marca = $stmtVerificar->fetch(PDO::FETCH_ASSOC);

            if (!$marca) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => "Marca ID: $idInt",
                    "reason" => "La marca solicitada no existe."
                ];
                continue;
            }

            // Validar si ya se encuentra habilitada
            if ((int)$marca['Habilitado'] === 1) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $marca['Nombre'] ?? 'Desconocida',
                    "reason" => "La marca ya se encuentra habilitada."
                ];
                continue;
            }

            $nombreMarca = $marca['Nombre'] ?? 'Desconocida';

            // Ejecutar la activación lógica (Habilitado = 1)
            $stmtHabilitar->execute([
                ':modificado_por' => $usuarioId,
                ':id'             => $idInt
            ]);

            // Registrar en la bitácora de auditoría
            if (function_exists('RegistrarBitacoraAccion')) {
                RegistrarBitacoraAccion(
                    $usuarioId,
                    $sesionId,
                    'MARCAS',
                    'HABILITAR',
                    $idInt,
                    "Habilitación de la marca '{$nombreMarca}'.",
                    $marca,
                    ['id' => $idInt, 'nombre' => $nombreMarca, 'Habilitado' => 1]
                );
            }

            $processed[] = [
                "id"     => $idInt,
                "nombre" => $nombreMarca
            ];
        }

        $pdo->commit();

        $totalProcesados = count($processed);
        $totalFallidos = count($failed);
        $totalGeneral = $totalProcesados + $totalFallidos;

        $dataRespuesta = [
            "stats" => [
                "total"   => $totalGeneral,
                "success" => $totalProcesados,
                "error"   => $totalFallidos
            ],
            "results" => [
                "processed" => $processed,
                "failed"    => $failed
            ]
        ];

        JsonResponse::success("Proceso de habilitación completado.", $dataRespuesta, 200);

    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al habilitar marcas: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la habilitación: ' . strtolower($e->getMessage()), null, 500);
    }
}


function Deshabilitar_Masivo_Marcas(array $datosCrudos): void {
    try {
        // 1. Asegurar sesión activa
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        // 2. Obtener PDO
        $pdo = Conexion();

        // 3. Validar sesión e ID de usuario
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa para realizar esta acción.', null, 401);
            return;
        }

        // 4. Validar permiso estrictamente para eliminación/deshabilitación
        if (!TienePermiso($pdo, 'eliminar_marcas')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Obtener los IDs enviados (soporta JSON body, POST clásico o envío individual 'id')
        $ids = $datosCrudos['ids'] ?? ($_POST['ids'] ?? []);
        if (empty($ids) && isset($datosCrudos['id'])) {
            $ids = [$datosCrudos['id']];
        }

        if (is_string($ids)) {
            $ids = json_decode($ids, true) ?? [];
        }

        if (empty($ids) || !is_array($ids)) {
            JsonResponse::error('No se han proporcionado marcas válidas para deshabilitar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $pdo->beginTransaction();

        $stmtVerificar = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM marcas WHERE ID = :id LIMIT 1");
        $stmtVerificarProductos = $pdo->prepare("SELECT COUNT(*) AS total FROM productos WHERE marca_id = :id_marca");
        $stmtDeshabilitar = $pdo->prepare("UPDATE marcas SET Habilitado = 0, Ultima_Actualizacion = NOW(), Modificado_Por = :modificado_por WHERE ID = :id");

        foreach ($ids as $id) {
            $idInt = (int)$id;

            if ($idInt <= 0) {
                continue;
            }

            // Verificar si existe la marca
            $stmtVerificar->execute([':id' => $idInt]);
            $marca = $stmtVerificar->fetch(PDO::FETCH_ASSOC);

            if (!$marca) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => "Marca ID: $idInt",
                    "reason" => "La marca solicitada no existe."
                ];
                continue;
            }

            // Validar si ya se encuentra deshabilitada
            if ((int)$marca['Habilitado'] === 0) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $marca['Nombre'] ?? 'Desconocida',
                    "reason" => "La marca ya se encuentra deshabilitada."
                ];
                continue;
            }

            // REGLA DE NEGOCIO: Validar si tiene productos asociados en la tabla 'productos'
            $stmtVerificarProductos->execute([':id_marca' => $idInt]);
            $resultadoProd = $stmtVerificarProductos->fetch(PDO::FETCH_ASSOC);
            $totalProductos = intval($resultadoProd['total'] ?? 0);

            if ($totalProductos > 0) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $marca['Nombre'] ?? 'Desconocida',
                    "reason" => "No se puede deshabilitar porque tiene {$totalProductos} producto(s) asociado(s)."
                ];
                continue;
            }

            $nombreMarca = $marca['Nombre'] ?? 'Desconocida';

            // Ejecutar la desactivación lógica (Habilitado = 0)
            $stmtDeshabilitar->execute([
                ':modificado_por' => $usuarioId,
                ':id'             => $idInt
            ]);

            // Registrar en la bitácora de auditoría
            if (function_exists('RegistrarBitacoraAccion')) {
                RegistrarBitacoraAccion(
                    $usuarioId,
                    $sesionId,
                    'MARCAS',
                    'DESHABILITAR',
                    $idInt,
                    "Deshabilitación de la marca '{$nombreMarca}'.",
                    $marca,
                    ['id' => $idInt, 'nombre' => $nombreMarca, 'Habilitado' => 0]
                );
            }

            $processed[] = [
                "id"     => $idInt,
                "nombre" => $nombreMarca
            ];
        }

        $pdo->commit();

        $totalProcesados = count($processed);
        $totalFallidos = count($failed);
        $totalGeneral = $totalProcesados + $totalFallidos;

        $dataRespuesta = [
            "stats" => [
                "total"   => $totalGeneral,
                "success" => $totalProcesados,
                "error"   => $totalFallidos
            ],
            "results" => [
                "processed" => $processed,
                "failed"    => $failed
            ]
        ];

        JsonResponse::success("Proceso de deshabilitación completado.", $dataRespuesta, 200);

    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al deshabilitar marcas: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la deshabilitación: ' . strtolower($e->getMessage()), null, 500);
    }
}

function Exportar_Marcas($datos)
{
    $formato   = $datos['formato'] ?? 'csv';
    $seleccion = $datos['seleccion'] ?? [];

    $sql = "SELECT
                m.ID,
                m.Nombre,
                m.Habilitado,
                m.Fecha_Registro,
                ur.nombre_usuario AS Registrado_Por,
                m.Ultima_Actualizacion,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', um.nombre, um.apellido_paterno, um.apellido_materno)), ''),
                    um.nombre_usuario,
                    CAST(m.Modificado_Por AS CHAR),
                    ''
                ) AS Modificado_Por
            FROM marcas m
            LEFT JOIN usuarios ur ON ur.ID = m.Registrado_Por
            LEFT JOIN usuarios um ON um.ID = m.Modificado_Por";

    $params = [];

    // Solo agregamos la cláusula WHERE y el filtro si realmente hay IDs seleccionados
    if (!empty($seleccion) && is_array($seleccion)) {
        $idsLimpios = array_filter(array_map('intval', $seleccion));

        if (!empty($idsLimpios)) {
            $placeholders = implode(',', array_fill(0, count($idsLimpios), '?'));
            $sql .= " WHERE m.ID IN ({$placeholders})";
            $params = $idsLimpios;
        }
    }

    $sql .= " ORDER BY m.ID DESC";

    EjecutarExportacion(
        $formato,
        $sql,
        $params,
        'Listado de Marcas',
        'marcas_reporte'
    );
}

function Importar_Marcas(array $datosCrudos = []): void {
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        $pdo = Conexion();

        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa para realizar esta acción.', null, 401);
            return;
        }

        if (!TienePermiso($pdo, 'crear_marcas')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        $archivosFiles = $datosCrudos['archivos'] ?? ($_FILES ?? []);
        $archivosAProcesar = [];

        foreach ($archivosFiles as $fileData) {
            if (is_array($fileData) && isset($fileData['name'])) {
                if (!is_array($fileData['name'])) {
                    if ($fileData['error'] === UPLOAD_ERR_OK) {
                        $archivosAProcesar[] = $fileData;
                    }
                } else {
                    foreach ($fileData['name'] as $idx => $name) {
                        if ($fileData['error'][$idx] === UPLOAD_ERR_OK) {
                            $archivosAProcesar[] = [
                                'name'     => $fileData['name'][$idx],
                                'type'     => $fileData['type'][$idx],
                                'tmp_name' => $fileData['tmp_name'][$idx],
                                'error'    => $fileData['error'][$idx],
                                'size'     => $fileData['size'][$idx]
                            ];
                        }
                    }
                }
            }
        }

        if (empty($archivosAProcesar)) {
            JsonResponse::error('No se ha recibido ningún archivo válido para procesar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $marcasProcesadasEnLote = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM marcas WHERE UPPER(TRIM(Nombre)) = UPPER(TRIM(:nombre))");
        $stmtInsert = $pdo->prepare("
            INSERT INTO marcas (
                Nombre,
                Habilitado,
                Fecha_Registro,
                Registrado_Por,
                Ultima_Actualizacion,
                Modificado_Por
            ) VALUES (
                :nombre,
                1,
                NOW(),
                :registrado_por,
                NOW(),
                :modificado_por
            )
        ");

        foreach ($archivosAProcesar as $archivo) {
            $nombreOriginal = $archivo['name'];
            $tmpPath = $archivo['tmp_name'];
            $extension = strtolower(pathinfo($nombreOriginal, PATHINFO_EXTENSION));

            if (!in_array($extension, ['xlsx', 'xls', 'csv'], true)) {
                $failed[] = [
                    "id"     => $nombreOriginal,
                    "nombre" => mb_strtoupper($nombreOriginal, 'UTF-8'),
                    "reason" => "El formato del archivo (.$extension) no está permitido para importación masiva."
                ];
                continue;
            }

            $pdo->beginTransaction();
            try {
                $filasDatos = [];

                if ($extension === 'csv') {
                    if (($gestor = fopen($tmpPath, "r")) !== false) {
                        $filaNum = 0;
                        while (($datosFila = fgetcsv($gestor, 2000, ",")) !== false) {
                            $filaNum++;
                            if ($filaNum <= 2) continue;
                            if (empty(array_filter($datosFila, fn($v) => trim((string)$v) !== ''))) continue;
                            $filasDatos[] = [
                                'fila' => $filaNum,
                                'cols' => $datosFila
                            ];
                        }
                        fclose($gestor);
                    }
                } else {
                    if (!class_exists('\PhpOffice\PhpSpreadsheet\IOFactory')) {
                        throw new Exception("La librería phpspreadsheet no está disponible en el servidor.");
                    }
                    $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($tmpPath);
                    $sheet = $spreadsheet->getSheetByName('Plantilla Importación')
                        ?? (($spreadsheet->getSheetCount() > 1) ? $spreadsheet->getSheet(1) : $spreadsheet->getActiveSheet());
                    $filasTotales = $sheet->toArray();

                    foreach ($filasTotales as $idx => $datosFila) {
                        $filaReal = $idx + 1;
                        if ($filaReal <= 2) continue;
                        if (empty(array_filter($datosFila, fn($v) => trim((string)$v) !== ''))) continue;
                        $filasDatos[] = [
                            'fila' => $filaReal,
                            'cols' => $datosFila
                        ];
                    }
                }

                foreach ($filasDatos as $item) {
                    $filaReal = $item['fila'];
                    $fila     = $item['cols'];

                    $nombre = mb_strtoupper(trim((string)($fila[0] ?? '')), 'UTF-8');

                    if ($nombre === '') {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => "MARCA EN FILA #" . $filaReal,
                            "reason" => "El registro carece del nombre obligatorio de la marca."
                        ];
                        continue;
                    }

                    if (mb_strlen($nombre, 'UTF-8') > 150) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => $nombre,
                            "reason" => "El nombre de la marca excede los 150 caracteres permitidos."
                        ];
                        continue;
                    }

                    if (isset($marcasProcesadasEnLote[$nombre])) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => $nombre,
                            "reason" => "Marca repetida en la importación (ya procesada en fila #" . $marcasProcesadasEnLote[$nombre] . ")."
                        ];
                        continue;
                    }

                    $stmtCheck->execute([':nombre' => $nombre]);
                    if ((int)$stmtCheck->fetchColumn() > 0) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => $nombre,
                            "reason" => "Ya existe una marca registrada con el mismo nombre."
                        ];
                        continue;
                    }

                    $stmtInsert->execute([
                        ':nombre'         => $nombre,
                        ':registrado_por' => $usuarioId,
                        ':modificado_por' => $usuarioId
                    ]);

                    $nuevaMarcaId = (int)$pdo->lastInsertId();
                    $marcasProcesadasEnLote[$nombre] = $filaReal;

                    $processed[] = [
                        "id"     => $nuevaMarcaId,
                        "codigo" => "MRC-" . $nuevaMarcaId,
                        "nombre" => $nombre
                    ];
                }

                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                $failed[] = [
                    "id"     => $nombreOriginal,
                    "nombre" => mb_strtoupper("archivo: $nombreOriginal", 'UTF-8'),
                    "reason" => strtolower($ex->getMessage())
                ];
            }
        }

        if (function_exists('RegistrarBitacoraAccion')) {
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'MARCAS',
                'IMPORTAR_MASIVO',
                null,
                "Proceso de importación masiva de marcas completado.",
                null,
                ['processed' => count($processed), 'failed' => count($failed)]
            );
        }

        $totalProcesados = count($processed);
        $totalFallidos = count($failed);
        $totalGeneral = $totalProcesados + $totalFallidos;

        JsonResponse::success("Marcas importadas correctamente.", [
            "stats" => [
                "total"   => $totalGeneral,
                "success" => $totalProcesados,
                "error"   => $totalFallidos
            ],
            "results" => [
                "processed" => $processed,
                "failed"    => $failed
            ]
        ], 200);
    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al importar marcas masivas: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la importación masiva: ' . strtolower($e->getMessage()), null, 500);
    }
}