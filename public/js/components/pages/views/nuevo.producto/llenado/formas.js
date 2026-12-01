function Llenar_Precios(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const $seccion = $('#form-producto-precios');

    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            borrador?.ID ?? borrador?.id_borrador ?? null,
            borrador?.token ?? null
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

    const limpiar = (obj) =>
        typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(obj)
            : (obj && typeof obj === 'object' ? obj : {});

    const combinado = {
        ...limpiar(datosSrv),
        ...limpiar(window.datos),
        ...limpiar(window._estadoBorradorPayload),
        ...limpiar(window._estadoBorradorJSON),
        ...limpiar(local?.datos)
    };

    const preciosData = combinado.precios && typeof combinado.precios === 'object'
        ? combinado.precios
        : null;

    if (!preciosData) {
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const preciosClonados = clonar(preciosData, preciosData);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.precios = clonar(preciosClonados, preciosClonados);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.precios = clonar(preciosClonados, preciosClonados);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.precios = clonar(preciosClonados, preciosClonados);
    }

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    }

    if (typeof Rellenar_Datos_Precios_Borrador === 'function') {
        Rellenar_Datos_Precios_Borrador(preciosClonados);
    } else if (typeof Calcular_Y_Pintar_Precios === 'function') {
        const margenDef = typeof MARGEN_GENERAL_DEFECTO !== 'undefined' ? MARGEN_GENERAL_DEFECTO : 30;
        const margenGen = Number.isFinite(parseFloat(preciosClonados.margen_general))
            ? parseFloat(preciosClonados.margen_general)
            : margenDef;

        Calcular_Y_Pintar_Precios({
            margenGeneralForzado: margenGen,
            ajustesExternos: preciosClonados.presentaciones || null
        });
    }

    if (typeof Sincronizar_Estado_Precios === 'function') {
        Sincronizar_Estado_Precios();
    }

    return true;
}
