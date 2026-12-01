window._guardandoProductoWizard = Boolean(window._guardandoProductoWizard);

function _Obtener_Id_Borrador_Wizard(opciones = {}) {
    const candidatos = [
        opciones.extraDatos?.id_borrador,
        opciones.extraDatos?.borrador_id,
        opciones.borrador?.id_borrador,
        opciones.borrador?.borrador_id,
        opciones.borrador?.ID,
        opciones.borrador?.id,
        window._estadoBorradorPayload?.id_borrador,
        window._estadoBorradorPayload?.borrador_id,
        window._estadoBorradorJSON?.id_borrador,
        window._estadoBorradorJSON?.borrador_id,
        window.borradorProducto?.id_borrador,
        window.borradorProducto?.borrador_id,
        window.borradorProducto?.ID,
        window.borradorProducto?.id,
        window.datos?.id_borrador,
        window.datos?.borrador_id
    ];

    for (const raw of candidatos) {
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) {
            return num;
        }
    }

    return null;
}

function _Limpiar_Estado_Borrador_Local_Wizard() {
    if (window._estadoBorradorPayload && typeof window._estadoBorradorPayload === 'object') {
        delete window._estadoBorradorPayload.id_borrador;
        delete window._estadoBorradorPayload.borrador_id;
    }
    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        delete window._estadoBorradorJSON.id_borrador;
        delete window._estadoBorradorJSON.borrador_id;
    }
    if (window.borradorProducto && typeof window.borradorProducto === 'object') {
        delete window.borradorProducto.id_borrador;
        delete window.borradorProducto.borrador_id;
        delete window.borradorProducto.ID;
        delete window.borradorProducto.id;
    }
    if (window.datos && typeof window.datos === 'object') {
        delete window.datos.id_borrador;
        delete window.datos.borrador_id;
    }
}

function _Construir_Payload_Producto_Wizard(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const limpiar = (obj) => {
        if (typeof Limpiar_Claves_Raiz_En_Datos === 'function') {
            return Limpiar_Claves_Raiz_En_Datos(obj);
        }
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
        const {
            ID, id, id_borrador, token, paso_actual, estado,
            fecha_creacion, fecha_actualizacion, datos,
            ...limpio
        } = obj;
        return limpio;
    };

    const borrador = opciones.borrador ?? window.borradorProducto ?? {};
    let datosSrv = borrador?.datos;
    if (typeof datosSrv === 'string') {
        try { datosSrv = JSON.parse(datosSrv); } catch (_e) { datosSrv = {}; }
    }

    const baseCombinada = {
        ...limpiar(typeof datosSrv === 'object' && datosSrv !== null ? datosSrv : {}),
        ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...(typeof opciones.extraDatos === 'object' && opciones.extraDatos !== null ? opciones.extraDatos : {})
    };

    const $formBase = $('#form-producto-base, #form-datos-basicos, #form-producto').first();
    const leerCampo = (selectores, respaldo = '') => {
        for (const sel of selectores) {
            const $el = $formBase.length ? $formBase.find(sel).first() : $(sel).first();
            if ($el.length) {
                const val = $el.val();
                if (val !== undefined && val !== null && String(val).trim() !== '') {
                    return String(val).trim();
                }
            }
        }
        return respaldo;
    };

    const idRaw =
        opciones.idProducto ??
        borrador?.ID ??
        borrador?.id ??
        borrador?.producto_id ??
        window._estadoBorradorJSON?.ID ??
        window._estadoBorradorPayload?.ID ??
        window.datos?.ID ??
        leerCampo(['[name="ID"]', '[name="id"]', '#producto-id', '#id-producto'], '');

    const idNum = Number(idRaw);
    const idProducto = Number.isFinite(idNum) && idNum > 0 ? idNum : null;

    const codigo = leerCampo(['[name="Codigo"]', '[name="codigo"]', '#codigo-producto', '#codigo'], baseCombinada.Codigo ?? baseCombinada.codigo ?? '');
    const sku = leerCampo(['[name="SKU"]', '[name="sku"]', '#sku-producto', '#sku'], baseCombinada.SKU ?? baseCombinada.sku ?? '');
    const nombre = leerCampo(['[name="Nombre"]', '[name="nombre"]', '#nombre-producto', '#nombre'], baseCombinada.Nombre ?? baseCombinada.nombre ?? '');
    const descripcion = leerCampo(['[name="Descripcion"]', '[name="descripcion"]', '#descripcion-producto', '#descripcion'], baseCombinada.Descripcion ?? baseCombinada.descripcion ?? '');

    const catRaw = leerCampo(['[name="ID_Categoria"]', '[name="id_categoria"]', '[name="categoria_id"]', '#categoria-producto', '#id-categoria'], baseCombinada.ID_Categoria ?? baseCombinada.id_categoria ?? '');
    const marcaRaw = leerCampo(['[name="ID_Marca"]', '[name="id_marca"]', '[name="marca_id"]', '#marca-producto', '#id-marca'], baseCombinada.ID_Marca ?? baseCombinada.id_marca ?? '');

    let habilitado = baseCombinada.Habilitado ?? baseCombinada.habilitado ?? 1;
    const $checkHab = $formBase.find('[name="Habilitado"], [name="habilitado"], #habilitado-producto').first();
    if ($checkHab.length) {
        if ($checkHab.is(':checkbox')) {
            habilitado = $checkHab.is(':checked') ? 1 : 0;
        } else if ($checkHab.val() !== undefined && $checkHab.val() !== '') {
            habilitado = Number($checkHab.val()) === 1 ? 1 : 0;
        }
    }

    const relacionados = typeof _Sincronizar_Productos_Relacionados_Estado === 'function'
        ? _Sincronizar_Productos_Relacionados_Estado()
        : clonar(baseCombinada.relacionados ?? [], []);

    const ubicacionSucursales = typeof _Recolectar_Ubicacion_Sucursales_Dom === 'function' && $('#contenedor-ubicacion-sucursales .js-sucursal-ubicacion-card').length
        ? _Recolectar_Ubicacion_Sucursales_Dom('#contenedor-ubicacion-sucursales')
        : clonar(baseCombinada.ubicacion_sucursales ?? [], []);

    const existenciasSucursales = typeof _Recolectar_Existencias_Sucursales_Dom === 'function' && $('#contenedor-existencias-sucursales .js-existencia-sucursal-card').length
        ? _Recolectar_Existencias_Sucursales_Dom('#contenedor-existencias-sucursales')
        : clonar(baseCombinada.existencias_sucursales ?? [], []);

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : { id: window.PreferenciasUsuario?.sucursal_default_id ?? null };

    const idBorrador = _Obtener_Id_Borrador_Wizard(opciones);

    return {
        ...clonar(baseCombinada, {}),
        ...(idProducto ? { ID: idProducto, id: idProducto, producto_id: idProducto } : {}),
        ...(idBorrador ? { id_borrador: idBorrador, borrador_id: idBorrador } : {}),
        Codigo: codigo,
        codigo,
        SKU: sku || null,
        sku: sku || null,
        Nombre: nombre,
        nombre,
        Descripcion: descripcion || null,
        descripcion: descripcion || null,
        ID_Categoria: catRaw !== '' ? Number(catRaw) : null,
        ID_Marca: marcaRaw !== '' && Number(marcaRaw) > 0 ? Number(marcaRaw) : null,
        Habilitado: Number(habilitado) === 1 ? 1 : 0,
        sucursal_actual: sucursalActual.id ?? null,
        relacionados,
        ubicacion_sucursales: ubicacionSucursales,
        existencias_sucursales: existenciasSucursales
    };
}

function _Normalizar_Respuesta_Json_Producto(resp) {
    if (typeof resp === 'string') {
        const limpio = resp.trim();
        if (!limpio) {
            return { ok: false, mensaje: 'Respuesta vacía del servidor.', data: null };
        }
        try {
            const parsed = JSON.parse(limpio);
            if (parsed && typeof parsed === 'object') {
                return parsed;
            }
        } catch (_e) {
            const textoPlano = limpio.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            return {
                ok: false,
                mensaje: 'Error del servidor al procesar el guardado.',
                data: textoPlano.slice(0, 300)
            };
        }
    }

    if (!resp || typeof resp !== 'object') {
        return { ok: false, mensaje: 'Respuesta inválida del servidor.', data: null };
    }

    return resp;
}

function _Formatear_Mensaje_Error_Producto(err, fallback = 'No se pudo completar el guardado del producto.') {
    const baseMsg = err?.mensaje || err?.message || err?.statusText || fallback;
    const detalle = typeof err?.data === 'string' && err.data.trim() !== ''
        ? err.data.trim()
        : (typeof err?.detalle === 'string' && err.detalle.trim() !== '' ? err.detalle.trim() : '');

    if (detalle && !baseMsg.includes(detalle)) {
        return `${baseMsg}: ${detalle}`;
    }
    return baseMsg;
}

function Guardar_Producto_JSON(opciones = {}) {
    const $ = window.jQuery || jQuery;

    if (window._guardandoProductoWizard) {
        return Promise.resolve(null);
    }

    const {
        url = '../../../src/controllers/php/controllers/crear.producto.php',
        urlRedireccion = 'productos.php',
        delayRedireccion = 900,
        redirigirAlGuardar = true,
        accion = 'guardar_producto_completo',
        textoModal = 'Guardando producto...',
        transparencia = true,
        extraDatos = {},
        onExito = null,
        onError = null
    } = opciones || {};

    window._guardandoProductoWizard = true;

    if (typeof MostrarCargando === 'function') {
        MostrarCargando(textoModal, transparencia);
    }

    const payload = _Construir_Payload_Producto_Wizard({ extraDatos });
    const idBorrador = _Obtener_Id_Borrador_Wizard({ extraDatos });
    const datosJsonString = JSON.stringify(payload);

    // Se envía como form-urlencoded con `datos` serializado en JSON (compatible con AjaxService.enviar)
    const cuerpoPeticion = {
        accion,
        datos: datosJsonString,
        ...(payload.ID ? { ID: payload.ID, producto_id: payload.ID } : {}),
        ...(idBorrador ? { id_borrador: idBorrador, borrador_id: idBorrador } : {})
    };

    const peticion = window.AjaxService && typeof window.AjaxService.enviar === 'function'
        ? window.AjaxService.enviar(url, cuerpoPeticion, false)
        : new Promise((resolve, reject) => {
            $.ajax({
                url,
                method: 'POST',
                data: cuerpoPeticion,
                dataType: 'json',
                success: resolve,
                error: (xhr) => reject({
                    ok: false,
                    status: xhr.status,
                    mensaje: xhr.responseJSON?.mensaje || xhr.statusText || 'Error al guardar el producto',
                    data: xhr.responseJSON?.data || xhr.responseText || null
                })
            });
        });

    return peticion
        .then((rawResp) => {
            const resp = _Normalizar_Respuesta_Json_Producto(rawResp);
            console.log(resp);

            if (typeof OcultarCargando === 'function') {
                OcultarCargando();
            }

            if (resp.ok !== true) {
                const errObj = {
                    ok: false,
                    mensaje: resp?.mensaje || 'No se pudo guardar el producto.',
                    data: resp?.data || null
                };
                const mensajeError = _Formatear_Mensaje_Error_Producto(errObj);
                if (typeof MostrarAlerta === 'function') {
                    MostrarAlerta(mensajeError, 250, true);
                } else if (typeof MostrarMensaje === 'function') {
                    MostrarMensaje(mensajeError, false, true, true, 250);
                }
                if (typeof onError === 'function') {
                    onError(errObj);
                }
                return errObj;
            }

            const nuevoId = Number(resp?.data?.ID ?? resp?.data?.producto_id ?? payload.ID ?? 0) || null;
            if (nuevoId) {
                payload.ID = nuevoId;
                payload.id = nuevoId;
                payload.producto_id = nuevoId;

                window._estadoBorradorPayload = { ...(window._estadoBorradorPayload || {}), ...payload };
                if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
                    Object.assign(window._estadoBorradorJSON, payload);
                }
                if (window.datos && typeof window.datos === 'object') {
                    Object.assign(window.datos, payload);
                }
                if (window.borradorProducto && typeof window.borradorProducto === 'object') {
                    window.borradorProducto.ID = nuevoId;
                    window.borradorProducto.id = nuevoId;
                    window.borradorProducto.producto_id = nuevoId;
                }
            }

            if (resp?.data?.secciones?.borrador?.eliminado || idBorrador) {
                _Limpiar_Estado_Borrador_Local_Wizard();
            }

            const mensajeExito = 'Producto guardado correctamente.';
            if (typeof MostrarExito === 'function') {
                MostrarExito(mensajeExito, 220, true);
            } else if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensajeExito, true, true, true, 220);
            }

            if (typeof Emitir_Estado_Actualizado === 'function') {
                Emitir_Estado_Actualizado('producto_guardado');
            }

            if (typeof onExito === 'function') {
                onExito(resp, payload);
            }

            if (redirigirAlGuardar && urlRedireccion) {
                setTimeout(() => {
                    window.location.href = urlRedireccion;
                }, Math.max(0, Number(delayRedireccion) || 0));
            }

            return resp;
        })
        .catch((err) => {
            console.log(err);

            if (typeof OcultarCargando === 'function') {
                OcultarCargando();
            }

            const mensajeError = _Formatear_Mensaje_Error_Producto(
                err,
                'Error de comunicación al guardar el producto.'
            );
            if (typeof MostrarAlerta === 'function') {
                MostrarAlerta(mensajeError, 250, true);
            } else if (typeof MostrarMensaje === 'function') {
                MostrarMensaje(mensajeError, false, true, true, 250);
            }
            if (typeof onError === 'function') {
                onError(err);
            }
            return { ok: false, mensaje: mensajeError, data: err?.data || null };
        })
        .finally(() => {
            window._guardandoProductoWizard = false;
        });
}