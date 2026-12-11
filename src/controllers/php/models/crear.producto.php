<?php

/**
 * Excepción controlada para abortar el guardado completo y revertir la transacción.
 */
class ProductoGuardadoException extends RuntimeException
{
    private mixed $errorData;
    private int $httpCode;

    public function __construct(string $message, mixed $errorData = null, int $httpCode = 422, ?Throwable $previous = null)
    {
        parent::__construct($message, $httpCode, $previous);
        $this->errorData = $errorData;
        $this->httpCode = $httpCode;
    }

    public function getErrorData(): mixed
    {
        return $this->errorData;
    }

    public function getHttpCode(): int
    {
        return $this->httpCode;
    }
}

/**
 * Asegura que el helper de auditoría (`RegistrarBitacoraAccion`) esté disponible.
 *
 * @return void
 */
function _Asegurar_Helper_Auditoria_Producto(): void
{
    if (function_exists('RegistrarBitacoraAccion')) {
        return;
    }

    $rutaHelper = __DIR__ . '/../helpers/auditoria.php';
    if (is_file($rutaHelper)) {
        require_once $rutaHelper;
    }
}

/**
 * Obtiene una instancia PDO activa si el proyecto expone un helper o variable global.
 *
 * @return PDO|null
 */
function _Obtener_Instancia_PDO_Producto(): ?PDO
{
    if (function_exists('Conexion')) {
        $conn = Conexion();
        if ($conn instanceof PDO) {
            return $conn;
        }
    }

    foreach (['Obtener_PDO', 'Conexion_PDO', 'Obtener_Conexion_PDO', 'getPDO'] as $fn) {
        if (function_exists($fn)) {
            $conn = $fn();
            if ($conn instanceof PDO) {
                return $conn;
            }
        }
    }

    foreach (['pdo', 'conexion', 'conn', 'db'] as $varName) {
        if (isset($GLOBALS[$varName]) && $GLOBALS[$varName] instanceof PDO) {
            return $GLOBALS[$varName];
        }
    }

    return null;
}

/**
 * Inicia una transacción segura en la base de datos.
 *
 * @return bool Indica si se inició una transacción nueva en este nivel.
 */
function _Iniciar_Transaccion_Producto(): bool
{
    $pdo = _Obtener_Instancia_PDO_Producto();
    if ($pdo instanceof PDO) {
        if ($pdo->inTransaction()) {
            return false;
        }
        return $pdo->beginTransaction();
    }

    Consultar_PDO('START TRANSACTION');
    return true;
}

/**
 * Confirma (COMMIT) la transacción activa.
 *
 * @param bool $iniciadaAqui
 * @return void
 */
function _Confirmar_Transaccion_Producto(bool $iniciadaAqui): void
{
    if (!$iniciadaAqui) {
        return;
    }

    $pdo = _Obtener_Instancia_PDO_Producto();
    if ($pdo instanceof PDO) {
        if ($pdo->inTransaction()) {
            $pdo->commit();
        }
        return;
    }

    Consultar_PDO('COMMIT');
}

/**
 * Revierte (ROLLBACK) la transacción activa si ocurre un error.
 *
 * @param bool $iniciadaAqui
 * @return void
 */
function _Revertir_Transaccion_Producto(bool $iniciadaAqui): void
{
    if (!$iniciadaAqui) {
        return;
    }

    try {
        $pdo = _Obtener_Instancia_PDO_Producto();
        if ($pdo instanceof PDO) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            return;
        }

        Consultar_PDO('ROLLBACK');
    } catch (Throwable $rollbackError) {
        error_log('Error al hacer ROLLBACK en Guardar_Producto_Completo: ' . $rollbackError->getMessage());
    }
}

/**
 * Asegura que la sesión PHP esté activa antes de leer datos de sesión.
 */
function _Asegurar_Sesion_Activa(): void
{
    if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
        session_start();
    }
}

/**
 * Obtiene el ID de la sesión activa desde los datos enviados o $_SESSION.
 *
 * @param array $datos
 * @return int|null
 */
function _Obtener_Sesion_Id_Producto(array $datos = []): ?int
{
    _Asegurar_Sesion_Activa();

    $sesionRaw = $_SESSION['sesion_id']
        ?? $_SESSION['id_sesion']
        ?? $_SESSION['usuario']['sesion_id']
        ?? $datos['sesion_id']
        ?? null;

    return ($sesionRaw !== null && is_numeric($sesionRaw) && (int)$sesionRaw > 0)
        ? (int)$sesionRaw
        : null;
}

/**
 * Obtiene el ID del usuario actual desde $_SESSION o desde los datos enviados.
 *
 * @param array $datos
 * @return int|null
 */
function _Obtener_Usuario_Id_Producto(array $datos = []): ?int
{
    _Asegurar_Sesion_Activa();

    $usuarioRaw = $_SESSION['usuario']['id']
        ?? $_SESSION['usuario']['ID']
        ?? $_SESSION['usuario_id']
        ?? $_SESSION['id_usuario']
        ?? $datos['usuario_id']
        ?? null;

    return ($usuarioRaw !== null && is_numeric($usuarioRaw) && (int)$usuarioRaw > 0)
        ? (int)$usuarioRaw
        : null;
}

/**
 * Obtiene el ID de la sucursal actual desde los datos enviados o desde $_SESSION['usuario']['sucursal_actual'].
 *
 * @param array $datos
 * @return int|null
 */
function _Obtener_Sucursal_Actual_Producto(array $datos): ?int
{
    _Asegurar_Sesion_Activa();

    $sucursalRaw = $datos['sucursal_actual']
        ?? $datos['sucursal_default_id']
        ?? $datos['ID_Sucursal']
        ?? $_SESSION['usuario']['sucursal_actual']
        ?? $_SESSION['usuario']['sucursal_id']
        ?? $_SESSION['sucursal_default_id']
        ?? null;

    return ($sucursalRaw !== null && is_numeric($sucursalRaw) && (int)$sucursalRaw > 0)
        ? (int)$sucursalRaw
        : null;
}

/**
 * Obtiene el ID del borrador asociado al guardado desde múltiples rutas posibles.
 *
 * @param array $datos
 * @return int
 */
function _Obtener_Borrador_Id_Producto(array $datos): int
{
    $datosAnidados = $datos['datos'] ?? null;
    if (is_string($datosAnidados) && trim($datosAnidados) !== '') {
        $tmp = json_decode($datosAnidados, true);
        $datosAnidados = (json_last_error() === JSON_ERROR_NONE && is_array($tmp)) ? $tmp : [];
    } elseif (!is_array($datosAnidados)) {
        $datosAnidados = [];
    }

    $candidatos = [
        $datos['id_borrador'] ?? null,
        $datos['borrador_id'] ?? null,
        $datos['ID_Borrador'] ?? null,
        $datos['draft_id'] ?? null,
        $datos['borrador']['id_borrador'] ?? null,
        $datos['borrador']['borrador_id'] ?? null,
        $datos['borrador']['ID'] ?? null,
        $datos['borrador']['id'] ?? null,
        $datosAnidados['id_borrador'] ?? null,
        $datosAnidados['borrador_id'] ?? null,
    ];

    foreach ($candidatos as $raw) {
        if ($raw !== null && is_numeric($raw) && (int)$raw > 0) {
            return (int)$raw;
        }
    }

    return 0;
}

/**
 * Elimina el borrador de `producto_borradores` una vez completado el guardado.
 *
 * @param array    $datos
 * @param int|null $usuarioId
 * @return array
 */
function _Eliminar_Borrador_Producto_Guardado(array $datos, ?int $usuarioId): array
{
    $borradorId = _Obtener_Borrador_Id_Producto($datos);

    if ($borradorId <= 0) {
        $codigo = trim((string)($datos['codigo'] ?? $datos['Codigo'] ?? ''));

        if ($usuarioId !== null && $usuarioId > 0 && $codigo !== '') {
            $filas = Consultar_PDO(
                "SELECT ID FROM producto_borradores
                 WHERE usuario_id = :usuario_id AND codigo = :codigo AND estado = 'activo'
                 ORDER BY ID DESC LIMIT 1",
                [
                    ':usuario_id' => $usuarioId,
                    ':codigo'     => $codigo
                ]
            );
            if (!empty($filas[0]['ID'])) {
                $borradorId = (int)$filas[0]['ID'];
            }
        } elseif ($usuarioId !== null && $usuarioId > 0) {
            $filas = Consultar_PDO(
                "SELECT ID FROM producto_borradores
                 WHERE usuario_id = :usuario_id AND estado = 'activo'
                 ORDER BY fecha_actualizacion DESC, ID DESC LIMIT 1",
                [':usuario_id' => $usuarioId]
            );
            if (!empty($filas[0]['ID'])) {
                $borradorId = (int)$filas[0]['ID'];
            }
        }
    }

    if ($borradorId <= 0) {
        return [
            'eliminado'   => false,
            'borrador_id' => null,
            'motivo'      => 'no_encontrado'
        ];
    }

    Consultar_PDO(
        'DELETE FROM producto_borradores WHERE ID = :id',
        [':id' => $borradorId]
    );

    return [
        'eliminado'   => true,
        'borrador_id' => $borradorId
    ];
}

/**
 * Mueve los archivos de imagen de `uploads/borradores/{borradorId}` a `uploads/productos/{productoId}`
 * tras confirmar el guardado del producto, limpiando la carpeta del borrador si queda vacía.
 *
 * @param int $borradorId
 * @param int $productoId
 * @return array
 */
function _Mover_Imagenes_Borrador_A_Producto(int $borradorId, int $productoId): array
{
    if ($borradorId <= 0 || $productoId <= 0) {
        return [
            'movidas'      => 0,
            'archivos'     => [],
            'borrador_id'  => $borradorId > 0 ? $borradorId : null,
            'producto_id'  => $productoId
        ];
    }

    $raizUploads = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'uploads';
    $dirOrigen = $raizUploads . DIRECTORY_SEPARATOR . 'borradores' . DIRECTORY_SEPARATOR . $borradorId;

    if (!is_dir($dirOrigen)) {
        return [
            'movidas'      => 0,
            'archivos'     => [],
            'borrador_id'  => $borradorId,
            'producto_id'  => $productoId
        ];
    }

    $dirDestino = $raizUploads . DIRECTORY_SEPARATOR . 'productos' . DIRECTORY_SEPARATOR . $productoId;
    if (!is_dir($dirDestino) && !mkdir($dirDestino, 0775, true) && !is_dir($dirDestino)) {
        error_log("No se pudo crear el directorio destino de imágenes de producto: {$dirDestino}");
        return [
            'movidas'      => 0,
            'archivos'     => [],
            'borrador_id'  => $borradorId,
            'producto_id'  => $productoId,
            'error'        => 'no_se_pudo_crear_destino'
        ];
    }

    $archivosMovidos = [];
    $entradas = scandir($dirOrigen);
    if (is_array($entradas)) {
        foreach ($entradas as $entrada) {
            if ($entrada === '.' || $entrada === '..') {
                continue;
            }

            $rutaOrigen = $dirOrigen . DIRECTORY_SEPARATOR . $entrada;
            if (!is_file($rutaOrigen)) {
                continue;
            }

            $nombreSeguro = basename($entrada);
            $rutaDestino = $dirDestino . DIRECTORY_SEPARATOR . $nombreSeguro;

            if (file_exists($rutaDestino)) {
                $info = pathinfo($nombreSeguro);
                $ext = isset($info['extension']) && $info['extension'] !== '' ? '.' . $info['extension'] : '';
                $nombreDestino = ($info['filename'] ?? 'img') . '_' . uniqid('', true) . $ext;
                $rutaDestino = $dirDestino . DIRECTORY_SEPARATOR . $nombreDestino;
            } else {
                $nombreDestino = $nombreSeguro;
            }

            if (@rename($rutaOrigen, $rutaDestino)) {
                $archivosMovidos[] = $nombreDestino;
            } elseif (@copy($rutaOrigen, $rutaDestino)) {
                @unlink($rutaOrigen);
                $archivosMovidos[] = $nombreDestino;
            } else {
                error_log("No se pudo mover imagen de borrador a producto: {$rutaOrigen} -> {$rutaDestino}");
            }
        }
    }

    // Eliminar carpeta del borrador si ya no contiene archivos o subdirectorios
    $restantes = scandir($dirOrigen);
    if (is_array($restantes) && count(array_diff($restantes, ['.', '..'])) === 0) {
        @rmdir($dirOrigen);
    }

    return [
        'movidas'     => count($archivosMovidos),
        'archivos'    => $archivosMovidos,
        'borrador_id' => $borradorId,
        'producto_id' => $productoId
    ];
}

/**
 * Función central (1 parámetro): valida sesión y permiso `crear_productos`,
 * unifica datos y sesión, ejecuta secciones en orden dentro de una transacción,
 * elimina el borrador si existía, mueve imágenes a `productos`, registra bitácora y responde mediante JsonResponse.
 *
 * @param array $datos
 * @return void
 */
function Guardar_Producto_Completo(array $datos): void
{
    _Asegurar_Sesion_Activa();
    _Asegurar_Helper_Auditoria_Producto();

    if (is_string($datos['datos'] ?? null) && trim($datos['datos']) !== '') {
        $decoded = json_decode($datos['datos'], true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $datos = array_merge($decoded, $datos);
        }
    }

    // 1. Validar sesión de usuario activa y obtener su ID y Sesión ID de forma segura
    $usuarioId = (int) ($_SESSION['usuario']['id'] ?? ($_SESSION['usuario']['ID'] ?? ($_SESSION['usuario_id'] ?? ($_SESSION['id_usuario'] ?? 0))));
    $sesionId  = $_SESSION['sesion_id'] ?? ($_SESSION['id_sesion'] ?? ($_SESSION['usuario']['sesion_id'] ?? null));

    if ($usuarioId <= 0) {
        JsonResponse::error('No hay una sesión activa. Por favor, inicia sesión nuevamente.', null, 401);
        return;
    }

    // 2. Validar permiso obligatorio de registro de productos (`crear_productos`)
    $pdo = _Obtener_Instancia_PDO_Producto();

    if (function_exists('TienePermiso')) {
        $tienePermiso = TienePermiso($pdo, 'crear_productos');

        if (!$tienePermiso) {
            JsonResponse::error(
                'No cuentas con los permisos necesarios para registrar productos.',
                ['permiso_requerido' => 'crear_productos'],
                403
            );
            return;
        }
    }

    // Asegurar flujo exclusivo de registro nuevo
    unset($datos['ID'], $datos['ID_Producto'], $datos['id_producto'], $datos['producto_id'], $datos['id']);
    $datos['tipo_operacion'] = 'crear';

    $sucursalActualId = _Obtener_Sucursal_Actual_Producto($datos);
    $sesionIdNormalizada = ($sesionId !== null && is_numeric($sesionId) && (int)$sesionId > 0)
        ? (int)$sesionId
        : _Obtener_Sesion_Id_Producto($datos);

    $datos['usuario_id'] = $usuarioId;
    if ($sucursalActualId !== null) {
        $datos['sucursal_actual'] = $sucursalActualId;
    }
    if ($sesionIdNormalizada !== null) {
        $datos['sesion_id'] = $sesionIdNormalizada;
    }

    $transaccionIniciada = false;

    try {
        $transaccionIniciada = _Iniciar_Transaccion_Producto();

        $resultado = [];

        // 1. Producto base
        $base = _Guardar_Seccion_Producto_Base($datos);
        $productoId = (int)($base['producto_id'] ?? 0);
        if ($productoId <= 0) {
            throw new ProductoGuardadoException(
                'No se obtuvo un ID de producto válido al guardar la sección base.',
                ['campo' => 'producto_id'],
                422
            );
        }
        $datos['ID'] = $productoId;
        $datos['ID_Producto'] = $productoId;
        $datos['id_producto'] = $productoId;
        $datos['producto_id'] = $productoId;
        $resultado['base'] = $base;

        // 2. Imágenes
        $resultado['imagenes'] = _Guardar_Seccion_Producto_Imagenes($datos);

        // 3. Empaque
        $empaque = _Guardar_Seccion_Producto_Empaque($datos);
        $datos['empaque_config_id'] = (int)($empaque['empaque_config_id'] ?? 0);
        $resultado['empaque'] = $empaque;

        // 4. Fiscal y unidades SAT
        $resultado['fiscal'] = _Guardar_Seccion_Producto_Fiscal($datos);

        // 5. Costos y presentaciones prorrateadas del producto
        $resultado['costos'] = _Guardar_Seccion_Producto_Costos($datos);

        // 6. Configuración de precios y precios por presentación
        $resultado['precios'] = _Guardar_Seccion_Producto_Precios($datos);

        // 7. Atributos dinámicos del producto
        $resultado['atributos'] = _Guardar_Seccion_Producto_Atributos($datos);

        // 8. Productos relacionados
        $resultado['relacionados'] = _Guardar_Seccion_Producto_Relacionados($datos);

        // 9. Ubicaciones por sucursal
        $resultado['sucursales'] = _Guardar_Seccion_Producto_Sucursales($datos);

        // 10. Existencias iniciales por sucursal
        $resultado['existencias'] = _Guardar_Seccion_Producto_Existencias($datos);

        // 11. Eliminar borrador asociado si existe id_borrador / borrador_id o coincidencia
        $resultado['borrador'] = _Eliminar_Borrador_Producto_Guardado($datos, $usuarioId);

        _Confirmar_Transaccion_Producto($transaccionIniciada);

        // 12. Mover imágenes de borradores a productos una vez confirmado el guardado
        $borradorIdEliminado = (int)($resultado['borrador']['borrador_id'] ?? 0);
        $resultado['imagenes_movidas'] = _Mover_Imagenes_Borrador_A_Producto($borradorIdEliminado, $productoId);

        if (function_exists('RegistrarBitacoraAccion')) {
            $nombreProducto = (string)($base['Nombre'] ?? $base['nombre'] ?? $datos['Nombre'] ?? $datos['nombre'] ?? ('ID ' . $productoId));
            $descripcionBitacora = sprintf(
                'Creó producto completo #%d (%s) en sucursal %s',
                $productoId,
                $nombreProducto,
                $sucursalActualId !== null ? '#' . $sucursalActualId : 'no especificada'
            );

            RegistrarBitacoraAccion(
                $usuarioId,
                $sesionIdNormalizada,
                'PRODUCTOS',
                'CREAR',
                $productoId,
                $descripcionBitacora,
                null,
                [
                    'producto_id'      => $productoId,
                    'sucursal_actual'  => $sucursalActualId,
                    'borrador_id'      => $borradorIdEliminado > 0 ? $borradorIdEliminado : null,
                    'imagenes_movidas' => $resultado['imagenes_movidas']['movidas'] ?? 0,
                    'secciones'        => array_keys($resultado)
                ]
            );
        }

        JsonResponse::success(
            'Información del producto guardada correctamente.',
            [
                'ID'              => $productoId,
                'producto_id'     => $productoId,
                'usuario_id'      => $usuarioId,
                'sucursal_actual' => $sucursalActualId,
                'secciones'       => $resultado
            ]
        );
    } catch (ProductoGuardadoException $e) {
        _Revertir_Transaccion_Producto($transaccionIniciada);
        error_log('Error controlado en Guardar_Producto_Completo: ' . $e->getMessage());
        JsonResponse::error(
            $e->getMessage(),
            $e->getErrorData(),
            $e->getHttpCode()
        );
    } catch (Throwable $e) {
        _Revertir_Transaccion_Producto($transaccionIniciada);
        error_log('Error en Guardar_Producto_Completo: ' . $e->getMessage());
        JsonResponse::error(
            'No se pudo completar el guardado del producto; se revirtieron los cambios.',
            $e->getMessage(),
            500
        );
    }
}