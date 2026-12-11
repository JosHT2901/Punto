<?php

function Obtener_Categorias(): array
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
                FROM categorias 
                WHERE Habilitado = 1
                ORDER BY Nombre ASC";

        $categorias = Consultar_PDO($sql);

        return is_array($categorias) ? $categorias : [];
    } catch (Throwable $e) {
        error_log("Error crítico al obtener categorías: " . $e->getMessage());
        return [];
    }
}
function Gestionar_Categorias(array $datos): void
{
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

        // 4. Determinar el tipo de operación recibida ('crear' o 'editar')
        $tipo = trim($datos['tipo'] ?? 'crear');

        // 5. Validar permisos usando la función TienePermiso()
        $permisoRequerido = ($tipo === 'editar') ? 'editar_categorias' : 'crear_categorias';

        if (!TienePermiso($pdo, $permisoRequerido)) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        $nombreCategoria = strtoupper(trim($datos['nombre_categoria'] ?? ''));
        $atributos       = $datos['atributos'] ?? [];

        if (empty($nombreCategoria)) {
            JsonResponse::error('El nombre de la categoría es obligatorio.');
            return;
        }
        if (empty($atributos) || !is_array($atributos)) {
            JsonResponse::error('La categoría debe tener al menos un atributo asociado.');
            return;
        }

        $tiposPermitidos = ['texto', 'numero', 'peso', 'volumen', 'longitud', 'seleccion', 'color', 'booleano'];

        // --- FLUJO A: EDICIÓN DE UNA CATEGORÍA ---
        if ($tipo === 'editar') {
            $idCategoria = !empty($datos['id_categoria']) ? intval($datos['id_categoria']) : 0;

            if ($idCategoria <= 0) {
                JsonResponse::error('El ID de la categoría a editar no es válido.');
                return;
            }

            // Obtener datos anteriores para la auditoría comparativa
            $stmtAnt = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM categorias WHERE ID = :id");
            $stmtAnt->execute([':id' => $idCategoria]);
            $valorAnterior = $stmtAnt->fetch(PDO::FETCH_ASSOC);

            if (!$valorAnterior) {
                JsonResponse::error('La categoría que intentas editar no existe.');
                return;
            }

            // Validar si el nuevo nombre ya pertenece a OTRA categoría diferente
            $stmtCheck = $pdo->prepare("SELECT ID FROM categorias WHERE Nombre = :nombre AND ID != :id LIMIT 1");
            $stmtCheck->execute([':nombre' => $nombreCategoria, ':id' => $idCategoria]);
            if ($stmtCheck->fetch()) {
                JsonResponse::error('La categoría ingresada ya se encuentra registrada en el sistema.');
                return;
            }

            // Iniciar transacción
            $pdo->beginTransaction();

            // 1. Actualizar datos principales de la categoría
            $sqlCat = "UPDATE categorias SET 
                        Nombre = :nombre, 
                        Modificado_Por = :modificado_por,
                        Ultima_Actualizacion = NOW()
                      WHERE ID = :id";

            $stmtCat = $pdo->prepare($sqlCat);
            $stmtCat->execute([
                ':nombre'         => $nombreCategoria,
                ':modificado_por' => $usuarioId,
                ':id'             => $idCategoria
            ]);

            // 2. Sincronizar atributos (Eliminar anteriores y reinsertar los vigentes)
            $stmtDelAttr = $pdo->prepare("DELETE FROM categoria_atributos WHERE ID_Categoria = :id_categoria");
            $stmtDelAttr->execute([':id_categoria' => $idCategoria]);

            $sqlAttr = "INSERT INTO categoria_atributos (ID_Categoria, Nombre_Atributo, Tipo_Dato, Creado_Por) VALUES (:id_categoria, :nombre_atributo, :tipo_dato, :creado_por)";
            $stmtAttr = $pdo->prepare($sqlAttr);

            $atributosActualizados = 0;

            foreach ($atributos as $attr) {
                $nombreAttr = strtoupper(trim($attr['nombre'] ?? ''));
                $tipoDato   = strtolower(trim($attr['tipo'] ?? 'texto'));

                if (empty($nombreAttr)) {
                    continue;
                }

                if (!in_array($tipoDato, $tiposPermitidos)) {
                    $tipoDato = 'texto';
                }

                $stmtAttr->execute([
                    ':id_categoria'    => $idCategoria,
                    ':nombre_atributo' => $nombreAttr,
                    ':tipo_dato'       => $tipoDato,
                    ':creado_por'      => $usuarioId
                ]);
                $atributosActualizados++;
            }

            if ($atributosActualizados === 0) {
                $pdo->rollBack();
                JsonResponse::error('La categoría debe mantener al menos un atributo válido.');
                return;
            }

            // 3. Registrar en bitácora y auditoría
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'CATEGORIAS',
                'EDITAR',
                $idCategoria,
                "Actualización de la categoría '{$nombreCategoria}' con {$atributosActualizados} atributos.",
                $valorAnterior,
                ['nombre' => $nombreCategoria, 'atributos_count' => $atributosActualizados]
            );

            $pdo->commit();

            JsonResponse::success('Categoría actualizada exitosamente.', [
                'id'               => $idCategoria,
                'nombre_categoria' => $nombreCategoria
            ]);
            return; // Detenemos la ejecución para que no pase al flujo de creación
        }

        // --- FLUJO B: CREACIÓN DE UNA NUEVA CATEGORÍA ---
        // Validar previamente si ya existe para evitar excepciones innecesarias
        $stmtCheck = $pdo->prepare("SELECT ID FROM categorias WHERE Nombre = :nombre LIMIT 1");
        $stmtCheck->execute([':nombre' => $nombreCategoria]);
        if ($stmtCheck->fetch()) {
            JsonResponse::error('La categoría ingresada ya se encuentra registrada en el sistema.');
            return;
        }

        // Iniciar transacción
        $pdo->beginTransaction();

        // 1. Insertar categoría principal
        $sqlCat = "INSERT INTO categorias (Nombre, Registrado_Por, Habilitado) VALUES (:nombre, :registrado_por, 1)";
        $stmtCat = $pdo->prepare($sqlCat);
        $stmtCat->execute([
            ':nombre'         => $nombreCategoria,
            ':registrado_por' => $usuarioId
        ]);

        $nuevaCategoriaId = $pdo->lastInsertId();

        // 2. Insertar atributos asociados
        $sqlAttr = "INSERT INTO categoria_atributos (ID_Categoria, Nombre_Atributo, Tipo_Dato, Creado_Por) VALUES (:id_categoria, :nombre_atributo, :tipo_dato, :creado_por)";
        $stmtAttr = $pdo->prepare($sqlAttr);

        $atributosInsertados = 0;

        foreach ($atributos as $attr) {
            $nombreAttr = strtoupper(trim($attr['nombre'] ?? ''));
            $tipoDato   = strtolower(trim($attr['tipo'] ?? 'texto'));

            if (empty($nombreAttr)) {
                continue;
            }

            if (!in_array($tipoDato, $tiposPermitidos)) {
                $tipoDato = 'texto';
            }

            $stmtAttr->execute([
                ':id_categoria'    => $nuevaCategoriaId,
                ':nombre_atributo' => $nombreAttr,
                ':tipo_dato'       => $tipoDato,
                ':creado_por'      => $usuarioId
            ]);
            $atributosInsertados++;
        }

        if ($atributosInsertados === 0) {
            $pdo->rollBack();
            JsonResponse::error('No se pudo registrar la categoría porque los nombres de los atributos venían vacíos.');
            return;
        }

        // 3. Registrar en bitácora y auditoría
        RegistrarBitacoraAccion(
            $usuarioId,
            $sesionId,
            'CATEGORIAS',
            'CREAR',
            $nuevaCategoriaId,
            "Registro de la nueva categoría '{$nombreCategoria}' con {$atributosInsertados} atributos.",
            null,
            ['nombre' => $nombreCategoria, 'atributos_count' => $atributosInsertados]
        );

        $pdo->commit();

        JsonResponse::success('Categoría registrada exitosamente.', [
            'id'               => $nuevaCategoriaId,
            'nombre_categoria' => $nombreCategoria,
            'total_atributos'  => $atributosInsertados
        ], 201);
    } catch (PDOException $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }

        // Manejo de índices únicos violados (ej. uk_nombre_categoria)
        if ($e->getCode() == '23000') {
            $errorMsg = $e->getMessage();
            if (strpos($errorMsg, 'uk_nombre_categoria') !== false || strpos($errorMsg, 'Nombre') !== false) {
                JsonResponse::error('La categoría ingresada ya se encuentra registrada en el sistema.');
                return;
            }
            JsonResponse::error('Ya existe un registro duplicado en la base de datos.');
            return;
        }

        error_log("Error de BD al gestionar categoría: " . $e->getMessage());
        JsonResponse::error('Error de BD: ' . $e->getMessage(), null, 500);
    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error crítico al procesar categoría: " . $e->getMessage());
        JsonResponse::error($e->getMessage() ?: 'Ocurrió un error inesperado en el servidor.', null, 500);
    }
}
function Obtener_Atributos(): void
{
    try {
        $sql = "SELECT 
                    ID, 
                    ID_Categoria, 
                    Nombre_Atributo, 
                    Tipo_Dato, 
                    Fecha_Creacion, 
                    Creado_Por 
                FROM categoria_atributos
                ORDER BY Nombre_Atributo ASC";

        // Ejecutamos la consulta general sin parámetros
        $atributos = Consultar_PDO($sql);

        // Verificamos que el resultado sea un arreglo válido
        $listaAtributos = is_array($atributos) ? $atributos : [];

        // Retornamos la respuesta exitosa estandarizada con JsonResponse
        JsonResponse::success("Atributos obtenidos correctamente", $listaAtributos, 200);
    } catch (Throwable $e) {
        // Registramos el error internamente por seguridad
        error_log("Error crítico al obtener los atributos de categorías: " . $e->getMessage());

        // Retornamos una respuesta de error controlada al cliente
        JsonResponse::error("Ocurrió un error al obtener los atributos", null, 500);
    }
}

function Obtener_Categorias_Paginadas(array $params = []): void
{
    try {
        // 1. Unificar si los filtros vienen anidados o planos desde el request JS
        if (isset($params['filtros']) && is_array($params['filtros'])) {
            $params = array_merge($params, $params['filtros']);
        }

        // 2. Condiciones SQL adicionales (columnas reales de `categorias`)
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

        // 3. Whitelists de seguridad basadas en las columnas de `categorias`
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
                'Ultima_Actualizacion'
            ]
        ];

        $resultado = PaginacionService::obtenerPaginados('categorias', $params, $configuracionSeguridad);

        if (empty($resultado['exito'])) {
            JsonResponse::error("Ocurrió un error al consultar las categorías", null, 500);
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

        // 4. Enriquecer cada categoría de la página actual con atributos, conteo de productos y usuarios
        if (!empty($datos) && $conexionDb instanceof PDO) {
            $idsPagina = array_values(array_unique(array_filter(array_map(static function ($cat) {
                return (int) ($cat['ID'] ?? $cat['id'] ?? 0);
            }, $datos), static function ($id) {
                return $id > 0;
            })));

            $atributosPorCategoria = [];
            $productosPorCategoria = [];

            if (!empty($idsPagina)) {
                $placeholders = implode(',', array_fill(0, count($idsPagina), '?'));

                // Atributos de la categoría
                try {
                    $sqlAtributos = "SELECT ID, ID_Categoria, Nombre_Atributo, Tipo_Dato, Fecha_Creacion
                                     FROM categoria_atributos
                                     WHERE ID_Categoria IN ({$placeholders})";
                    $stmtAttr = $conexionDb->prepare($sqlAtributos);
                    $stmtAttr->execute($idsPagina);
                    $todosAtributos = $stmtAttr->fetchAll(PDO::FETCH_ASSOC);

                    foreach ($todosAtributos as $attr) {
                        $idCat = (int) ($attr['ID_Categoria'] ?? 0);
                        if ($idCat > 0) {
                            $atributosPorCategoria[$idCat][] = $attr;
                        }
                    }
                } catch (Throwable $exAttr) {
                    error_log("Aviso al consultar atributos de categorías: " . $exAttr->getMessage());
                }

                // Conteo de productos por categoría
                try {
                    $sqlProductos = "SELECT categoria_id, COUNT(*) AS total
                                     FROM productos
                                     WHERE categoria_id IN ({$placeholders})
                                     GROUP BY categoria_id";
                    $stmtProd = $conexionDb->prepare($sqlProductos);
                    $stmtProd->execute($idsPagina);
                    $conteosProductos = $stmtProd->fetchAll(PDO::FETCH_ASSOC);

                    foreach ($conteosProductos as $filaProd) {
                        $idCat = (int) ($filaProd['categoria_id'] ?? 0);
                        if ($idCat > 0) {
                            $productosPorCategoria[$idCat] = (int) ($filaProd['total'] ?? 0);
                        }
                    }
                } catch (Throwable $exProd) {
                    error_log("Aviso al consultar productos por categoría: " . $exProd->getMessage());
                }
            }

            // Recolectar IDs de usuarios referenciados en Registrado_Por y Modificado_Por
            $idsUsuarios = [];
            foreach ($datos as $cat) {
                $regPor = (int) ($cat['Registrado_Por'] ?? $cat['registrado_por'] ?? 0);
                $modPor = (int) ($cat['Modificado_Por'] ?? $cat['modificado_por'] ?? 0);

                if ($regPor > 0) {
                    $idsUsuarios[] = $regPor;
                }
                if ($modPor > 0) {
                    $idsUsuarios[] = $modPor;
                }
            }
            $idsUsuarios = array_values(array_unique($idsUsuarios));

            $usuariosPorId = [];
            if (!empty($idsUsuarios)) {
                try {
                    $placeholdersUsers = implode(',', array_fill(0, count($idsUsuarios), '?'));
                    $sqlUsuarios = "SELECT ID, nombre_usuario
                                    FROM usuarios
                                    WHERE ID IN ({$placeholdersUsers})";
                    $stmtUsers = $conexionDb->prepare($sqlUsuarios);
                    $stmtUsers->execute($idsUsuarios);
                    $filasUsuarios = $stmtUsers->fetchAll(PDO::FETCH_ASSOC);

                    foreach ($filasUsuarios as $u) {
                        $usuariosPorId[(int) $u['ID']] = (string) ($u['nombre_usuario'] ?? '');
                    }
                } catch (Throwable $exUsers) {
                    error_log("Aviso al consultar usuarios de auditoría en categorías: " . $exUsers->getMessage());
                }
            }

            foreach ($datos as &$categoria) {
                $idCat  = (int) ($categoria['ID'] ?? $categoria['id'] ?? 0);
                $regPor = (int) ($categoria['Registrado_Por'] ?? $categoria['registrado_por'] ?? 0);
                $modPor = (int) ($categoria['Modificado_Por'] ?? $categoria['modificado_por'] ?? 0);

                $categoria['ID']                      = $idCat;
                $categoria['Nombre']                  = (string) ($categoria['Nombre'] ?? '');
                $categoria['Habilitado']              = (int) ($categoria['Habilitado'] ?? 0);
                $categoria['Registrado_Por']          = $regPor > 0 ? $regPor : null;
                $categoria['Modificado_Por']          = $modPor > 0 ? $modPor : null;
                $categoria['Fecha_Registro']          = $categoria['Fecha_Registro'] ?? null;
                $categoria['Ultima_Actualizacion']    = $categoria['Ultima_Actualizacion'] ?? null;
                $categoria['atributos']               = $atributosPorCategoria[$idCat] ?? [];
                $categoria['total_productos']         = $productosPorCategoria[$idCat] ?? 0;
                $categoria['creado_por_usuario']      = $regPor > 0 ? ($usuariosPorId[$regPor] ?? null) : null;
                $categoria['actualizado_por_usuario'] = $modPor > 0 ? ($usuariosPorId[$modPor] ?? null) : null;
            }
            unset($categoria);
        }

        // 5. Obtener el universo completo de IDs filtrados respetando búsqueda y orden
        $todosLosIds = [];
        try {
            if ($conexionDb instanceof PDO) {
                $sqlTodosIds = "SELECT ID FROM categorias";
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
            error_log("Aviso al consultar todos los IDs globales de categorías: " . $exQuery->getMessage());
        }

        if (empty($todosLosIds) && !empty($datos)) {
            $todosLosIds = array_map(static function ($row) {
                return (string) ($row['ID'] ?? $row['id'] ?? '');
            }, $datos);
        }

        JsonResponse::success("Categorías obtenidas correctamente", [
            'datos'         => $datos,
            'paginacion'    => $resultado['paginacion'],
            'todos_los_ids' => $todosLosIds,
            'params'        => $params
        ]);
    } catch (Throwable $e) {
        error_log("Error en Obtener_Categorias_Paginadas: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener las categorías", $e->getMessage(), 500);
    }
}


function Obtener_Categoria_Por_Id(array $params = []): void
{
    try {
        // Obtenemos el ID de los parámetros enviados (soporta id o id_categoria)
        $idCategoria = $params['id'] ?? $params['id_categoria'] ?? null;

        if (!$idCategoria || !is_numeric($idCategoria)) {
            JsonResponse::error("El ID de la categoría es inválido o no fue proporcionado.", null, 400);
            return;
        }

        // Forma robusta de obtener la conexión PDO
        $conexionDb = null;
        if (class_exists('Database') && method_exists('Database', 'getConnection')) {
            $conexionDb = Database::getConnection();
        } elseif (class_exists('Conexion') && method_exists('Conexion', 'conectar')) {
            $conexionDb = Conexion::conectar();
        } elseif (isset($GLOBALS['pdo']) && $GLOBALS['pdo'] instanceof PDO) {
            $conexionDb = $GLOBALS['pdo'];
        }

        if (!$conexionDb) {
            JsonResponse::error("No se pudo establecer conexión con la base de datos.", null, 500);
            return;
        }

        // 1. Consultar la categoría principal
        $sqlCategoria = "SELECT ID, Nombre, Habilitado, Fecha_Registro FROM categorias WHERE ID = :id LIMIT 1";
        $stmtCat = $conexionDb->prepare($sqlCategoria);
        $stmtCat->execute([':id' => (int)$idCategoria]);
        $categoria = $stmtCat->fetch(PDO::FETCH_ASSOC);

        if (!$categoria) {
            JsonResponse::error("La categoría solicitada no existe.", null, 404);
            return;
        }

        // 2. Consultar los atributos asociados a esta categoría
        $sqlAtributos = "SELECT ID, ID_Categoria, Nombre_Atributo, Tipo_Dato, Fecha_Creacion 
                         FROM categoria_atributos 
                         WHERE ID_Categoria = :id";
        $stmtAttr = $conexionDb->prepare($sqlAtributos);
        $stmtAttr->execute([':id' => (int)$idCategoria]);
        $atributos = $stmtAttr->fetchAll(PDO::FETCH_ASSOC);

        // Agregamos los atributos dentro del objeto de respuesta de la categoría
        $categoria['atributos'] = $atributos;

        // 3. Responder con éxito usando la estructura estándar del sistema
        JsonResponse::success("Categoría obtenida correctamente", $categoria);
    } catch (Throwable $e) {
        error_log("Error en Obtener_Categoria_Por_Id: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener la categoría", $e->getMessage(), 500);
    }
}

function Cambiar_Estado_Categoria(array $params = []): void
{
    try {
        // 1. Asegurar que la sesión esté iniciada
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 2. Obtener la conexión PDO mediante la función estándar del sistema
        $pdo = Conexion();

        // 3. Validar sesión de usuario activa y obtener sus datos de forma segura
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        $sesionId  = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa. Por favor, inicia sesión nuevamente.', null, 401);
            return;
        }

        // 4. Validar permisos necesarios (ej: 'cambiar_estado_categorias' o 'editar_categorias')
        if (!TienePermiso($pdo, 'editar_categorias')) {
            JsonResponse::error('No cuentas con los permisos necesarios para modificar el estado de las categorías.', null, 403);
            return;
        }

        // 5. Obtener y validar los parámetros recibidos
        $idCategoria = !empty($params['id'] ?? $params['id_categoria']) ? intval($params['id'] ?? $params['id_categoria']) : 0;

        // El estado al que se desea cambiar: 1 (Habilitar) o 0 (Deshabilitar)
        if (!isset($params['habilitado']) && !isset($params['Habilitado'])) {
            JsonResponse::error('El estado de habilitación es obligatorio.', null, 400);
            return;
        }

        $nuevoEstado = intval($params['habilitado'] ?? $params['Habilitado']);
        $nuevoEstado = ($nuevoEstado === 1) ? 1 : 0; // Asegurar que sea estrictamente 0 o 1

        if ($idCategoria <= 0) {
            JsonResponse::error('El ID de la categoría no es válido.', null, 400);
            return;
        }

        // 6. Verificar que la categoría exista y obtener sus datos actuales
        $stmtCat = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM categorias WHERE ID = :id LIMIT 1");
        $stmtCat->execute([':id' => $idCategoria]);
        $categoriaActual = $stmtCat->fetch(PDO::FETCH_ASSOC);

        if (!$categoriaActual) {
            JsonResponse::error('La categoría solicitada no existe.', null, 404);
            return;
        }

        $estadoActual = intval($categoriaActual['Habilitado']);

        // Si ya tiene el estado que se solicita, no hay nada que cambiar
        if ($estadoActual === $nuevoEstado) {
            $accionStr = $nuevoEstado === 1 ? 'habilitada' : 'deshabilitada';
            JsonResponse::success("La categoría ya se encuentra {$accionStr}.", [
                'id' => $idCategoria,
                'habilitado' => $nuevoEstado
            ]);
            return;
        }

        // 7. REGLA DE NEGOCIO: Si se va a DESHABILITAR (nuevoEstado === 0), validar que NO tenga productos asociados
        if ($nuevoEstado === 0) {
            $stmtProd = $pdo->prepare("SELECT COUNT(*) AS total FROM productos WHERE categoria_id = :id_categoria");
            $stmtProd->execute([':id_categoria' => $idCategoria]);
            $resultadoProd = $stmtProd->fetch(PDO::FETCH_ASSOC);
            $totalProductos = intval($resultadoProd['total'] ?? 0);

            if ($totalProductos > 0) {
                JsonResponse::error(
                    "No se puede deshabilitar la categoría '{$categoriaActual['Nombre']}' porque tiene {$totalProductos} producto(s) asociado(s).",
                    ['total_productos' => $totalProductos],
                    422 // Unprocessable Entity
                );
                return;
            }
        }

        // 8. Iniciar Transacción
        $pdo->beginTransaction();

        // Actualizar el estado en la tabla categorias
        $sqlUpdate = "UPDATE categorias SET 
                        Habilitado = :habilitado, 
                        Modificado_Por = :modificado_por,
                        Ultima_Actualizacion = NOW()
                      WHERE ID = :id";

        $stmtUpdate = $pdo->prepare($sqlUpdate);
        $stmtUpdate->execute([
            ':habilitado'     => $nuevoEstado,
            ':modificado_por' => $usuarioId,
            ':id'             => $idCategoria
        ]);

        // 9. Registrar la acción en la bitácora del sistema
        $accionBitacora = $nuevoEstado === 1 ? 'HABILITAR' : 'DESHABILITAR';
        RegistrarBitacoraAccion(
            $usuarioId,
            $sesionId,
            'CATEGORIAS',
            $accionBitacora,
            $idCategoria,
            "Se cambió el estado de la categoría '{$categoriaActual['Nombre']}' a " . ($nuevoEstado === 1 ? 'Habilitado' : 'Deshabilitado') . ".",
            $categoriaActual,
            ['id' => $idCategoria, 'nuevo_estado' => $nuevoEstado]
        );

        $pdo->commit();

        $mensajeExito = $nuevoEstado === 1 ? 'Categoría habilitada exitosamente.' : 'Categoría deshabilitada exitosamente.';
        JsonResponse::success($mensajeExito, [
            'id'         => $idCategoria,
            'habilitado' => $nuevoEstado
        ]);
    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log("Error al cambiar estado de categoría: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al actualizar el estado de la categoría.', $e->getMessage(), 500);
    }
}

function Habilitar_Masivo_Categorias(array $datosCrudos): void
{
    try {
        // 1. Asegurar sesión activa
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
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
        if (!TienePermiso($pdo, 'editar_categorias')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Obtener los IDs enviados (soporta JSON body o POST clásico, o envío individual 'id')
        $ids = $datosCrudos['ids'] ?? ($_POST['ids'] ?? []);
        if (empty($ids) && isset($datosCrudos['id'])) {
            $ids = [$datosCrudos['id']];
        }

        if (is_string($ids)) {
            $ids = json_decode($ids, true) ?? [];
        }

        if (empty($ids) || !is_array($ids)) {
            JsonResponse::error('No se han proporcionado categorías válidas para habilitar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $pdo->beginTransaction();

        $stmtVerificar = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM categorias WHERE ID = :id LIMIT 1");
        $stmtHabilitar = $pdo->prepare("UPDATE categorias SET Habilitado = 1, Ultima_Actualizacion = NOW(), Modificado_Por = :modificado_por WHERE ID = :id");

        foreach ($ids as $id) {
            $idInt = (int)$id;

            if ($idInt <= 0) {
                continue;
            }

            // Verificar si existe la categoría
            $stmtVerificar->execute([':id' => $idInt]);
            $categoria = $stmtVerificar->fetch(PDO::FETCH_ASSOC);

            if (!$categoria) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => "Categoría ID: $idInt",
                    "reason" => "La categoría solicitada no existe."
                ];
                continue;
            }

            // Validar si ya se encuentra habilitada
            if ((int)$categoria['Habilitado'] === 1) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $categoria['Nombre'] ?? 'Desconocida',
                    "reason" => "La categoría ya se encuentra habilitada."
                ];
                continue;
            }

            $nombreCategoria = $categoria['Nombre'] ?? 'Desconocida';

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
                    'CATEGORIAS',
                    'HABILITAR',
                    $idInt,
                    "Habilitación de la categoría '{$nombreCategoria}'.",
                    $categoria,
                    ['id' => $idInt, 'nombre' => $nombreCategoria]
                );
            }

            $processed[] = [
                "id"     => $idInt,
                "nombre" => $nombreCategoria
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
        error_log("Error crítico al habilitar categorías: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la habilitación: ' . strtolower($e->getMessage()), null, 500);
    }
}


function Deshabilitar_Masivo_Categorias(array $datosCrudos): void
{
    try {
        // 1. Asegurar sesión activa
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 2. Obtener PDO
        $pdo = Conexion();

        // 3. Validar sesión e ID de usuario
        $usuarioId = $_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0));
        if (empty($usuarioId)) {
            JsonResponse::error('No hay una sesión activa para realizar esta acción.', null, 401);
            return;
        }

        // 4. Validar permiso estrictamente para edición
        if (!TienePermiso($pdo, 'eliminar_categorias')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Obtener los IDs enviados (soporta JSON body, POST clásico, o envío individual 'id')
        $ids = $datosCrudos['ids'] ?? ($_POST['ids'] ?? []);
        if (empty($ids) && isset($datosCrudos['id'])) {
            $ids = [$datosCrudos['id']];
        }

        if (is_string($ids)) {
            $ids = json_decode($ids, true) ?? [];
        }

        if (empty($ids) || !is_array($ids)) {
            JsonResponse::error('No se han proporcionado categorías válidas para deshabilitar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $pdo->beginTransaction();

        $stmtVerificar = $pdo->prepare("SELECT ID, Nombre, Habilitado FROM categorias WHERE ID = :id LIMIT 1");
        $stmtVerificarProductos = $pdo->prepare("SELECT COUNT(*) AS total FROM productos WHERE categoria_id = :id_categoria");
        $stmtDeshabilitar = $pdo->prepare("UPDATE categorias SET Habilitado = 0, Ultima_Actualizacion = NOW(), Modificado_Por = :modificado_por WHERE ID = :id");

        foreach ($ids as $id) {
            $idInt = (int)$id;

            if ($idInt <= 0) {
                continue;
            }

            // Verificar si existe la categoría
            $stmtVerificar->execute([':id' => $idInt]);
            $categoria = $stmtVerificar->fetch(PDO::FETCH_ASSOC);

            if (!$categoria) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => "Categoría ID: $idInt",
                    "reason" => "La categoría solicitada no existe."
                ];
                continue;
            }

            // Validar si ya se encuentra deshabilitada
            if ((int)$categoria['Habilitado'] === 0) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $categoria['Nombre'] ?? 'Desconocida',
                    "reason" => "La categoría ya se encuentra deshabilitada."
                ];
                continue;
            }

            // REGLA DE NEGOCIO: Validar si tiene productos asociados en la tabla 'productos'
            $stmtVerificarProductos->execute([':id_categoria' => $idInt]);
            $resultadoProd = $stmtVerificarProductos->fetch(PDO::FETCH_ASSOC);
            $totalProductos = intval($resultadoProd['total'] ?? 0);

            if ($totalProductos > 0) {
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => $categoria['Nombre'] ?? 'Desconocida',
                    "reason" => "No se puede deshabilitar porque tiene {$totalProductos} producto(s) asociado(s)."
                ];
                continue;
            }

            $nombreCategoria = $categoria['Nombre'] ?? 'Desconocida';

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
                    'CATEGORIAS',
                    'DESHABILITAR',
                    $idInt,
                    "Deshabilitación de la categoría '{$nombreCategoria}'.",
                    $categoria,
                    ['id' => $idInt, 'nombre' => $nombreCategoria]
                );
            }

            $processed[] = [
                "id"     => $idInt,
                "nombre" => $nombreCategoria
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
        error_log("Error crítico al deshabilitar categorías: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la deshabilitación: ' . strtolower($e->getMessage()), null, 500);
    }
}

function Exportar_Categorias($datos)
{
    $formato   = $datos['formato'] ?? 'csv';
    $seleccion = $datos['seleccion'] ?? [];

    $sql = "SELECT ID, Nombre, Habilitado, Fecha_Registro, Ultima_Actualizacion 
            FROM categorias";

    $params = [];

    // Solo agregamos la cláusula WHERE y el filtro si realmente hay IDs seleccionados
    if (!empty($seleccion) && is_array($seleccion)) {
        $idsLimpios = array_filter(array_map('intval', $seleccion));

        if (!empty($idsLimpios)) {
            $placeholders = implode(',', array_fill(0, count($idsLimpios), '?'));
            $sql .= " WHERE ID IN ({$placeholders})"; // Aquí nace el WHERE de forma limpia
            $params = $idsLimpios;
        }
    }

    $sql .= " ORDER BY ID DESC";

    EjecutarExportacion(
        $formato,
        $sql,
        $params,
        'Listado de Categorías',
        'categorias_reporte'
    );
}

function Importar_Categorias(array $datosCrudos = []): void
{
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

        if (!TienePermiso($pdo, 'crear_categorias')) {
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
        $cacheCategorias = [];
        $atributosProcesadosEnLote = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null);

        $tiposPermitidosEnum = ['TEXTO', 'NUMERO', 'PESO', 'VOLUMEN', 'LONGITUD', 'SELECCION', 'COLOR', 'BOOLEANO'];

        $stmtBuscarCat = $pdo->prepare("SELECT ID, Nombre FROM categorias WHERE UPPER(TRIM(Nombre)) = UPPER(TRIM(:nombre)) LIMIT 1");
        $stmtInsertCat = $pdo->prepare("
            INSERT INTO categorias (
                Nombre, Habilitado, Fecha_Registro, Registrado_Por
            ) VALUES (
                :nombre, 1, NOW(), :usuario_id
            )
        ");

        $stmtBuscarAttr = $pdo->prepare("
            SELECT ID FROM categoria_atributos
            WHERE ID_Categoria = :id_cat
              AND UPPER(TRIM(Nombre_Atributo)) = UPPER(TRIM(:nombre_attr))
            LIMIT 1
        ");
        $stmtInsertAttr = $pdo->prepare("
            INSERT INTO categoria_atributos (
                ID_Categoria, Nombre_Atributo, Tipo_Dato, Fecha_Creacion, Creado_Por
            ) VALUES (
                :id_cat, :nombre_attr, :tipo_dato, NOW(), :usuario_id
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
                    $sheet = $spreadsheet->getSheetByName('Plantilla Importación') ?? $spreadsheet->getActiveSheet();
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

                    $nombreCategoria = mb_strtoupper(trim((string)($fila[0] ?? '')), 'UTF-8');
                    $nombreAtributo  = mb_strtoupper(trim((string)($fila[1] ?? '')), 'UTF-8');
                    $tipoDato        = mb_strtoupper(trim((string)($fila[2] ?? '')), 'UTF-8');

                    if ($nombreCategoria === '') {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => "CATEGORÍA EN FILA #" . $filaReal,
                            "reason" => "El registro carece del nombre obligatorio de la categoría."
                        ];
                        continue;
                    }

                    if (mb_strlen($nombreCategoria, 'UTF-8') > 150) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => $nombreCategoria,
                            "reason" => "El nombre de la categoría excede los 150 caracteres permitidos."
                        ];
                        continue;
                    }

                    if ($nombreAtributo !== '' && $tipoDato === '') {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => "{$nombreCategoria} -> {$nombreAtributo}",
                            "reason" => "Debe indicar un tipo de dato para el atributo '{$nombreAtributo}'."
                        ];
                        continue;
                    }

                    if ($nombreAtributo === '' && $tipoDato !== '') {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => $nombreCategoria,
                            "reason" => "Se indicó un tipo de dato ('{$tipoDato}') pero falta el nombre del atributo."
                        ];
                        continue;
                    }

                    if ($nombreAtributo !== '' && mb_strlen($nombreAtributo, 'UTF-8') > 100) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => "{$nombreCategoria} -> {$nombreAtributo}",
                            "reason" => "El nombre del atributo excede los 100 caracteres permitidos."
                        ];
                        continue;
                    }

                    if ($tipoDato !== '' && !in_array($tipoDato, $tiposPermitidosEnum, true)) {
                        $failed[] = [
                            "id"     => "---",
                            "nombre" => "{$nombreCategoria} -> {$nombreAtributo}",
                            "reason" => "Tipo de dato '{$tipoDato}' inválido. Permitidos: " . implode(', ', $tiposPermitidosEnum) . "."
                        ];
                        continue;
                    }

                    $categoriaNueva = false;

                    if (isset($cacheCategorias[$nombreCategoria])) {
                        $idCategoria = $cacheCategorias[$nombreCategoria];
                    } else {
                        $stmtBuscarCat->execute([':nombre' => $nombreCategoria]);
                        $catExistente = $stmtBuscarCat->fetch(PDO::FETCH_ASSOC);

                        if ($catExistente) {
                            $idCategoria = (int)$catExistente['ID'];
                        } else {
                            $stmtInsertCat->execute([
                                ':nombre'     => $nombreCategoria,
                                ':usuario_id' => $usuarioId
                            ]);
                            $idCategoria = (int)$pdo->lastInsertId();
                            $categoriaNueva = true;
                        }
                        $cacheCategorias[$nombreCategoria] = $idCategoria;
                    }

                    if ($nombreAtributo === '') {
                        if ($categoriaNueva) {
                            $processed[] = [
                                "id"     => $idCategoria,
                                "codigo" => "CAT-" . $idCategoria,
                                "nombre" => "{$nombreCategoria} (SIN ATRIBUTOS)"
                            ];
                        } else {
                            $failed[] = [
                                "id"     => $idCategoria,
                                "nombre" => $nombreCategoria,
                                "reason" => "Ya existe una categoría registrada con el mismo nombre y no se indicó atributo nuevo."
                            ];
                        }
                        continue;
                    }

                    $claveAttr = "{$idCategoria}|{$nombreAtributo}";
                    if (isset($atributosProcesadosEnLote[$claveAttr])) {
                        $failed[] = [
                            "id"     => $idCategoria,
                            "nombre" => "{$nombreCategoria} -> {$nombreAtributo}",
                            "reason" => "Atributo repetido en la importación (ya procesado en fila #" . $atributosProcesadosEnLote[$claveAttr] . ")."
                        ];
                        continue;
                    }

                    $stmtBuscarAttr->execute([
                        ':id_cat'      => $idCategoria,
                        ':nombre_attr' => $nombreAtributo
                    ]);

                    if ($stmtBuscarAttr->fetch(PDO::FETCH_ASSOC)) {
                        $failed[] = [
                            "id"     => $idCategoria,
                            "nombre" => "{$nombreCategoria} -> {$nombreAtributo}",
                            "reason" => "Ya existe el atributo '{$nombreAtributo}' en la categoría '{$nombreCategoria}'."
                        ];
                        continue;
                    }

                    $stmtInsertAttr->execute([
                        ':id_cat'      => $idCategoria,
                        ':nombre_attr' => $nombreAtributo,
                        ':tipo_dato'   => strtolower($tipoDato),
                        ':usuario_id'  => $usuarioId
                    ]);

                    $atributosProcesadosEnLote[$claveAttr] = $filaReal;

                    $processed[] = [
                        "id"     => $idCategoria,
                        "codigo" => "CAT-" . $idCategoria,
                        "nombre" => "{$nombreCategoria} -> {$nombreAtributo} ({$tipoDato})"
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
                'CATEGORIAS',
                'IMPORTAR_MASIVO',
                null,
                "Proceso de importación masiva de categorías completado.",
                null,
                ['processed' => count($processed), 'failed' => count($failed)]
            );
        }

        $totalProcesados = count($processed);
        $totalFallidos = count($failed);
        $totalGeneral = $totalProcesados + $totalFallidos;

        JsonResponse::success("Categorías importadas correctamente.", [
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
        error_log("Error crítico al importar categorías masivas: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la importación masiva: ' . strtolower($e->getMessage()), null, 500);
    }
}

function Obtener_Atributos_Agrupados(): void
{
    try {
        $sql = "SELECT 
                    ID, 
                    ID_Categoria, 
                    Nombre_Atributo, 
                    Tipo_Dato, 
                    Fecha_Creacion, 
                    Creado_Por 
                FROM categoria_atributos
                ORDER BY ID_Categoria ASC, Nombre_Atributo ASC";

        // Ejecutamos la consulta ordenada por categoría y atributo
        $atributos = Consultar_PDO($sql);

        // Verificamos que el resultado sea un arreglo válido
        $listaAtributos = is_array($atributos) ? $atributos : [];

        // Agrupamos temporalmente por ID_Categoria y aplanamos en un solo arreglo
        $porCategoria = [];
        foreach ($listaAtributos as $atributo) {
            $idCategoria = (string)($atributo['ID_Categoria'] ?? '0');
            $porCategoria[$idCategoria][] = $atributo;
        }

        $resultadoUnico = [];
        foreach ($porCategoria as $grupo) {
            foreach ($grupo as $item) {
                $resultadoUnico[] = $item;
            }
        }

        // Retornamos la respuesta exitosa en un solo arreglo
        JsonResponse::success("Atributos agrupados por categoría obtenidos correctamente", $resultadoUnico, 200);
    } catch (Throwable $e) {
        error_log("Error crítico al obtener los atributos agrupados por categoría: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener los atributos", null, 500);
    }
}
