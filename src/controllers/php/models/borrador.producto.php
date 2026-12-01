<?php
function Guardar_Borrador_Producto(array $data = []): void
{
    try {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        $usuarioId = (int) (
            $_SESSION['usuario']['id']
            ?? $_SESSION['usuario']['ID']
            ?? $_SESSION['usuario_id']
            ?? $_SESSION['id_usuario']
            ?? 0
        );

        if ($usuarioId <= 0) {
            JsonResponse::error("Sesión no válida o expirada.", null, 401);
            return;
        }

        $input = !empty($data) ? $data : $_POST;
        if (empty($input) && empty($_FILES)) {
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
            $idBorrador = (int) Descifrar_Payload((string) $input['token']);
        }

        // Decodifica y normaliza `datos` como objeto/arreglo JSON
        $datosRaw = $input['datos'] ?? [];
        if (is_string($datosRaw)) {
            $dec = json_decode($datosRaw, true);
            $datosEntrantes = is_array($dec) ? $dec : [];
        } elseif (is_array($datosRaw)) {
            $datosEntrantes = $datosRaw;
        } elseif (is_object($datosRaw)) {
            $datosEntrantes = json_decode(json_encode($datosRaw), true) ?: [];
        } else {
            $datosEntrantes = [];
        }

        $codigoRaw = isset($input['codigo'])
            ? (string) $input['codigo']
            : (string) ($datosEntrantes['codigo'] ?? $datosEntrantes['identificacion']['codigo'] ?? '');
        $codigoNorm = strtoupper(trim($codigoRaw));
        $codigo = $codigoNorm !== '' ? mb_substr($codigoNorm, 0, 50) : null;

        $nombreRaw = isset($input['nombre'])
            ? (string) $input['nombre']
            : (string) ($datosEntrantes['nombre'] ?? $datosEntrantes['basicos']['nombre'] ?? '');
        $nombreNorm = strtoupper(trim($nombreRaw));
        $nombre = $nombreNorm !== '' ? mb_substr($nombreNorm, 0, 255) : null;

        $pasoActual = max(1, min(10, (int) ($input['paso_actual'] ?? $datosEntrantes['paso_actual'] ?? 1)));
        $versionFormulario = max(1, (int) ($input['version_formulario'] ?? 1));

        $estadosValidos = ['activo', 'completado', 'descartado', 'expirado'];
        $estadoInput = strtolower(trim((string) ($input['estado'] ?? 'activo')));
        $estado = in_array($estadoInput, $estadosValidos, true) ? $estadoInput : 'activo';

        $fechaExpiracion = date('Y-m-d H:i:s', strtotime('+30 days'));
        if (!empty($input['fecha_expiracion'])) {
            $ts = strtotime((string) $input['fecha_expiracion']);
            if ($ts !== false) {
                $fechaExpiracion = date('Y-m-d H:i:s', $ts);
            }
        }

        $normalizarEmpaque = static function (array $emp): array {
            $unidadBase = strtoupper(trim((string) ($emp['unidad_base'] ?? 'PIEZA'))) ?: 'PIEZA';
            $nivelesRaw = isset($emp['niveles']) && is_array($emp['niveles'])
                ? array_values($emp['niveles'])
                : [];

            $nivelesLimpiados = [];
            foreach ($nivelesRaw as $niv) {
                if (!is_array($niv)) {
                    continue;
                }
                $nivelesLimpiados[] = [
                    'nivel'            => count($nivelesLimpiados) + 1,
                    'nombre'           => strtoupper(trim((string) ($niv['nombre'] ?? ''))),
                    'cantidad'         => (int) ($niv['cantidad'] ?? 0),
                    'unidad_siguiente' => strtoupper(trim((string) ($niv['unidad_siguiente'] ?? $unidadBase))) ?: $unidadBase,
                    'piezas_total'     => (int) ($niv['piezas_total'] ?? 0),
                ];
            }

            $totalNivel1 = isset($nivelesLimpiados[0]['piezas_total'])
                ? (int) $nivelesLimpiados[0]['piezas_total']
                : (int) ($emp['total_piezas_nivel_1'] ?? 0);

            return [
                'unidad_base'          => $unidadBase,
                'niveles'              => $nivelesLimpiados,
                'total_piezas_nivel_1' => $totalNivel1,
            ];
        };

        // Reemplaza por completo cada sección enviada para no dejar residuos de arreglos anteriores
        $integrarSeccionesJSON = static function (array $base, array $entrante) use ($normalizarEmpaque): array {
            $resultado = $base;

            foreach ($entrante as $clave => $valor) {
                if (in_array((string) $clave, ['codigo', 'nombre', 'paso_actual'], true)) {
                    continue;
                }

                if ($clave === 'empaque' && is_array($valor)) {
                    $resultado['empaque'] = $normalizarEmpaque($valor);
                } else {
                    $resultado[$clave] = $valor;
                }
            }

            if (isset($resultado['empaque']) && is_array($resultado['empaque'])) {
                $resultado['empaque'] = $normalizarEmpaque($resultado['empaque']);
            }

            return $resultado;
        };

        $sincronizarGaleria = static function (int $borradorIdRef, array &$datosRef): void {
            $tieneSeccionImagenes = isset($datosRef['imagenes']) && is_array($datosRef['imagenes']);
            $tieneArchivosNuevos = !empty($_FILES['imagenes']) && is_array($_FILES['imagenes']['name']);

            if (!$tieneSeccionImagenes && !$tieneArchivosNuevos) {
                return;
            }

            $dirFisico = dirname(__DIR__, 3) . '/uploads/borradores/' . $borradorIdRef;
            $realDir = is_dir($dirFisico) ? realpath($dirFisico) : false;

            $galeriaSolicitada = ($tieneSeccionImagenes && isset($datosRef['imagenes']['galeria']) && is_array($datosRef['imagenes']['galeria']))
                ? $datosRef['imagenes']['galeria']
                : [];

            $galeriaLimpia = [];
            $archivosYaIncluidos = [];

            foreach ($galeriaSolicitada as $item) {
                if (!is_array($item)) {
                    continue;
                }
                $archivoGuardado = basename((string) ($item['archivoGuardado'] ?? ''));
                if ($archivoGuardado === '' || isset($archivosYaIncluidos[$archivoGuardado])) {
                    continue;
                }
                if (!$realDir) {
                    continue;
                }
                $rutaReal = realpath($realDir . DIRECTORY_SEPARATOR . $archivoGuardado);
                if (!$rutaReal || !str_starts_with($rutaReal, $realDir . DIRECTORY_SEPARATOR) || !is_file($rutaReal)) {
                    continue;
                }

                $archivosYaIncluidos[$archivoGuardado] = true;
                $galeriaLimpia[] = [
                    'id'              => (string) ($item['id'] ?? ('img_' . bin2hex(random_bytes(6)))),
                    'esExistente'     => true,
                    'nuevo'           => false,
                    'nombreArchivo'   => $item['nombreArchivo'] ?? $archivoGuardado,
                    'archivoGuardado' => $archivoGuardado,
                    'url'             => null,
                ];
            }

            if ($tieneArchivosNuevos) {
                if (!is_dir($dirFisico)) {
                    mkdir($dirFisico, 0775, true);
                    $realDir = realpath($dirFisico);
                }

                $total = count($_FILES['imagenes']['name']);
                for ($i = 0; $i < $total; $i++) {
                    if (($_FILES['imagenes']['error'][$i] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                        continue;
                    }
                    $tmp = (string) ($_FILES['imagenes']['tmp_name'][$i] ?? '');
                    if ($tmp === '' || !is_uploaded_file($tmp)) {
                        continue;
                    }

                    $nombreOrig = basename((string) ($_FILES['imagenes']['name'][$i] ?? "imagen_{$i}.png"));
                    $ext = strtolower(pathinfo($nombreOrig, PATHINFO_EXTENSION)) ?: 'png';
                    $nombreGuardado = 'img_' . $borradorIdRef . '_' . time() . '_' . $i . '_' . bin2hex(random_bytes(4)) . '.' . $ext;

                    if ($realDir && move_uploaded_file($tmp, $realDir . DIRECTORY_SEPARATOR . $nombreGuardado)) {
                        $archivosYaIncluidos[$nombreGuardado] = true;
                        $galeriaLimpia[] = [
                            'id'              => 'img_' . bin2hex(random_bytes(6)),
                            'esExistente'     => true,
                            'nuevo'           => false,
                            'nombreArchivo'   => $nombreOrig,
                            'archivoGuardado' => $nombreGuardado,
                            'url'             => null,
                        ];
                    }
                }
            }

            foreach ($galeriaLimpia as $idx => &$entrada) {
                $entrada['orden'] = $idx;
                $entrada['esPortada'] = ($idx === 0);
            }
            unset($entrada);

            $datosRef['imagenes'] = [
                'galeria' => $galeriaLimpia,
            ];
        };

        $codificarJSONBorrador = static function (array $payload): string {
            $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            return $json !== false ? $json : '{}';
        };

        if ($idBorrador > 0) {
            $actualRows = Consultar_PDO(
                "SELECT ID, codigo, nombre, paso_actual, estado, datos, version_formulario, version
                 FROM producto_borradores
                 WHERE ID = :id AND usuario_id = :usuario_id
                 LIMIT 1",
                [
                    ':id'         => $idBorrador,
                    ':usuario_id' => $usuarioId,
                ],
                false
            );

            $actual = is_array($actualRows) && !empty($actualRows) ? $actualRows[0] : null;

            if (!$actual) {
                JsonResponse::error("Borrador no encontrado.", null, 404);
                return;
            }

            $datosPrevios = [];
            if (!empty($actual['datos']) && is_string($actual['datos'])) {
                $decPrevio = json_decode($actual['datos'], true);
                if (is_array($decPrevio)) {
                    $datosPrevios = $decPrevio;
                }
            }

            $datosFinal = $integrarSeccionesJSON($datosPrevios, $datosEntrantes);
            $sincronizarGaleria($idBorrador, $datosFinal);

            $codigoFinal = $codigo ?? ($actual['codigo'] !== null && $actual['codigo'] !== '' ? (string) $actual['codigo'] : null);
            $nombreFinal = $nombre ?? ($actual['nombre'] !== null && $actual['nombre'] !== '' ? (string) $actual['nombre'] : null);
            $estadoFinal = !empty($input['estado']) ? $estado : ((string) ($actual['estado'] ?? 'activo') ?: 'activo');
            $versionFormFinal = !empty($input['version_formulario'])
                ? $versionFormulario
                : max(1, (int) ($actual['version_formulario'] ?? 1));
            $nuevaVersion = ((int) ($actual['version'] ?? 0)) + 1;

            $datosJson = $codificarJSONBorrador($datosFinal);

            Consultar_PDO(
                "UPDATE producto_borradores
                 SET codigo = :codigo,
                     nombre = :nombre,
                     paso_actual = :paso_actual,
                     estado = :estado,
                     datos = :datos,
                     version_formulario = :version_formulario,
                     version = :version,
                     fecha_expiracion = :fecha_expiracion
                 WHERE ID = :id AND usuario_id = :usuario_id",
                [
                    ':codigo'             => $codigoFinal,
                    ':nombre'             => $nombreFinal,
                    ':paso_actual'        => $pasoActual,
                    ':estado'             => $estadoFinal,
                    ':datos'              => $datosJson,
                    ':version_formulario' => $versionFormFinal,
                    ':version'            => $nuevaVersion,
                    ':fecha_expiracion'   => $fechaExpiracion,
                    ':id'                 => $idBorrador,
                    ':usuario_id'         => $usuarioId,
                ],
                false
            );

            $res = [
                'id_borrador'        => $idBorrador,
                'codigo'             => $codigoFinal,
                'nombre'             => $nombreFinal,
                'paso_actual'        => $pasoActual,
                'estado'             => $estadoFinal,
                'version_formulario' => $versionFormFinal,
                'version'            => $nuevaVersion,
                'fecha_expiracion'   => $fechaExpiracion,
                'datos'              => $datosFinal,
            ];
            if (function_exists('Cifrar_Payload')) {
                $res['token'] = Cifrar_Payload((string) $idBorrador);
            }

            JsonResponse::success("Borrador guardado.", $res, 200);
            return;
        }

        $datosInicial = $integrarSeccionesJSON([], $datosEntrantes);
        $datosJsonInicial = $codificarJSONBorrador($datosInicial);

        $nuevoId = (int) Consultar_PDO(
            "INSERT INTO producto_borradores (
                usuario_id,
                codigo,
                nombre,
                paso_actual,
                estado,
                datos,
                version_formulario,
                version,
                fecha_expiracion
            ) VALUES (
                :usuario_id,
                :codigo,
                :nombre,
                :paso_actual,
                :estado,
                :datos,
                :version_formulario,
                1,
                :fecha_expiracion
            )",
            [
                ':usuario_id'         => $usuarioId,
                ':codigo'             => $codigo,
                ':nombre'             => $nombre,
                ':paso_actual'        => $pasoActual,
                ':estado'             => $estado,
                ':datos'              => $datosJsonInicial,
                ':version_formulario' => $versionFormulario,
                ':fecha_expiracion'   => $fechaExpiracion,
            ],
            true
        );

        if ($nuevoId > 0) {
            $sincronizarGaleria($nuevoId, $datosInicial);
            $datosJsonFinal = $codificarJSONBorrador($datosInicial);
            Consultar_PDO(
                "UPDATE producto_borradores
                 SET datos = :datos
                 WHERE ID = :id AND usuario_id = :usuario_id",
                [
                    ':datos'      => $datosJsonFinal,
                    ':id'         => $nuevoId,
                    ':usuario_id' => $usuarioId,
                ],
                false
            );
        }

        $res = [
            'id_borrador'        => $nuevoId,
            'codigo'             => $codigo,
            'nombre'             => $nombre,
            'paso_actual'        => $pasoActual,
            'estado'             => $estado,
            'version_formulario' => $versionFormulario,
            'version'            => 1,
            'fecha_expiracion'   => $fechaExpiracion,
            'datos'              => $datosInicial,
        ];
        if (function_exists('Cifrar_Payload')) {
            $res['token'] = Cifrar_Payload((string) $nuevoId);
        }

        JsonResponse::success("Borrador guardado.", $res, 201);
    } catch (Throwable $e) {
        error_log("Error en Guardar_Borrador_Producto: " . $e->getMessage());
        JsonResponse::error("No se pudo guardar el borrador.", $e->getMessage(), 500);
    }
}