window._promesaCreacionBorrador = window._promesaCreacionBorrador || null;

function Clonar_JSON_Seguro(valor, respaldo = null) {
    try {
        if (valor === undefined || valor === null) return respaldo;
        return JSON.parse(JSON.stringify(valor));
    } catch (_err) {
        return respaldo;
    }
}

function Normalizar_Ref_Borrador(valor) {
    if (valor === undefined || valor === null) return null;
    const str = String(valor).trim();
    if (str === '' || str === '0' || str === 'null' || str === 'undefined') {
        return null;
    }
    return str;
}

function Limpiar_Claves_Raiz_En_Datos(datosObj) {
    const copia = Clonar_JSON_Seguro(datosObj, {});
    if (!copia || typeof copia !== 'object') return {};

    // paso_actual vive en la raíz del paquete y en el payload, no dentro de `datos`
    delete copia.paso_actual;

    return copia;
}

function Obtener_Token_Url_Borrador() {
    try {
        const params = new URLSearchParams(window.location.search || '');
        const token = params.get('token');
        return token && token.trim() !== '' ? token.trim() : null;
    } catch (_err) {
        return null;
    }
}

function Sincronizar_Token_Url_Borrador(tokenValor) {
    const tokenLimpio = Normalizar_Ref_Borrador(tokenValor);
    if (!tokenLimpio || typeof window.history?.replaceState !== 'function') {
        return;
    }
    try {
        const urlActual = new URL(window.location.href);
        urlActual.searchParams.set('token', tokenLimpio);
        window.history.replaceState(window.history.state, document.title, urlActual.toString());
    } catch (_err) {
        // Ignora si el entorno no permite replaceState
    }
}

function Obtener_Clave_Local_Borrador(idBorrador = null, token = null) {
    const ref = Normalizar_Ref_Borrador(idBorrador)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.ID)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.id_borrador)
        ?? Normalizar_Ref_Borrador(token)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.token)
        ?? Normalizar_Ref_Borrador(Obtener_Token_Url_Borrador())
        ?? 'nuevo';
    return `borrador_producto_json_${ref}`;
}

function Leer_Borrador_JSON_Local(idBorrador = null, token = null) {
    try {
        if (!window.localStorage) return null;
        const clave = Obtener_Clave_Local_Borrador(idBorrador, token);
        const raw = window.localStorage.getItem(clave) || window.localStorage.getItem('borrador_producto_json_ultimo');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_err) {
        return null;
    }
}

/**
 * Crea el JSON local si no existe o lo actualiza si ya existe.
 */
function Guardar_Borrador_JSON_Local(estadoJSON, meta = {}) {
    try {
        if (!window.localStorage) return null;

        const idRef = Normalizar_Ref_Borrador(meta.id_borrador)
            ?? Normalizar_Ref_Borrador(window.borradorProducto?.ID)
            ?? Normalizar_Ref_Borrador(window.borradorProducto?.id_borrador)
            ?? null;

        const tokenRef = Normalizar_Ref_Borrador(meta.token)
            ?? Normalizar_Ref_Borrador(window.borradorProducto?.token)
            ?? Normalizar_Ref_Borrador(Obtener_Token_Url_Borrador())
            ?? null;

        const clave = Obtener_Clave_Local_Borrador(idRef, tokenRef);
        const existenteRaw = window.localStorage.getItem(clave);

        let existente = null;
        if (existenteRaw) {
            try {
                const parsed = JSON.parse(existenteRaw);
                if (parsed && typeof parsed === 'object') {
                    existente = parsed;
                }
            } catch (_parseErr) {
                existente = null;
            }
        }

        const existePrevio = Boolean(existente);
        const ahoraIso = new Date().toISOString();
        const datosNuevos = Limpiar_Claves_Raiz_En_Datos(estadoJSON);
        const datosAnteriores = Limpiar_Claves_Raiz_En_Datos(existente?.datos);

        const datosCombinados = existePrevio
            ? { ...datosAnteriores, ...datosNuevos }
            : datosNuevos;

        const codigoFinal = meta.codigo
            ?? datosCombinados.codigo
            ?? datosCombinados.identificacion?.codigo
            ?? existente?.codigo
            ?? null;

        const skuFinal = meta.sku
            ?? datosCombinados.identificacion?.sku
            ?? datosCombinados.sku
            ?? existente?.sku
            ?? null;

        const nombreFinal = meta.nombre
            ?? datosCombinados.nombre
            ?? datosCombinados.basicos?.nombre
            ?? existente?.nombre
            ?? null;

        if (codigoFinal || skuFinal) {
            datosCombinados.identificacion = {
                ...(typeof datosCombinados.identificacion === 'object' && datosCombinados.identificacion !== null
                    ? datosCombinados.identificacion
                    : {}),
                ...(codigoFinal ? { codigo: codigoFinal } : {}),
                ...(skuFinal ? { sku: skuFinal } : {})
            };
        }

        const paqueteLocal = {
            id_borrador: idRef ?? existente?.id_borrador ?? null,
            token: tokenRef ?? existente?.token ?? null,
            codigo: codigoFinal,
            sku: skuFinal,
            nombre: nombreFinal,
            paso_actual: meta.paso_actual ?? estadoJSON?.paso_actual ?? existente?.paso_actual ?? 1,
            estado: meta.estado ?? existente?.estado ?? 'activo',
            creado_local: existente?.creado_local ?? ahoraIso,
            actualizado_local: ahoraIso,
            datos: datosCombinados
        };

        const jsonString = JSON.stringify(paqueteLocal);
        window.localStorage.setItem(clave, jsonString);
        window.localStorage.setItem('borrador_producto_json_ultimo', jsonString);

        return {
            existePrevio,
            accion: existePrevio ? 'actualizado' : 'creado',
            paqueteLocal,
            jsonString
        };
    } catch (_err) {
        return null;
    }
}

function Actualizar_Texto_Guardado_Borrador(fechaRef = null) {
    if (fechaRef) {
        const ts = fechaRef instanceof Date ? fechaRef.getTime() : new Date(fechaRef).getTime();
        if (!Number.isNaN(ts)) {
            window._ultimaFechaGuardadoBorrador = ts;
        }
    }

    const $span = jQuery('#span-tiempo-guardado');
    if (!$span.length) return;

    if (typeof Formatear_Tiempo_Guardado === 'function') {
        $span.text(Formatear_Tiempo_Guardado(window._ultimaFechaGuardadoBorrador || Date.now()));
    } else {
        $span.text('Ahora mismo');
    }
}

/**
 * 1. Crea o actualiza el JSON local en localStorage antes de enviar.
 * 2. Envía el JSON al servidor usando jQuery y AjaxService.enviar.
 */
function Guardar_Borrador_JSON(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        url = '../../../src/controllers/php/controllers/borrador.producto.php',
        seccion = null,
        valorSeccion = undefined,
        datos = null,
        pasoActual = null,
        versionFormulario = null,
        estado = null,
        idBorrador = null,
        token = null,
        codigo = null,
        sku = null,
        nombre = null
    } = opciones;

    const idPrevio = Normalizar_Ref_Borrador(idBorrador)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.ID)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.id_borrador)
        ?? null;

    const tokenPrevio = Normalizar_Ref_Borrador(token)
        ?? Normalizar_Ref_Borrador(window.borradorProducto?.token)
        ?? Normalizar_Ref_Borrador(Obtener_Token_Url_Borrador())
        ?? null;

    const localPrevio = Leer_Borrador_JSON_Local(idPrevio, tokenPrevio);
    let estadoJSON = {
        ...Limpiar_Claves_Raiz_En_Datos(localPrevio?.datos),
        ...Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON)
    };

    if (seccion && typeof Armar_JSON_Borrador === 'function') {
        const armado = Armar_JSON_Borrador(seccion, valorSeccion, {
            ...(pasoActual !== null ? { paso_actual: pasoActual } : {}),
            ...(codigo !== null ? { codigo } : {}),
            ...(sku !== null ? { sku } : {}),
            ...(nombre !== null ? { nombre } : {})
        });

        let objArmado = {};
        if (typeof armado === 'string') {
            try {
                objArmado = Limpiar_Claves_Raiz_En_Datos(JSON.parse(armado));
            } catch (_e) {
                objArmado = {};
            }
        } else if (armado && typeof armado === 'object') {
            const candidato = armado.jsonObj ?? armado.datos ?? armado;
            if (typeof candidato === 'string') {
                try {
                    objArmado = Limpiar_Claves_Raiz_En_Datos(JSON.parse(candidato));
                } catch (_e) {
                    objArmado = {};
                }
            } else {
                objArmado = Limpiar_Claves_Raiz_En_Datos(candidato);
            }
        }

        estadoJSON = {
            ...estadoJSON,
            ...objArmado
        };

        if (
            valorSeccion !== undefined &&
            (
                estadoJSON[seccion] === undefined ||
                estadoJSON[seccion] === null ||
                (typeof estadoJSON[seccion] === 'object' && Object.keys(estadoJSON[seccion]).length === 0)
            )
        ) {
            estadoJSON[seccion] = Clonar_JSON_Seguro(valorSeccion, null);
        }
    } else if (seccion && valorSeccion !== undefined) {
        estadoJSON[seccion] = Clonar_JSON_Seguro(valorSeccion, null);
    }

    if (datos && typeof datos === 'object') {
        estadoJSON = {
            ...estadoJSON,
            ...Limpiar_Claves_Raiz_En_Datos(datos)
        };
    }

    const pasoFinal = Math.max(
        1,
        Math.min(
            10,
            Number(
                pasoActual
                ?? window._estadoBorradorJSON?.paso_actual
                ?? window.borradorProducto?.paso_actual
                ?? localPrevio?.paso_actual
                ?? 1
            ) || 1
        )
    );

    const versionFormFinal = Math.max(
        1,
        Number(
            versionFormulario
            ?? window.borradorProducto?.version_formulario
            ?? 1
        ) || 1
    );

    const codigoFinal = String(
        codigo
        ?? estadoJSON.codigo
        ?? estadoJSON.identificacion?.codigo
        ?? window.codigo
        ?? window.borradorProducto?.codigo
        ?? localPrevio?.codigo
        ?? ''
    ).trim().toUpperCase() || null;

    const skuFinal = String(
        sku
        ?? estadoJSON.identificacion?.sku
        ?? estadoJSON.sku
        ?? window.sku
        ?? window.borradorProducto?.sku
        ?? localPrevio?.sku
        ?? ''
    ).trim().toUpperCase() || null;

    const nombreFinal = String(
        nombre
        ?? estadoJSON.nombre
        ?? estadoJSON.basicos?.nombre
        ?? window.nombre
        ?? window.borradorProducto?.nombre
        ?? localPrevio?.nombre
        ?? ''
    ).trim().toUpperCase() || null;

    if (codigoFinal) {
        estadoJSON.codigo = codigoFinal;
    }
    if (nombreFinal) {
        estadoJSON.nombre = nombreFinal;
    }
    delete estadoJSON.paso_actual;

    if (codigoFinal || skuFinal) {
        estadoJSON.identificacion = {
            ...(typeof estadoJSON.identificacion === 'object' && estadoJSON.identificacion !== null
                ? estadoJSON.identificacion
                : {}),
            ...(codigoFinal ? { codigo: codigoFinal } : {}),
            ...(skuFinal ? { sku: skuFinal } : {})
        };
    }

    window._estadoBorradorJSON = Clonar_JSON_Seguro(estadoJSON, {});
    window._estadoBorradorPayload = Clonar_JSON_Seguro(estadoJSON, {});

    const resultadoLocal = Guardar_Borrador_JSON_Local(estadoJSON, {
        id_borrador: idPrevio,
        token: tokenPrevio,
        codigo: codigoFinal,
        sku: skuFinal,
        nombre: nombreFinal,
        paso_actual: pasoFinal,
        estado: estado || window.borradorProducto?.estado || 'activo'
    });
    if (resultadoLocal) {
        console.log(`JSON local ${resultadoLocal.accion}:`, resultadoLocal.jsonString);
    }
    Actualizar_Texto_Guardado_Borrador(new Date());

    if (!idPrevio && !tokenPrevio && window._promesaCreacionBorrador) {
        return window._promesaCreacionBorrador.then(() => {
            return Guardar_Borrador_JSON({
                ...opciones,
                idBorrador: Normalizar_Ref_Borrador(window.borradorProducto?.ID) ?? Normalizar_Ref_Borrador(window.borradorProducto?.id_borrador) ?? null,
                token: Normalizar_Ref_Borrador(window.borradorProducto?.token) ?? Normalizar_Ref_Borrador(Obtener_Token_Url_Borrador()) ?? null
            });
        });
    }

    if (!window.AjaxService || typeof window.AjaxService.enviar !== 'function') {
        console.warn('Guardar_Borrador_JSON: AjaxService.enviar no disponible; quedó guardado en JSON local.');
        return Promise.resolve({ ok: true, local: true, datos: estadoJSON });
    }

    const esPrimeraVez = !idPrevio && !tokenPrevio;
    const datosParaEnviar = Limpiar_Claves_Raiz_En_Datos(
        resultadoLocal?.paqueteLocal?.datos ?? estadoJSON
    );
    const datosSerializados = JSON.stringify(datosParaEnviar);

    const payload = {
        accion: 'guardar_borrador_producto',
        paso_actual: pasoFinal,
        version_formulario: versionFormFinal,
        ...(estado ? { estado } : {}),
        ...(codigoFinal ? { codigo: codigoFinal } : {}),
        ...(skuFinal ? { sku: skuFinal } : {}),
        ...(nombreFinal ? { nombre: nombreFinal } : {}),
        ...(idPrevio ? { id_borrador: idPrevio } : {}),
        ...(tokenPrevio ? { token: tokenPrevio } : {}),
        datos: datosSerializados
    };

    const promesa = new Promise((resolve, reject) => {
        window.AjaxService.enviar(url, payload, false)
            .then((respuesta) => {
                if (!respuesta || respuesta.ok === false) {
                    console.warn('Guardar_Borrador_JSON: respuesta sin éxito, conservando JSON local', respuesta);
                    resolve(null);
                    return;
                }

                const info = respuesta.data || {};
                const idGuardado = Normalizar_Ref_Borrador(info.id_borrador) ?? idPrevio ?? null;
                const tokenGuardado = Normalizar_Ref_Borrador(info.token) ?? tokenPrevio ?? null;

                let datosServidor = datosParaEnviar;
                if (info.datos) {
                    if (typeof info.datos === 'string') {
                        try {
                            const parsed = JSON.parse(info.datos);
                            if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
                                datosServidor = Limpiar_Claves_Raiz_En_Datos(parsed);
                            }
                        } catch (_e) {
                            datosServidor = datosParaEnviar;
                        }
                    } else if (typeof info.datos === 'object' && Object.keys(info.datos).length > 0) {
                        datosServidor = Limpiar_Claves_Raiz_En_Datos(info.datos);
                    }
                }

                const codigoServidor = info.codigo ?? datosServidor.codigo ?? datosServidor.identificacion?.codigo ?? codigoFinal;
                const skuServidor = info.sku ?? datosServidor.identificacion?.sku ?? datosServidor.sku ?? skuFinal;
                const nombreServidor = info.nombre ?? datosServidor.nombre ?? datosServidor.basicos?.nombre ?? nombreFinal;

                if (skuServidor && typeof datosServidor.identificacion === 'object' && datosServidor.identificacion !== null) {
                    datosServidor.identificacion.sku = skuServidor;
                }

                window._estadoBorradorJSON = Clonar_JSON_Seguro(datosServidor, {});
                window._estadoBorradorPayload = Clonar_JSON_Seguro(datosServidor, {});

                if (datosServidor.empaque && typeof datosServidor.empaque === 'object') {
                    window.empaqueGlobal = Clonar_JSON_Seguro(datosServidor.empaque, null);
                }

                window.borradorProducto = {
                    ...(window.borradorProducto || {}),
                    ...(idGuardado ? { ID: idGuardado, id_borrador: idGuardado } : {}),
                    codigo: codigoServidor,
                    sku: skuServidor,
                    nombre: nombreServidor,
                    paso_actual: info.paso_actual ?? pasoFinal,
                    estado: info.estado ?? estado ?? 'activo',
                    version_formulario: info.version_formulario ?? versionFormFinal,
                    version: info.version ?? ((window.borradorProducto?.version || 0) + 1),
                    token: tokenGuardado,
                    datos: Clonar_JSON_Seguro(datosServidor, {})
                };

                if (esPrimeraVez && (idGuardado || tokenGuardado) && window.localStorage) {
                    try {
                        window.localStorage.removeItem('borrador_producto_json_nuevo');
                    } catch (_e) {}
                }

                Guardar_Borrador_JSON_Local(datosServidor, {
                    id_borrador: idGuardado,
                    token: tokenGuardado,
                    codigo: codigoServidor,
                    sku: skuServidor,
                    nombre: nombreServidor,
                    paso_actual: info.paso_actual ?? pasoFinal,
                    estado: info.estado ?? estado ?? 'activo'
                });

                if (esPrimeraVez && tokenGuardado) {
                    Sincronizar_Token_Url_Borrador(tokenGuardado);
                }

                Actualizar_Texto_Guardado_Borrador(info.fecha_actualizacion || new Date());
                resolve(respuesta);
            })
            .catch((err) => {
                console.error('Error en Guardar_Borrador_JSON (respaldo local intacto):', err);
                reject(err);
            });
    });

    if (esPrimeraVez) {
        window._promesaCreacionBorrador = promesa.catch(() => null);
    }

    return promesa.catch(() => null);
}

function Validacion_Identificacion(opciones = {}) {
    const {
        pasoActual = 1,
        siguienteSeccionTimeline = 'form-producto-basico'
    } = opciones;

    const $inputCodigo = $('#input-codigo');
    const $inputSku = $('#input-sku');

    const codigo = String($inputCodigo.val() || '').trim().toUpperCase();
    const sku = String($inputSku.val() || '').trim().toUpperCase();

    if ($inputCodigo.length && $inputCodigo.val() !== codigo) {
        $inputCodigo.val(codigo);
    }
    if ($inputSku.length && $inputSku.val() !== sku) {
        $inputSku.val(sku);
    }

    if (!codigo) {
        MostrarAlerta('Ingresa el código del producto', 250, false);
        $('#input-codigo').focus();
        return false;
    }

    if (!sku) {
        MostrarAlerta('Ingresa el SKU del producto', 250, false);
        $('#input-sku').focus();
        return false;
    }

    const listaProductos = Array.isArray(window.productos)
        ? window.productos
        : (Array.isArray(window.productos?.productos) ? window.productos.productos : []);

    const productoIdActual = Number(window.borradorProducto?.producto_id ?? window.datos?.producto_id ?? 0) || 0;

    const duplicado = listaProductos.find((p) => {
        if (!p || typeof p !== 'object') return false;
        const idProd = Number(p.ID ?? p.id ?? p.producto_id ?? 0) || 0;
        const esMismo = productoIdActual > 0 && idProd === productoIdActual;
        if (esMismo) return false;

        const codProd = String(p.codigo ?? p.Codigo ?? '').trim().toUpperCase();
        const skuProd = String(p.sku ?? p.SKU ?? '').trim().toUpperCase();

        return (codProd && codProd === codigo) || (skuProd && skuProd === sku);
    });

    if (duplicado) {
        const codProd = String(duplicado.codigo ?? duplicado.Codigo ?? '').trim().toUpperCase();
        const skuProd = String(duplicado.sku ?? duplicado.SKU ?? '').trim().toUpperCase();

        if (codProd === codigo) {
            MostrarAlerta(`El código "${codigo}" ya existe en el catálogo.`, 250, false);
            $('#input-codigo').focus();
        } else {
            MostrarAlerta(`El SKU "${sku}" ya existe en el catálogo.`, 250, false);
            $('#input-sku').focus();
        }
        return false;
    }

    window.codigo = codigo;
    window.sku = sku;
    window.borradorProducto = {
        ...(window.borradorProducto || {}),
        codigo,
        sku
    };

    const identificacionData = {
        codigo,
        sku
    };

    Guardar_Borrador_JSON({
        seccion: 'identificacion',
        valorSeccion: identificacionData,
        pasoActual,
        codigo,
        sku
    }).then((resp) => {
        if (!resp) {
            console.warn('No se pudo sincronizar el borrador de identificación con el servidor; quedó en JSON local.');
        }
    }).catch((err) => {
        console.error('Error al guardar borrador de identificación:', err);
    });

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}

function Llenar_Identificacion(borrador = window.borradorProducto) {
    const local = Leer_Borrador_JSON_Local(
        borrador?.ID ?? borrador?.id_borrador ?? null,
        borrador?.token ?? null
    );

    let datosBorrador = borrador?.datos;
    if (typeof datosBorrador === 'string') {
        try {
            datosBorrador = JSON.parse(datosBorrador);
        } catch (_e) {
            datosBorrador = {};
        }
    }

    const datos = {
        ...(typeof datosBorrador === 'object' && datosBorrador !== null ? datosBorrador : {}),
        ...(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...(typeof local?.datos === 'object' && local?.datos !== null ? local.datos : {})
    };

    const codigo = String(
        datos.identificacion?.codigo ?? datos.codigo ?? local?.codigo ?? borrador?.codigo ?? ''
    ).trim().toUpperCase();

    const sku = String(
        datos.identificacion?.sku ?? datos.sku ?? local?.sku ?? borrador?.sku ?? ''
    ).trim().toUpperCase();

    if (codigo) $('#input-codigo').val(codigo);
    if (sku) $('#input-sku').val(sku);

    return Boolean(codigo || sku);
}