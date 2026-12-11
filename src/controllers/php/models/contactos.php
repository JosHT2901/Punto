<?php
function Obtener_Contactos(): array
{
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        $sesionUsuario = $_SESSION['usuario'] ?? [];
        $usuarioActualId = isset($sesionUsuario['id']) ? (int) $sesionUsuario['id'] : 0;
        $usuarioActualCorreo = strtolower(trim((string) ($sesionUsuario['correo'] ?? '')));

        $sql = "SELECT
                    contacto.id,
                    contacto.nombre,
                    contacto.email,
                    contacto.tipo
                FROM (
                    SELECT
                        u.ID AS id,
                        TRIM(CONCAT_WS(' ', u.nombre, u.apellido_paterno, u.apellido_materno)) AS nombre,
                        TRIM(u.correo) AS email,
                        'Usuario' AS tipo,
                        1 AS prioridad
                    FROM usuarios u
                    WHERE u.Habilitado = 1
                      AND u.correo IS NOT NULL
                      AND TRIM(u.correo) <> ''
                      AND u.ID <> :usuario_actual_id
                      AND (:usuario_actual_correo = '' OR LOWER(TRIM(u.correo)) <> :usuario_actual_correo_u)

                    UNION ALL

                    SELECT
                        c.ID AS id,
                        TRIM(CONCAT_WS(' ', c.Nombre, c.Apellido_Paterno, c.Apellido_Materno)) AS nombre,
                        TRIM(c.Correo) AS email,
                        'Cliente' AS tipo,
                        2 AS prioridad
                    FROM clientes c
                    WHERE c.Habilitado = 1
                      AND c.Correo IS NOT NULL
                      AND TRIM(c.Correo) <> ''
                      AND (:usuario_actual_correo_c_check = '' OR LOWER(TRIM(c.Correo)) <> :usuario_actual_correo_c)
                ) AS contacto
                INNER JOIN (
                    SELECT
                        LOWER(TRIM(email)) AS email_norm,
                        MIN(prioridad) AS min_prioridad
                    FROM (
                        SELECT TRIM(u.correo) AS email, 1 AS prioridad
                        FROM usuarios u
                        WHERE u.Habilitado = 1
                          AND u.correo IS NOT NULL
                          AND TRIM(u.correo) <> ''
                          AND u.ID <> :dedup_usuario_actual_id
                          AND (:dedup_usuario_actual_correo = '' OR LOWER(TRIM(u.correo)) <> :dedup_usuario_actual_correo_u)

                        UNION ALL

                        SELECT TRIM(c.Correo) AS email, 2 AS prioridad
                        FROM clientes c
                        WHERE c.Habilitado = 1
                          AND c.Correo IS NOT NULL
                          AND TRIM(c.Correo) <> ''
                          AND (:dedup_usuario_actual_correo_c_check = '' OR LOWER(TRIM(c.Correo)) <> :dedup_usuario_actual_correo_c)
                    ) AS base
                    GROUP BY LOWER(TRIM(email))
                ) AS dedup
                    ON LOWER(contacto.email) = dedup.email_norm
                   AND contacto.prioridad = dedup.min_prioridad
                ORDER BY contacto.nombre ASC, contacto.email ASC";

        $params = [
            ':usuario_actual_id'                => $usuarioActualId,
            ':usuario_actual_correo'            => $usuarioActualCorreo,
            ':usuario_actual_correo_u'          => $usuarioActualCorreo,
            ':usuario_actual_correo_c_check'    => $usuarioActualCorreo,
            ':usuario_actual_correo_c'          => $usuarioActualCorreo,
            ':dedup_usuario_actual_id'          => $usuarioActualId,
            ':dedup_usuario_actual_correo'      => $usuarioActualCorreo,
            ':dedup_usuario_actual_correo_u'    => $usuarioActualCorreo,
            ':dedup_usuario_actual_correo_c_check'=> $usuarioActualCorreo,
            ':dedup_usuario_actual_correo_c'    => $usuarioActualCorreo,
        ];

        $contactos = Consultar_PDO($sql, $params);

        return is_array($contactos) ? $contactos : [];
    } catch (Throwable $e) {
        error_log("Error crítico al obtener contactos para correo: " . $e->getMessage());
        return [];
    }
}