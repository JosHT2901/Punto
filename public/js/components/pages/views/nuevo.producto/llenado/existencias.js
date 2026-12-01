function Llenar_Existencias_Sucursales(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const contenedor = '#contenedor-existencias-sucursales';
    const $contenedor = $(contenedor);
    if (!$contenedor.length) return false;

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

    const idBorrador = String(
        borrador?.ID ??
        borrador?.id_borrador ??
        borrador?.producto_id ??
        borrador?.id ??
        window._idBorradorLocal ??
        ''
    ).trim() || null;

    const tokenBorrador = borrador?.token ?? null;

    const localJson = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(idBorrador, tokenBorrador)
        : null;

    const registroMemoria =
        window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? (
                window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador || 'borrador_actual') ||
                window.MemoriaLocal.ObtenerPorId('borrador_producto', 'borrador_actual') ||
                null
            )
            : null;

    let datosSrv = borrador?.datos;
    if (typeof datosSrv === 'string') {
        try {
            datosSrv = JSON.parse(datosSrv);
        } catch (_e) {
            datosSrv = {};
        }
    }

    const combinado = {
        ...limpiar(typeof datosSrv === 'object' && datosSrv !== null ? datosSrv : {}),
        ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...limpiar(typeof registroMemoria?.datos === 'object' && registroMemoria?.datos !== null ? registroMemoria.datos : {}),
        ...limpiar(typeof localJson?.datos === 'object' && localJson?.datos !== null ? localJson.datos : {})
    };

    const sucursalActual = typeof Obtener_Sucursal_Actual === 'function'
        ? Obtener_Sucursal_Actual()
        : {
            id: window.PreferenciasUsuario?.sucursal_default_id
                ? Number(window.PreferenciasUsuario.sucursal_default_id)
                : null
        };

    const empaqueLocal = typeof Obtener_Empaque_Local_Para_Existencias === 'function'
        ? Obtener_Empaque_Local_Para_Existencias(combinado?.empaque || null)
        : null;

    const presentaciones = typeof Obtener_Presentaciones_Existencias === 'function'
        ? Obtener_Presentaciones_Existencias(empaqueLocal)
        : [{ valor: 'PIEZA', piezas: 1, unidadBase: 'PIEZA' }];

    const unidadBase = presentaciones[presentaciones.length - 1]?.unidadBase || 'PIEZA';
    const fuenteRaw = combinado?.existencias_sucursales ?? [];
    const valoresGuardados = {};
    const normalizadasEstado = [];

    const registrar = (item, claveFallback = null) => {
        if (!item || typeof item !== 'object') return;
        const sidRaw = String(
            item.sucursal_id ??
            item.ID_Sucursal ??
            item.id_sucursal ??
            item.id ??
            item.ID ??
            claveFallback ??
            ''
        ).trim();
        if (!sidRaw) return;

        const esActual = sucursalActual.id !== null && Number(sidRaw) === sucursalActual.id;
        const activa = esActual
            ? true
            : Boolean(Number(item.activa ?? item.Activa ?? 0) || item.activa === true);

        const cantidadRaw = item.cantidad ?? item.cantidad_ingresada ?? '';
        const cantNum = activa && cantidadRaw !== '' && cantidadRaw !== null && Number.isFinite(Number(cantidadRaw))
            ? Math.max(0, Number(cantidadRaw))
            : 0;

        const presentacion = String(item.presentacion ?? item.unidad ?? unidadBase).trim().toUpperCase();
        const factor = typeof Obtener_Factor_Presentacion_Existencias === 'function'
            ? Obtener_Factor_Presentacion_Existencias(presentacion, empaqueLocal)
            : 1;
        const totalPiezas = activa ? cantNum * factor : 0;
        const idNum = Number(sidRaw);

        valoresGuardados[sidRaw] = {
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre: String(item.nombre ?? item.Nombre ?? '').trim(),
            activa,
            cantidad: activa && cantidadRaw !== '' && cantidadRaw !== null ? cantNum : '',
            presentacion,
            factor,
            unidad_base: unidadBase,
            total_piezas: totalPiezas,
            es_actual: esActual
        };

        normalizadasEstado.push({
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre: String(item.nombre ?? item.Nombre ?? '').trim(),
            activa,
            cantidad: cantNum,
            presentacion,
            factor,
            unidad_base: unidadBase,
            total_piezas: totalPiezas,
            es_actual: esActual
        });
    };

    if (Array.isArray(fuenteRaw)) {
        fuenteRaw.forEach((item) => registrar(item));
    } else if (fuenteRaw && typeof fuenteRaw === 'object') {
        Object.entries(fuenteRaw).forEach(([k, v]) => registrar(v, k));
    }

    const clonadas = clonar(normalizadasEstado, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.existencias_sucursales = clonar(clonadas, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.existencias_sucursales = clonar(clonadas, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.existencias_sucursales = clonar(clonadas, []);
    }

    const renderizado = typeof Renderizar_Existencias_Sucursales === 'function'
        ? Renderizar_Existencias_Sucursales(null, {
            soloActivas: true,
            contenedor,
            valoresGuardados
        })
        : false;

    const $seccion = $('#form-producto-existencias');
    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    }

    return renderizado;
}

function Llenar_Existencias(borrador = window.borradorProducto) {
    return Llenar_Existencias_Sucursales(borrador);
}