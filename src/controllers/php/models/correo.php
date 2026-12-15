<?php

declare(strict_types=1);

if (function_exists('ob_get_level') && function_exists('ob_start') && ob_get_level() === 0) {
    @ob_start();
}

require_once __DIR__ . '/../services/IonosSyncService.php';

/** Carpetas que se sincronizan con la acción `sincronizar_todas`. */
const CORREO_IONOS_CARPETAS_SYNC = ['inbox', 'sent', 'drafts', 'spam', 'trash'];

/** Máximo de correos que se pide importar por carpeta en una sola sincronización. */
const CORREO_IONOS_LIMITE_MAX = 200;

/**
 * Limpia errores/alertas pendientes de la extensión IMAP y cualquier salida previa en búfer.
 */
function Correo_Ionos_LimpiarBuffersImap(): void
{
    if (function_exists('imap_errors')) {
        @imap_errors();
    }
    if (function_exists('imap_alerts')) {
        @imap_alerts();
    }
    if (function_exists('ob_get_level') && function_exists('ob_end_clean')) {
        while (ob_get_level() > 0) {
            @ob_end_clean();
        }
    }
}

/**
 * Carga y valida la configuración IMAP desde config/imap.php.
 *
 * @return array<string, mixed>
 */
function Correo_Ionos_ObtenerConfig(): array
{
    $rutaConfigImap = __DIR__ . '/../../../config/imap.php';
    if (!file_exists($rutaConfigImap)) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('El archivo de configuración IMAP no existe en el servidor.', null, 200);
    }

    $imapConfig = include $rutaConfigImap;

    if (
        !is_array($imapConfig) ||
        empty($imapConfig['host']) ||
        empty($imapConfig['user']) ||
        empty($imapConfig['pass'])
    ) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('La configuración IMAP no está completa (host, user, pass).', null, 200);
    }

    return $imapConfig;
}

/**
 * Obtiene el ID de usuario actual desde sesión o petición.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerUsuarioId(array $data = []): int
{
    if (session_status() === PHP_SESSION_NONE) {
        @session_start();
    }

    $id = $_SESSION['usuario_id']
        ?? ($_SESSION['id_usuario']
        ?? ($data['usuario_id']
        ?? ($_GET['usuario_id'] ?? 0)));

    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }

    return is_numeric($id) ? max(0, (int) $id) : 0;
}

/**
 * Límite de correos a importar por carpeta (entre 1 y CORREO_IONOS_LIMITE_MAX).
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerLimite(array $data = []): int
{
    if (isset($data['limite']) && is_numeric($data['limite'])) {
        return min(CORREO_IONOS_LIMITE_MAX, max(1, (int) $data['limite']));
    }

    return 30;
}

/**
 * Indica si se pidió reimportar todo ignorando el último UID guardado.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerForzar(array $data = []): bool
{
    return !empty($data['forzar']) || !empty($_GET['forzar']);
}

/**
 * Instancia IonosSyncService apuntando a punto_1/storage.
 */
function Correo_Ionos_CrearServicio(?array $imapConfig = null): IonosSyncService
{
    $config = $imapConfig ?? Correo_Ionos_ObtenerConfig();
    $storageDir = realpath(__DIR__ . '/../../../../storage') ?: (__DIR__ . '/../../../../storage');

    return new IonosSyncService(
        $config,
        $storageDir,
        '/storage'
    );
}

/**
 * Consulta la fecha de última actualización por carpeta en correo_ionos_sync.
 *
 * @return array<string, array{ultima_sync: mixed, estado_sync: string}>
 */
function Correo_Ionos_ObtenerFechasSync(int $usuarioId): array
{
    $filasSync = Consultar_PDO(
        'SELECT carpeta, ultima_sync, estado_sync FROM correo_ionos_sync WHERE usuario_id = :usuario_id',
        [':usuario_id' => $usuarioId]
    );

    $syncPorCarpeta = [];
    foreach (is_array($filasSync) ? $filasSync : [] as $filaSync) {
        $slugSync = strtolower(trim((string) ($filaSync['carpeta'] ?? '')));
        if ($slugSync !== '') {
            $syncPorCarpeta[$slugSync] = [
                'ultima_sync' => $filaSync['ultima_sync'] ?? null,
                'estado_sync' => (string) ($filaSync['estado_sync'] ?? 'ok'),
            ];
        }
    }

    return $syncPorCarpeta;
}

/**
 * Sincroniza una carpeta de IONOS hacia la base de datos.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Sincronizar(array $data = []): void
{
    try {
        @set_time_limit(180);

        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $carpetaRaw = (string) ($data['carpeta'] ?? ($_GET['carpeta'] ?? 'inbox'));
        $carpeta = strtolower(trim($carpetaRaw));
        if ($carpeta === '') {
            $carpeta = 'inbox';
        }

        $limite = Correo_Ionos_ObtenerLimite($data);
        $forzar = Correo_Ionos_ObtenerForzar($data);

        $service = Correo_Ionos_CrearServicio();
        $resSync = $service->sincronizarCarpeta($usuarioId, $carpeta, $limite, $forzar);
        if (method_exists($service, 'cerrar')) {
            $service->cerrar();
        }

        if (!is_array($resSync)) {
            $resSync = [];
        }
        $resSync['ultima_sync'] = $resSync['ultima_sync'] ?? date('Y-m-d H:i:s');

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Sincronización IMAP completada.', $resSync, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error en el servicio de correo IMAP: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Sincroniza todas las carpetas con UNA sola conexión IMAP.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_SincronizarTodas(array $data = []): void
{
    try {
        @set_time_limit(300);

        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $limite = Correo_Ionos_ObtenerLimite($data);
        $forzar = Correo_Ionos_ObtenerForzar($data);

        $service = Correo_Ionos_CrearServicio();
        $resultado = $service->sincronizarVarias(
            $usuarioId,
            CORREO_IONOS_CARPETAS_SYNC,
            $limite,
            $forzar
        );
        if (method_exists($service, 'cerrar')) {
            $service->cerrar();
        }

        if (!is_array($resultado)) {
            $resultado = [];
        }
        $resultado['sync_carpetas'] = Correo_Ionos_ObtenerFechasSync($usuarioId);

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Sincronización IMAP completada.', $resultado, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error en el servicio de correo IMAP: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Lista mensajes almacenados en BD para una carpeta y filtro de búsqueda.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Listar(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $carpeta = (string) ($data['carpeta'] ?? ($_GET['carpeta'] ?? 'inbox'));
        $buscar = trim((string) ($data['buscar'] ?? ($_GET['buscar'] ?? '')));
        $carpetaFiltro = strtolower(trim($carpeta));

        $sql = 'SELECT id, carpeta, imap_uid, message_id, de_texto, de_email, para_texto, asunto, snippet, leido, destacado, tiene_adjuntos, fecha_mensaje
                FROM correo_ionos_mensajes
                WHERE usuario_id = :usuario_id';
        $params = [':usuario_id' => $usuarioId];

        if ($carpetaFiltro === 'starred') {
            $sql .= ' AND destacado = 1 AND carpeta != :papelera';
            $params[':papelera'] = 'trash';
        } elseif ($carpetaFiltro !== '' && $carpetaFiltro !== 'all') {
            $sql .= ' AND carpeta = :carpeta';
            $params[':carpeta'] = $carpetaFiltro;
        }

        if ($buscar !== '') {
            $sql .= ' AND (asunto LIKE :b1 OR de_texto LIKE :b2 OR de_email LIKE :b3 OR cuerpo_texto LIKE :b4)';
            $like = '%' . $buscar . '%';
            $params[':b1'] = $like;
            $params[':b2'] = $like;
            $params[':b3'] = $like;
            $params[':b4'] = $like;
        }

        $sql .= ' ORDER BY fecha_mensaje DESC, id DESC LIMIT 100';
        $resultado = Consultar_PDO($sql, $params);
        $mensajes = is_array($resultado) ? $resultado : [];
        $syncPorCarpeta = Correo_Ionos_ObtenerFechasSync($usuarioId);

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Mensajes cargados.', [
            'mensajes'      => $mensajes,
            'total'         => count($mensajes),
            'sync_carpetas' => $syncPorCarpeta,
        ], 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al listar correos: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Obtiene los mensajes no leídos almacenados en BD para la carpeta inbox.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_ObtenerNoLeidos(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $carpeta = 'inbox';
        $limite = (isset($data['limite']) && is_numeric($data['limite']))
            ? min(CORREO_IONOS_LIMITE_MAX, max(1, (int) $data['limite']))
            : 50;

        $sql = 'SELECT id, carpeta, imap_uid, message_id, de_texto, de_email, para_texto, asunto, snippet, leido, destacado, tiene_adjuntos, fecha_mensaje
                FROM correo_ionos_mensajes
                WHERE usuario_id = :usuario_id
                  AND carpeta = :carpeta
                  AND (leido = 0 OR leido IS NULL)
                ORDER BY fecha_mensaje DESC, id DESC
                LIMIT ' . $limite;

        $resultado = Consultar_PDO($sql, [
            ':usuario_id' => $usuarioId,
            ':carpeta'    => $carpeta,
        ]);
        $mensajes = is_array($resultado) ? $resultado : [];

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Mensajes no leídos cargados.', [
            'carpeta'  => $carpeta,
            'mensajes' => $mensajes,
            'total'    => count($mensajes),
        ], 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al obtener mensajes no leídos: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Obtiene un mensaje por ID y sus registros reales en correo_ionos_adjuntos.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Obtener(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $id = (int) ($data['id'] ?? ($data['mensaje_id'] ?? ($_GET['id'] ?? 0)));
        if ($id <= 0) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('ID de mensaje inválido.', null, 200);
        }

        $filas = Consultar_PDO(
            'SELECT * FROM correo_ionos_mensajes WHERE id = :id AND usuario_id = :usuario_id LIMIT 1',
            [':id' => $id, ':usuario_id' => $usuarioId]
        );
        if (empty($filas)) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('Mensaje no encontrado.', null, 200);
        }

        $mensaje = $filas[0];
        $adjuntos = Consultar_PDO(
            'SELECT id, mensaje_id, nombre_original, nombre_guardado, ruta_relativa, url_publica, mime_type, tamano_bytes, es_inline, cid
             FROM correo_ionos_adjuntos
             WHERE mensaje_id = :mensaje_id
             ORDER BY es_inline ASC, id ASC',
            [':mensaje_id' => (int) $mensaje['id']]
        );
        $mensaje['adjuntos'] = is_array($adjuntos) ? $adjuntos : [];

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Mensaje cargado.', $mensaje, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al obtener el correo: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Marca un mensaje como leído en BD y, si aplica, en IONOS IMAP.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_MarcarLeido(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $id = (int) ($data['id'] ?? ($data['mensaje_id'] ?? 0));
        $leido = isset($data['leido']) ? ((int) (bool) $data['leido']) : 1;

        if ($id <= 0) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('ID de mensaje inválido.', null, 200);
        }

        $filas = Consultar_PDO(
            'SELECT id, carpeta, imap_uid FROM correo_ionos_mensajes WHERE id = :id AND usuario_id = :usuario_id LIMIT 1',
            [':id' => $id, ':usuario_id' => $usuarioId]
        );
        if (empty($filas)) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('Mensaje no encontrado.', null, 200);
        }

        $mensaje = $filas[0];
        $carpeta = (string) ($mensaje['carpeta'] ?? ($data['carpeta'] ?? 'inbox'));
        $imapUid = (int) ($mensaje['imap_uid'] ?? 0);

        Consultar_PDO(
            'UPDATE correo_ionos_mensajes SET leido = :leido WHERE id = :id AND usuario_id = :usuario_id',
            [
                ':leido'      => $leido,
                ':id'         => $id,
                ':usuario_id' => $usuarioId,
            ]
        );

        $service = Correo_Ionos_CrearServicio();
        if ($imapUid > 0 && method_exists($service, 'marcarLeido')) {
            $service->marcarLeido($carpeta, $imapUid, $leido === 1);
        }
        if (method_exists($service, 'cerrar')) {
            $service->cerrar();
        }

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Estado de lectura actualizado.', [
            'id'    => $id,
            'leido' => $leido,
        ], 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al actualizar estado de lectura: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Elimina uno o varios mensajes seleccionados del usuario (y en IONOS IMAP si aplica).
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_EliminarMensajes(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $idsBrutos = $data['ids'] ?? ($data['id'] ?? ($data['mensaje_id'] ?? []));

        if (!is_array($idsBrutos)) {
            $idsBrutos = [$idsBrutos];
        }

        $ids = array_values(array_unique(array_filter(array_map(
            static fn ($v) => is_numeric($v) ? (int) $v : 0,
            $idsBrutos
        ), static fn (int $v) => $v > 0)));

        if (empty($ids)) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('No se proporcionaron IDs válidos para eliminar.', null, 200);
        }

        $placeholders = [];
        $params = [':usuario_id' => $usuarioId];
        foreach ($ids as $idx => $msgId) {
            $key = ':id_' . $idx;
            $placeholders[] = $key;
            $params[$key] = $msgId;
        }
        $inSql = implode(', ', $placeholders);

        $filas = Consultar_PDO(
            "SELECT id, carpeta, imap_uid FROM correo_ionos_mensajes WHERE usuario_id = :usuario_id AND id IN ({$inSql})",
            $params
        );
        $registros = is_array($filas) ? $filas : [];

        if (!empty($registros)) {
            $service = Correo_Ionos_CrearServicio();
            if (method_exists($service, 'eliminarMensajes')) {
                $service->eliminarMensajes($registros);
            }
            if (method_exists($service, 'cerrar')) {
                $service->cerrar();
            }

            $adjPlaceholders = [];
            $adjParams = [];
            foreach ($registros as $idx => $reg) {
                $key = ':mid_' . $idx;
                $adjPlaceholders[] = $key;
                $adjParams[$key] = (int) $reg['id'];
            }
            $adjInSql = implode(', ', $adjPlaceholders);

            Consultar_PDO(
                "DELETE FROM correo_ionos_adjuntos WHERE mensaje_id IN ({$adjInSql})",
                $adjParams
            );

            Consultar_PDO(
                "DELETE FROM correo_ionos_mensajes WHERE usuario_id = :usuario_id AND id IN ({$inSql})",
                $params
            );
        }

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Correos eliminados correctamente.', [
            'eliminados' => array_map(static fn (array $r) => (int) $r['id'], $registros),
            'total'      => count($registros),
        ], 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al eliminar correos: ' . $e->getMessage(), null, 200);
    }
}

/**
 * Devuelve un adjunto en base64 (incluyendo ruta_relativa) o descarga directa.
 *
 * @param array<string, mixed> $data
 */
function Correo_Ionos_Adjunto(array $data = []): void
{
    try {
        $usuarioId = Correo_Ionos_ObtenerUsuarioId($data);
        $adjuntoId = (int) ($data['adjunto_id'] ?? ($data['id'] ?? ($_GET['adjunto_id'] ?? ($_GET['id'] ?? 0))));
        if ($adjuntoId <= 0) {
            Correo_Ionos_LimpiarBuffersImap();
            JsonResponse::error('ID de adjunto inválido.', null, 200);
        }

        $service = Correo_Ionos_CrearServicio();
        $descargaDirecta = !empty($data['descarga']) || !empty($_GET['descarga']);
        if ($descargaDirecta) {
            $enLinea = !empty($data['inline']) || !empty($_GET['inline']);
            $service->enviarDescarga($usuarioId, $adjuntoId, $enLinea);
            return;
        }

        $info = $service->obtenerAdjuntoBase64($usuarioId, $adjuntoId);
        if (method_exists($service, 'cerrar')) {
            $service->cerrar();
        }

        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::success('Adjunto cargado.', $info, 200);
    } catch (\Throwable $e) {
        Correo_Ionos_LimpiarBuffersImap();
        JsonResponse::error('Error al obtener adjunto: ' . $e->getMessage(), null, 200);
    }
}