function Obtener_Token_De_Url() {
    try {
        const params = new URLSearchParams(window.location.search || '');
        const t = params.get('token');
        return t && t.trim() !== '' ? t.trim() : null;
    } catch (_err) {
        return null;
    }
}

function Cargar_Token_En_Url(tokenValor) {
    if (!tokenValor || typeof window.history?.replaceState !== 'function') {
        return;
    }

    try {
        const urlActual = new URL(window.location.href);
        urlActual.searchParams.set('token', String(tokenValor));
        window.history.replaceState(
            window.history.state,
            document.title,
            urlActual.toString()
        );
    } catch (_err) {
        // Ignora si el entorno no permite replaceState
    }
}

function Formatear_Tiempo_Guardado(fechaRef) {
    const fecha = fechaRef instanceof Date ? fechaRef : new Date(fechaRef);
    if (Number.isNaN(fecha.getTime())) {
        return 'Guardado ahora mismo';
    }

    const ahora = new Date();
    const mismoDia =
        fecha.getFullYear() === ahora.getFullYear() &&
        fecha.getMonth() === ahora.getMonth() &&
        fecha.getDate() === ahora.getDate();

    if (!mismoDia) {
        const dia = String(fecha.getDate()).padStart(2, '0');
        const mes = String(fecha.getMonth() + 1).padStart(2, '0');
        const anio = fecha.getFullYear();
        const horas = String(fecha.getHours()).padStart(2, '0');
        const minutos = String(fecha.getMinutes()).padStart(2, '0');
        return `Guardado el ${dia}/${mes}/${anio} ${horas}:${minutos}`;
    }

    const diffMs = Math.max(0, ahora.getTime() - fecha.getTime());
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) {
        return 'Ahora mismo';
    }
    if (diffMin < 60) {
        return `Hace ${diffMin} min`;
    }

    const diffHoras = Math.floor(diffMin / 60);
    return `Hace ${diffHoras} ${diffHoras === 1 ? 'hora' : 'horas'}`;
}

function Actualizar_Span_Tiempo_Guardado(fechaGuardado = null) {
    if (fechaGuardado) {
        window._ultimaFechaGuardadoBorrador = (fechaGuardado instanceof Date)
            ? fechaGuardado.getTime()
            : new Date(fechaGuardado).getTime();
    }

    const tsRef = window._ultimaFechaGuardadoBorrador || Date.now();
    const $span = $('#span-tiempo-guardado');
    if ($span.length) {
        $span.text(Formatear_Tiempo_Guardado(tsRef));
    }

    if (!window._timerSpanTiempoGuardado) {
        window._timerSpanTiempoGuardado = window.setInterval(() => {
            if (!window._ultimaFechaGuardadoBorrador) return;
            const $el = jQuery('#span-tiempo-guardado');
            if ($el.length) {
                $el.text(Formatear_Tiempo_Guardado(window._ultimaFechaGuardadoBorrador));
            }
        }, 60000);
    }
}

window._promesaCreacionBorrador = window._promesaCreacionBorrador || null;

function Clonar_Empaque_Limpio(emp) {
    if (!emp || typeof emp !== 'object') return null;
    const unidadBase = String(emp.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
    const niveles = Array.isArray(emp.niveles)
        ? emp.niveles.map((n, idx) => ({
            nivel: idx + 1,
            nombre: String(n?.nombre || '').trim().toUpperCase(),
            cantidad: Number(n?.cantidad) || 0,
            unidad_siguiente: String(n?.unidad_siguiente || unidadBase).trim().toUpperCase(),
            piezas_total: Number(n?.piezas_total) || 0
        }))
        : [];
    return {
        unidad_base: unidadBase,
        niveles,
        total_piezas_nivel_1: niveles[0]?.piezas_total ?? Number(emp.total_piezas_nivel_1) ?? 0
    };
}

function Clonar_Valor_JSON(valor) {
    if (Array.isArray(valor)) {
        return valor.map((item) => Clonar_Valor_JSON(item));
    }
    if (valor && typeof valor === 'object') {
        const copia = {};
        Object.keys(valor).forEach((k) => {
            copia[k] = Clonar_Valor_JSON(valor[k]);
        });
        return copia;
    }
    return valor;
}

function Guardar_Seccion_Borrador($, seccionData = {}, opciones = {}) {
    const {
        url = '../../../src/controllers/php/controllers/productos.php',
        pasoActual = 1,
        versionFormulario = 1,
        idBorrador = null,
        token = null,
        productoId = null,
        codigo = null,
        nombre = null,
        reemplazarEmpaque = false,
        reemplazarNiveles = false,
        onProgress = null
    } = opciones;

    const idPrevio = idBorrador
        ?? window.borradorProducto?.ID
        ?? window.borradorProducto?.id_borrador
        ?? null;

    const tokenPrevio = token
        ?? window.borradorProducto?.token
        ?? Obtener_Token_De_Url()
        ?? null;

    // Si ya hay un borrador creándose, espera a que termine para reutilizar su id/token.
    if (!idPrevio && !tokenPrevio && window._promesaCreacionBorrador) {
        return window._promesaCreacionBorrador.then(() => {
            return Guardar_Seccion_Borrador($, seccionData, {
                ...opciones,
                idBorrador: window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador ?? null,
                token: window.borradorProducto?.token ?? Obtener_Token_De_Url() ?? null
            });
        });
    }

    if (typeof window.AjaxService?.enviar !== 'function') {
        console.error('Guardar_Seccion_Borrador: AjaxService.enviar no está disponible.');
        return Promise.resolve(null);
    }

    const esPrimeraVez = !idPrevio && !tokenPrevio;
    const productoIdFinal = productoId ?? window.borradorProducto?.producto_id ?? null;
    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 1));

    // Normaliza cualquier entrada a un objeto plano serializable a JSON
    let datosSeccion = {};
    if (typeof FormData !== 'undefined' && seccionData instanceof FormData) {
        seccionData.forEach((val, key) => {
            if (typeof val === 'string') {
                try {
                    const parsed = JSON.parse(val);
                    datosSeccion[key] = parsed;
                } catch (_e) {
                    datosSeccion[key] = val;
                }
            }
        });
    } else if (seccionData && typeof seccionData === 'object') {
        datosSeccion = Clonar_Valor_JSON(seccionData);
    }

    let empaqueEnviado = null;
    if (datosSeccion.empaque && typeof datosSeccion.empaque === 'object') {
        empaqueEnviado = Clonar_Empaque_Limpio(datosSeccion.empaque);
        datosSeccion.empaque = Clonar_Empaque_Limpio(empaqueEnviado);
    }

    const codigoEnviado = String(
        codigo
        ?? datosSeccion?.codigo
        ?? datosSeccion?.identificacion?.codigo
        ?? window.borradorProducto?.codigo
        ?? ''
    ).trim().toUpperCase() || null;

    const nombreEnviado = String(
        nombre
        ?? datosSeccion?.nombre
        ?? datosSeccion?.basico?.nombre
        ?? datosSeccion?.basicos?.nombre
        ?? window.borradorProducto?.nombre
        ?? ''
    ).trim().toUpperCase() || null;

    const cuerpoEnvio = {
        accion: 'guardar_borrador_producto',
        paso_actual: pasoFinal,
        version_formulario: versionFormulario,
        codigo: codigoEnviado,
        nombre: nombreEnviado,
        producto_id: productoIdFinal,
        ...(idPrevio ? { id_borrador: idPrevio } : {}),
        ...(tokenPrevio ? { token: tokenPrevio } : {}),
        ...(empaqueEnviado && reemplazarEmpaque ? { reemplazar_empaque: 1 } : {}),
        ...(empaqueEnviado && reemplazarNiveles ? { reemplazar_niveles: 1 } : {}),
        datos: JSON.stringify(datosSeccion)
    };

    const peticion = (typeof onProgress === 'function' && typeof window.AjaxService.enviarConProgreso === 'function')
        ? window.AjaxService.enviarConProgreso(url, cuerpoEnvio, false, { onProgress })
        : window.AjaxService.enviar(url, cuerpoEnvio, false);

    const promesaEjecucion = Promise.resolve(peticion)
        .then((respuesta) => {
            if (!respuesta || respuesta.ok === false) {
                console.warn('Guardar_Seccion_Borrador sin éxito:', respuesta?.mensaje || respuesta);
                return null;
            }

            const info = respuesta.data || {};
            const idFinal = info.id_borrador ?? idPrevio ?? null;
            const tokenDevuelto = info.token ?? tokenPrevio ?? null;
            const fechaServidor = info.fecha_actualizacion || info.actualizado_en || info.fecha || new Date();

            const empaqueRespuesta = info.datos?.empaque ?? respuesta.datos?.empaque ?? info.empaque ?? null;
            const empaqueFinal = Clonar_Empaque_Limpio(empaqueRespuesta) || empaqueEnviado;

            const datosPrevios = Clonar_Valor_JSON(
                (window.borradorProducto?.datos && typeof window.borradorProducto.datos === 'object')
                    ? window.borradorProducto.datos
                    : {}
            );

            const datosActualizados = {
                ...datosPrevios,
                ...Clonar_Valor_JSON(datosSeccion)
            };

            if (datosSeccion.precios && typeof datosSeccion.precios === 'object') {
                datosActualizados.precios = Clonar_Valor_JSON(datosSeccion.precios);
            }
            if (datosSeccion.costos && typeof datosSeccion.costos === 'object') {
                datosActualizados.costos = Clonar_Valor_JSON(datosSeccion.costos);
            }
            if (datosSeccion.fiscal && typeof datosSeccion.fiscal === 'object') {
                datosActualizados.fiscal = Clonar_Valor_JSON(datosSeccion.fiscal);
            }
            if (empaqueFinal) {
                datosActualizados.empaque = Clonar_Empaque_Limpio(empaqueFinal);
            }

            window.borradorProducto = {
                ...(window.borradorProducto || {}),
                ...(idFinal ? { ID: idFinal, id_borrador: idFinal } : {}),
                ...(codigoEnviado ? { codigo: codigoEnviado } : {}),
                ...(nombreEnviado ? { nombre: nombreEnviado } : {}),
                version: info.version ?? ((window.borradorProducto?.version || 0) + 1),
                paso_actual: info.paso_actual ?? pasoFinal,
                estado: info.estado || 'activo',
                token: tokenDevuelto,
                ultima_actualizacion: fechaServidor,
                datos: datosActualizados
            };

            if (empaqueFinal) {
                window.empaqueGlobal = Clonar_Empaque_Limpio(empaqueFinal);
                if (window.datos && typeof window.datos === 'object') {
                    window.datos.empaque = Clonar_Empaque_Limpio(empaqueFinal);
                }
            }

            if (esPrimeraVez && tokenDevuelto) {
                Cargar_Token_En_Url(tokenDevuelto);
            }

            Actualizar_Span_Tiempo_Guardado(fechaServidor);

            return respuesta;
        })
        .catch((error) => {
            console.error('Error en Guardar_Seccion_Borrador:', error);
            return null;
        })
        .finally(() => {
            if (window._promesaCreacionBorrador === promesaEjecucion) {
                window._promesaCreacionBorrador = null;
            }
        });

    if (esPrimeraVez) {
        window._promesaCreacionBorrador = promesaEjecucion;
    }

    return promesaEjecucion;
}