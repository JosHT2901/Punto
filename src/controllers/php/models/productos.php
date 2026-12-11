<?php

function Obtener_Codigos_Productos(): void
{
    try {
        $sql = "SELECT
                    ID,
                    codigo,
                    nombre
                FROM productos
                ORDER BY ID DESC";

        $productos = Consultar_PDO($sql);

        if (!is_array($productos)) {
            JsonResponse::error("No se pudo obtener el listado de códigos de productos.", null, 500);
            return;
        }

        if (empty($productos)) {
            JsonResponse::success("No se encontraron productos registrados", [], 200);
            return;
        }

        JsonResponse::success("Códigos de productos obtenidos correctamente", $productos, 200);
    } catch (Throwable $e) {
        error_log("Error crítico al obtener códigos de productos: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error inesperado al consultar los códigos de productos.", null, 500);
    }
}

function Obtener_Detalle_Borrador(): void
{
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 1. Validar sesión del usuario
        $usuarioId = (int) (
            $_SESSION['usuario']['id']
            ?? $_SESSION['usuario']['ID']
            ?? $_SESSION['usuario_id']
            ?? $_SESSION['id_usuario']
            ?? 0
        );

        if ($usuarioId <= 0) {
            JsonResponse::error("Sesión no válida o expirada. Inicia sesión nuevamente.", null, 401);
            return;
        }

        // 2. Leer parámetros desde POST o JSON
        $input = $_POST;
        if (empty($input)) {
            $raw = file_get_contents('php://input');
            $decoded = json_decode($raw ?: '', true);
            if (is_array($decoded)) {
                $input = $decoded;
            }
        }

        $idBorrador = 0;
        if (!empty($input['id_borrador'])) {
            $idBorrador = (int) $input['id_borrador'];
        } elseif (!empty($input['token']) && function_exists('Descifrar_Payload')) {
            $descifrado = Descifrar_Payload((string) $input['token']);
            $idBorrador = (int) $descifrado;
        }

        if ($idBorrador <= 0) {
            JsonResponse::error("No se proporcionó un identificador de borrador válido.", null, 400);
            return;
        }

        // 3. Consultar el borrador perteneciente al usuario sobre `producto_borradores`
        $filas = Consultar_PDO(
            "SELECT
                ID,
                usuario_id,
                codigo,
                nombre,
                paso_actual,
                datos,
                version_formulario,
                version,
                estado,
                fecha_creacion,
                fecha_actualizacion,
                fecha_expiracion
             FROM producto_borradores
             WHERE ID = :id AND usuario_id = :usuario_id
             LIMIT 1",
            [
                ':id'         => $idBorrador,
                ':usuario_id' => $usuarioId,
            ]
        );

        if (!is_array($filas) || empty($filas)) {
            JsonResponse::error("El borrador no existe o no pertenece al usuario actual.", null, 404);
            return;
        }

        $borrador = $filas[0];

        // 4. Decodificar `datos` (JSON en BD) a arreglo
        $datosDecodificados = [];
        if (!empty($borrador['datos'])) {
            if (is_array($borrador['datos'])) {
                $datosDecodificados = $borrador['datos'];
            } else {
                $decodedDatos = json_decode((string) $borrador['datos'], true);
                if (json_last_error() === JSON_ERROR_NONE && is_array($decodedDatos)) {
                    $datosDecodificados = $decodedDatos;
                }
            }
        }

        // 5. Leer imagen existente en disco y devolver base64 (sin devolver `url`)
        if (isset($datosDecodificados['imagenes']['galeria']) && is_array($datosDecodificados['imagenes']['galeria'])) {
            $dirBorradorFisico = dirname(__DIR__, 3) . '/uploads/borradores/' . $idBorrador;
            $realDirBorrador = is_dir($dirBorradorFisico) ? realpath($dirBorradorFisico) : false;
            $finfo = class_exists('finfo') ? new finfo(FILEINFO_MIME_TYPE) : null;

            foreach ($datosDecodificados['imagenes']['galeria'] as $idxGal => &$itemGal) {
                if (!is_array($itemGal)) {
                    continue;
                }

                // Nunca devolver `url`
                $itemGal['url'] = null;

                // Si ya viene base64 válido, conservarlo sin `url`
                $base64Actual = (string) ($itemGal['base64'] ?? '');
                if (str_starts_with($base64Actual, 'data:image/')) {
                    $itemGal['base64'] = $base64Actual;
                    $itemGal['esExistente'] = true;
                    $itemGal['nuevo'] = false;
                    continue;
                }

                $rutaRealArchivo = false;

                if ($realDirBorrador) {
                    // 1) Buscar por `archivoGuardado`
                    $archivoGuardado = basename((string) ($itemGal['archivoGuardado'] ?? ''));
                    if ($archivoGuardado !== '' && $archivoGuardado !== '.' && $archivoGuardado !== '..') {
                        $cand = realpath($realDirBorrador . DIRECTORY_SEPARATOR . $archivoGuardado);
                        if ($cand && str_starts_with($cand, $realDirBorrador . DIRECTORY_SEPARATOR) && is_file($cand) && is_readable($cand)) {
                            $rutaRealArchivo = $cand;
                        }
                    }

                    // 2) Respaldo: buscar por prefijo del índice `img_{id}_{idx}_`
                    if ($rutaRealArchivo === false) {
                        $patronIdx = glob($realDirBorrador . DIRECTORY_SEPARATOR . 'img_' . $idBorrador . '_' . (int) $idxGal . '_*');
                        if (is_array($patronIdx) && !empty($patronIdx) && is_file($patronIdx[0]) && is_readable($patronIdx[0])) {
                            $cand = realpath($patronIdx[0]);
                            if ($cand && str_starts_with($cand, $realDirBorrador . DIRECTORY_SEPARATOR)) {
                                $rutaRealArchivo = $cand;
                            }
                        }
                    }
                }

                if ($rutaRealArchivo === false) {
                    unset($itemGal['base64']);
                    continue;
                }

                $contenidoBinario = file_get_contents($rutaRealArchivo);
                if ($contenidoBinario === false || $contenidoBinario === '') {
                    unset($itemGal['base64']);
                    continue;
                }

                $mime = $finfo ? strtolower((string) $finfo->file($rutaRealArchivo)) : '';
                if (!str_starts_with($mime, 'image/')) {
                    $ext = strtolower(pathinfo($rutaRealArchivo, PATHINFO_EXTENSION));
                    $mapaExt = [
                        'jpg'  => 'image/jpeg',
                        'jpeg' => 'image/jpeg',
                        'png'  => 'image/png',
                        'webp' => 'image/webp',
                        'gif'  => 'image/gif',
                    ];
                    $mime = $mapaExt[$ext] ?? 'image/png';
                }

                $itemGal['base64'] = 'data:' . $mime . ';base64,' . base64_encode($contenidoBinario);
                $itemGal['esExistente'] = true;
                $itemGal['nuevo'] = false;
            }
            unset($itemGal);
        }

        $datosJsonActualizado = json_encode($datosDecodificados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $borrador['ID']                 = (int) $borrador['ID'];
        $borrador['usuario_id']         = (int) $borrador['usuario_id'];
        $borrador['paso_actual']        = (int) $borrador['paso_actual'];
        $borrador['version_formulario'] = (int) $borrador['version_formulario'];
        $borrador['version']            = (int) $borrador['version'];
        $borrador['datos_raw']          = $datosJsonActualizado !== false ? $datosJsonActualizado : $borrador['datos'];
        $borrador['datos']              = $datosDecodificados;

        if (function_exists('Cifrar_Payload')) {
            $borrador['token'] = Cifrar_Payload((string) $borrador['ID']);
        }

        JsonResponse::success("Detalle del borrador obtenido correctamente.", $borrador, 200);
    } catch (Throwable $e) {
        error_log("Error en Obtener_Detalle_Borrador: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al consultar el detalle del borrador.", $e->getMessage(), 500);
    }
}

function Obtener_Borradores_Usuario(): void
{
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        // 1. Obtener y validar usuario autenticado desde $_SESSION['usuario']['id']
        $usuarioId = (int) (
            $_SESSION['usuario']['id']
            ?? $_SESSION['usuario']['ID']
            ?? $_SESSION['usuario_id']
            ?? $_SESSION['id_usuario']
            ?? 0
        );

        if ($usuarioId <= 0) {
            JsonResponse::error("Sesión no válida o expirada. Inicia sesión nuevamente.", null, 401);
            return;
        }

        // 2. Consultar todos los borradores del usuario usando las columnas reales de `producto_borradores`
        $filas = Consultar_PDO(
            "SELECT
                ID,
                usuario_id,
                codigo,
                nombre,
                paso_actual,
                version_formulario,
                version,
                estado,
                fecha_expiracion,
                fecha_creacion,
                fecha_actualizacion
             FROM producto_borradores
             WHERE usuario_id = :usuario_id
             ORDER BY fecha_actualizacion DESC, ID DESC",
            [':usuario_id' => $usuarioId]
        );

        $borradores = [];
        if (is_array($filas)) {
            foreach ($filas as $fila) {
                $item = [
                    'ID'                  => (int) $fila['ID'],
                    'usuario_id'          => (int) $fila['usuario_id'],
                    'producto_id'         => $fila['producto_id'] !== null ? (int) $fila['producto_id'] : null,
                    'codigo'              => $fila['codigo'] !== null ? (string) $fila['codigo'] : null,
                    'nombre'              => $fila['nombre'] !== null ? (string) $fila['nombre'] : null,
                    'paso_actual'         => (int) $fila['paso_actual'],
                    'version_formulario'  => (int) $fila['version_formulario'],
                    'version'             => (int) $fila['version'],
                    'estado'              => (string) $fila['estado'],
                    'fecha_expiracion'    => $fila['fecha_expiracion'],
                    'fecha_creacion'      => $fila['fecha_creacion'],
                    'fecha_actualizacion' => $fila['fecha_actualizacion'],
                ];

                if (function_exists('Cifrar_Payload')) {
                    $item['token'] = Cifrar_Payload((string) $item['ID']);
                }

                $borradores[] = $item;
            }
        }

        $totalBorradores = count($borradores);

        JsonResponse::success(
            $totalBorradores === 1
                ? "Se encontró 1 borrador."
                : "Se encontraron {$totalBorradores} borradores.",
            [
                'borradores' => $borradores,
                'total'      => $totalBorradores,
                'cantidad'   => $totalBorradores,
            ],
            200
        );
    } catch (Throwable $e) {
        error_log("Error en Obtener_Borradores_Usuario: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al obtener la lista de borradores.", null, 500);
    }
}

function Eliminar_Borrador(array $params = []): void
{
    try {
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        $pdo = function_exists('Conexion') ? Conexion() : null;

        $usuarioId = (int) ($_SESSION['usuario']['id'] ?? 0);
        $sesionId  = $_SESSION['sesion_id']
            ?? $_SESSION['usuario']['sesion_id']
            ?? $_SESSION['id_sesion']
            ?? null;

        if ($usuarioId <= 0) {
            JsonResponse::error("No hay una sesión activa. Por favor, inicia sesión nuevamente.", null, 401);
            return;
        }

        if (function_exists('TienePermiso') && !TienePermiso($pdo, 'eliminar_borradores')) {
            JsonResponse::error("No cuentas con los permisos necesarios para eliminar borradores.", "Permiso denegado", 403);
            return;
        }

        if (isset($params['datos']) && is_array($params['datos'])) {
            $params = array_merge($params, $params['datos']);
        }

        $idRaw = $params['id'] ?? $params['ID'] ?? $params['borrador_id'] ?? $params['id_borrador'] ?? null;
        $id = 0;

        if (is_int($idRaw) || (is_string($idRaw) && ctype_digit(trim($idRaw)))) {
            $id = (int) trim((string) $idRaw);
        } elseif (is_string($idRaw) && trim($idRaw) !== '' && function_exists('Descifrar_Payload')) {
            $descifrado = Descifrar_Payload(trim($idRaw));
            if (is_numeric($descifrado)) {
                $id = (int) $descifrado;
            }
        }

        if ($id <= 0) {
            JsonResponse::error("El ID del borrador es obligatorio", "ID no proporcionado", 400);
            return;
        }

        // Verificar que el borrador exista y pertenezca al usuario en sesión
        $sqlVerificar = "SELECT ID, usuario_id, codigo, nombre, estado, version, producto_publicado_id
                         FROM producto_borradores
                         WHERE ID = :id
                         LIMIT 1";
        $resultado = Consultar_PDO($sqlVerificar, ['id' => $id]);
        $borrador = (!empty($resultado) && is_array($resultado)) ? $resultado[0] : null;

        if (!$borrador) {
            JsonResponse::error("El borrador solicitado no existe", "Registro no encontrado", 404);
            return;
        }

        if ((int) ($borrador['usuario_id'] ?? 0) !== $usuarioId) {
            JsonResponse::error("No tienes permiso para eliminar este borrador", "Acceso denegado", 403);
            return;
        }

        $nombreBorrador = !empty($borrador['nombre'])
            ? (string) $borrador['nombre']
            : (!empty($borrador['codigo']) ? "Borrador ({$borrador['codigo']})" : "Borrador #{$id}");

        $sqlEliminar = "DELETE FROM producto_borradores
                        WHERE ID = :id
                          AND usuario_id = :usuario_id";

        Consultar_PDO($sqlEliminar, [
            'id'         => $id,
            'usuario_id' => $usuarioId
        ]);

        if (function_exists('RegistrarBitacoraAccion')) {
            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionId,
                'PRODUCTO_BORRADORES',
                'ELIMINAR',
                $id,
                "Eliminación del borrador '{$nombreBorrador}'.",
                $borrador,
                ['id' => $id, 'usuario_id' => $usuarioId, 'eliminado' => true]
            );
        }

        JsonResponse::success("Borrador eliminado correctamente", [
            'id' => $id
        ]);
    } catch (Throwable $e) {
        error_log("Error crítico al eliminar el borrador: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error al intentar eliminar el borrador", $e->getMessage(), 500);
    }
}


function Eliminar_Masivo_Borradores(array $datosCrudos = []): void
{
    try {
        // 1. Asegurar sesión activa
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            @session_start();
        }

        // 2. Obtener PDO para validación de permisos si aplica
        $pdo = function_exists('Conexion') ? Conexion() : null;

        // 3. Validar sesión e ID de usuario
        $usuarioId = (int) ($_SESSION['usuario']['id'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0)));
        if ($usuarioId <= 0) {
            JsonResponse::error('No hay una sesión activa para realizar esta acción.', null, 401);
            return;
        }

        // 4. Validar permiso estrictamente para eliminación de borradores
        if (function_exists('TienePermiso') && !TienePermiso($pdo, 'eliminar_borradores')) {
            JsonResponse::error('No cuentas con los permisos necesarios para realizar esta acción.', null, 403);
            return;
        }

        // 5. Obtener los IDs enviados (soporta JSON body, POST clásico o envío individual 'id' / 'borrador_id')
        $input = $datosCrudos;
        if (isset($input['datos']) && is_array($input['datos'])) {
            $input = array_merge($input, $input['datos']);
        }
        if (empty($input)) {
            $raw = file_get_contents('php://input');
            if ($raw !== false && $raw !== '') {
                $decoded = json_decode($raw, true);
                if (is_array($decoded)) {
                    $input = $decoded;
                }
            }
        }

        $ids = $input['ids'] ?? ($_POST['ids'] ?? []);
        if (empty($ids)) {
            $singleId = $input['id'] ?? $input['borrador_id'] ?? ($_POST['id'] ?? $_POST['borrador_id'] ?? null);
            if ($singleId !== null) {
                $ids = [$singleId];
            }
        }

        if (is_string($ids)) {
            $decodedIds = json_decode($ids, true);
            $ids = is_array($decodedIds) ? $decodedIds : explode(',', $ids);
        }

        if (empty($ids) || !is_array($ids)) {
            JsonResponse::error('No se han proporcionado borradores válidos para eliminar.', null, 400);
            return;
        }

        $processed = [];
        $failed = [];
        $idsVistos = [];
        $sesionId = $_SESSION['sesion_id'] ?? ($_SESSION['usuario']['sesion_id'] ?? ($_SESSION['id_sesion'] ?? null));

        $sqlVerificar = "SELECT ID, usuario_id, codigo, nombre, estado, version
                         FROM producto_borradores
                         WHERE ID = :id
                         LIMIT 1";

        $sqlEliminar = "DELETE FROM producto_borradores
                        WHERE ID = :id
                          AND usuario_id = :usuario_id";

        foreach ($ids as $id) {
            $idInt = 0;
            if (is_int($id) || (is_string($id) && ctype_digit(trim($id)))) {
                $idInt = (int) trim((string) $id);
            } elseif (is_string($id) && trim($id) !== '' && function_exists('Descifrar_Payload')) {
                $descifrado = Descifrar_Payload(trim($id));
                if (is_numeric($descifrado)) {
                    $idInt = (int) $descifrado;
                }
            }

            if ($idInt <= 0 || isset($idsVistos[$idInt])) {
                continue;
            }
            $idsVistos[$idInt] = true;

            try {
                // Verificar si existe el borrador
                $filas = Consultar_PDO($sqlVerificar, [':id' => $idInt]);
                $borrador = (!empty($filas) && is_array($filas)) ? $filas[0] : null;

                if (!$borrador) {
                    $failed[] = [
                        "id"     => $idInt,
                        "nombre" => "Borrador ID: {$idInt}",
                        "reason" => "El borrador solicitado no existe."
                    ];
                    continue;
                }

                // Validar propiedad del borrador
                if ((int) ($borrador['usuario_id'] ?? 0) !== $usuarioId) {
                    $failed[] = [
                        "id"     => $idInt,
                        "nombre" => $borrador['nombre'] ?: ($borrador['codigo'] ?: "Borrador #{$idInt}"),
                        "reason" => "No tienes permiso para eliminar este borrador."
                    ];
                    continue;
                }

                $nombreBorrador = !empty($borrador['nombre'])
                    ? (string) $borrador['nombre']
                    : (!empty($borrador['codigo']) ? "Borrador ({$borrador['codigo']})" : "Borrador #{$idInt}");

                // Ejecutar eliminación usando Consultar_PDO (retorna rowCount())
                $eliminados = (int) Consultar_PDO($sqlEliminar, [
                    ':id'         => $idInt,
                    ':usuario_id' => $usuarioId
                ]);

                if ($eliminados === 0) {
                    $failed[] = [
                        "id"     => $idInt,
                        "nombre" => $nombreBorrador,
                        "reason" => "No se pudo eliminar el borrador."
                    ];
                    continue;
                }

                // Registrar en la bitácora de auditoría
                if (function_exists('RegistrarBitacoraAccion')) {
                    RegistrarBitacoraAccion(
                        $usuarioId,
                        $sesionId,
                        'PRODUCTO_BORRADORES',
                        'ELIMINAR',
                        $idInt,
                        "Eliminación masiva del borrador '{$nombreBorrador}'.",
                        $borrador,
                        ['id' => $idInt, 'usuario_id' => $usuarioId, 'eliminado' => true]
                    );
                }

                $processed[] = [
                    "id"     => $idInt,
                    "nombre" => $nombreBorrador
                ];
            } catch (Throwable $itemError) {
                error_log("Error al eliminar borrador ID {$idInt} en proceso masivo: " . $itemError->getMessage());
                $failed[] = [
                    "id"     => $idInt,
                    "nombre" => "Borrador ID: {$idInt}",
                    "reason" => "Error al intentar eliminar el borrador."
                ];
            }
        }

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

        JsonResponse::success("Proceso de eliminación completado.", $dataRespuesta, 200);
    } catch (Throwable $e) {
        error_log("Error crítico al eliminar borradores masivamente: " . $e->getMessage());
        JsonResponse::error('Ocurrió un error inesperado al procesar la eliminación: ' . strtolower($e->getMessage()), null, 500);
    }
}

function Buscar_Productos_Servicio(): void
{
    try {
        $q = trim((string)($_POST['q'] ?? $_GET['q'] ?? ''));
        $limite = max(1, min(50, (int)($_POST['limite'] ?? $_GET['limite'] ?? 15)));

        $camposRaw = $_POST['campos'] ?? $_GET['campos'] ?? ['id', 'codigo', 'sku', 'nombre', 'imagen', 'precio'];
        if (is_string($camposRaw)) {
            $camposSolicitados = array_values(array_filter(array_map('trim', explode(',', $camposRaw))));
        } elseif (is_array($camposRaw)) {
            $camposSolicitados = array_values(array_filter(array_map(static fn($c) => trim((string)$c), $camposRaw)));
        } else {
            $camposSolicitados = ['id', 'codigo', 'sku', 'nombre', 'imagen', 'precio'];
        }

        $excluirRaw = $_POST['excluir_ids'] ?? $_GET['excluir_ids'] ?? [];
        $excluirIds = [];
        if (is_string($excluirRaw) && $excluirRaw !== '') {
            foreach (explode(',', $excluirRaw) as $idStr) {
                $idNum = (int)trim($idStr);
                if ($idNum > 0) $excluirIds[] = $idNum;
            }
        } elseif (is_array($excluirRaw)) {
            foreach ($excluirRaw as $idItem) {
                $idNum = (int)$idItem;
                if ($idNum > 0) $excluirIds[] = $idNum;
            }
        }
        $excluirIds = array_values(array_unique($excluirIds));

        $where = ['p.Habilitado = 1'];
        $params = [];

        if ($q !== '') {
            $like = '%' . $q . '%';
            $where[] = '(
                p.Codigo LIKE :q_codigo
                OR p.SKU LIKE :q_sku
                OR p.Nombre LIKE :q_nombre
                OR EXISTS (
                    SELECT 1
                    FROM producto_precios_config ppc_s
                    INNER JOIN producto_precios_presentaciones ppp_s
                        ON ppp_s.precios_config_id = ppc_s.id
                    WHERE ppc_s.producto_id = p.ID
                      AND ppp_s.habilitado = 1
                      AND ppp_s.codigo LIKE :q_pres_codigo
                )
            )';
            $params[':q_codigo'] = $like;
            $params[':q_sku'] = $like;
            $params[':q_nombre'] = $like;
            $params[':q_pres_codigo'] = $like;
        }

        if (!empty($excluirIds)) {
            $placeholders = [];
            foreach ($excluirIds as $idx => $idExc) {
                $ph = ':exc_' . $idx;
                $placeholders[] = $ph;
                $params[$ph] = $idExc;
            }
            $where[] = 'p.ID NOT IN (' . implode(', ', $placeholders) . ')';
        }

        $selectParts = [
            'p.ID AS id',
            'p.Codigo AS codigo',
            'p.SKU AS sku',
            'p.Nombre AS nombre'
        ];

        if (in_array('descripcion', $camposSolicitados, true)) {
            $selectParts[] = 'p.Descripcion AS descripcion';
        }
        if (in_array('categoria', $camposSolicitados, true) || in_array('categoria_id', $camposSolicitados, true)) {
            $selectParts[] = 'p.ID_Categoria AS categoria_id';
        }
        if (in_array('marca', $camposSolicitados, true) || in_array('marca_id', $camposSolicitados, true)) {
            $selectParts[] = 'p.ID_Marca AS marca_id';
        }
        if (in_array('imagen', $camposSolicitados, true) || in_array('imagen_principal', $camposSolicitados, true)) {
            $selectParts[] = "(
                SELECT COALESCE(NULLIF(img.Url_Publica, ''), img.Ruta_Archivo)
                FROM producto_imagenes img
                WHERE img.ID_Producto = p.ID
                  AND img.Habilitado = 1
                ORDER BY img.Es_Portada DESC, img.Orden ASC, img.ID ASC
                LIMIT 1
            ) AS imagen";
        }
        if (in_array('precio', $camposSolicitados, true) || in_array('precio_base', $camposSolicitados, true)) {
            $selectParts[] = "(
                SELECT ppp.precio_final
                FROM producto_precios_config ppc
                INNER JOIN producto_precios_presentaciones ppp
                    ON ppp.precios_config_id = ppc.id
                WHERE ppc.producto_id = p.ID
                  AND ppp.habilitado = 1
                ORDER BY ppp.piezas ASC, ppp.id ASC
                LIMIT 1
            ) AS precio";
        }
        if (in_array('presentacion', $camposSolicitados, true) || in_array('presentacion_base', $camposSolicitados, true)) {
            $selectParts[] = "(
                SELECT ppp.nombre
                FROM producto_precios_config ppc
                INNER JOIN producto_precios_presentaciones ppp
                    ON ppp.precios_config_id = ppc.id
                WHERE ppc.producto_id = p.ID
                  AND ppp.habilitado = 1
                ORDER BY ppp.piezas ASC, ppp.id ASC
                LIMIT 1
            ) AS presentacion";
        }

        $sql = "SELECT
                    " . implode(",\n                    ", $selectParts) . "
                FROM productos p
                WHERE " . implode(' AND ', $where) . "
                ORDER BY p.ID DESC
                LIMIT {$limite}";

        $productos = Consultar_PDO($sql, $params);

        if (!is_array($productos)) {
            JsonResponse::error("No se pudo obtener el listado de productos.", null, 500);
            return;
        }

        if (empty($productos)) {
            JsonResponse::success("No se encontraron productos registrados", [], 200);
            return;
        }

        JsonResponse::success("Productos obtenidos correctamente", $productos, 200);
    } catch (Throwable $e) {
        error_log("Error crítico al buscar productos: " . $e->getMessage());
        JsonResponse::error("Ocurrió un error inesperado al consultar los productos.", $e->getMessage(), 500);
    }
}


function Obtener_Productos_Paginados(array $params = []): void
{
    try {
        if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
            session_start();
        }

        $pdo = Conexion();

        $usuarioId = (int) ($_SESSION['usuario']['id'] ?? $_SESSION['usuario']['ID'] ?? $_SESSION['usuario_id'] ?? 0);
        if ($usuarioId <= 0) {
            JsonResponse::error('No hay una sesión de usuario activa.', null, 401);
            return;
        }

        if (function_exists('TienePermiso') && !TienePermiso($pdo, 'ver_productos')) {
            JsonResponse::error('No cuentas con los permisos necesarios para consultar productos.', null, 403);
            return;
        }

        $vistasPermitidas = ['precios', 'empaque', 'existencias', 'ubicacion', 'relacionados', 'detalle', 'fiscal'];
        $vistaRaw = strtolower(trim((string) ($params['vista'] ?? ($params['vista_preferida'] ?? 'precios'))));
        $vistaActiva = in_array($vistaRaw, $vistasPermitidas, true) ? $vistaRaw : 'precios';

        $resultado = match ($vistaActiva) {
            'precios'      => Obtener_Productos_Vista_Precios($pdo, $params),
            'empaque'      => Obtener_Productos_Vista_Empaque($pdo, $params),
            'existencias'  => Obtener_Productos_Vista_Existencias($pdo, $params),
            'ubicacion'    => Obtener_Productos_Vista_Ubicacion($pdo, $params),
            'relacionados' => Obtener_Productos_Vista_Relacionados($pdo, $params),
            'detalle'      => Obtener_Productos_Vista_Detalle($pdo, $params),
            'fiscal'       => Obtener_Productos_Vista_Fiscal($pdo, $params),
        };

        JsonResponse::success('Productos obtenidos correctamente.', [
            'sinDatos'      => empty($resultado['datos']),
            'datos'         => $resultado['datos'],
            'todos_los_ids' => $resultado['todos_los_ids'],
            'vista'         => $vistaActiva,
            'paginacion'    => $resultado['paginacion']
        ], 200);
    } catch (Throwable $e) {
        error_log('Error crítico en Obtener_Productos_Paginados: ' . $e->getMessage());
        JsonResponse::error('Ocurrió un error al obtener los productos.', $e->getMessage(), 500);
    }
}