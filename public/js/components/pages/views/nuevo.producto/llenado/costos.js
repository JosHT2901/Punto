function Llenar_Costos(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const $seccion = $('#form-producto-costos');

    const combinados = typeof Obtener_Datos_Borrador_Combinados_Costos === 'function'
        ? Obtener_Datos_Borrador_Combinados_Costos(borrador)
        : null;

    const costos = combinados?.costos
        ?? window._estadoBorradorJSON?.costos
        ?? window._estadoBorradorPayload?.costos
        ?? window.datos?.costos
        ?? borrador?.datos?.costos
        ?? null;

    if (!costos || typeof costos !== 'object') {
        return false;
    }

    const empaque = typeof Obtener_Empaque_Local_Para_Costos === 'function'
        ? Obtener_Empaque_Local_Para_Costos(combinados?.empaque ?? borrador?.datos?.empaque ?? null)
        : null;

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    if (empaque && typeof empaque === 'object') {
        window._estadoBorradorPayload.empaque = clonar(empaque, empaque);
        window.empaqueGlobal = clonar(empaque, empaque);
    }
    window._estadoBorradorPayload.costos = clonar(costos, costos);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.costos = clonar(costos, costos);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.costos = clonar(costos, costos);
    }

    const presentaciones = typeof Obtener_Presentaciones_Costos === 'function'
        ? Obtener_Presentaciones_Costos(empaque)
        : [];

    const presDeseada = String(costos.presentacion_compra || '').trim() || null;

    if (typeof Pintar_Select_Presentacion_Compra === 'function' && presentaciones.length) {
        Pintar_Select_Presentacion_Compra(presentaciones, presDeseada, true);
    }

    if (presDeseada && typeof Establecer_Valor_Presentacion_Compra === 'function') {
        Establecer_Valor_Presentacion_Compra(presDeseada, false);
    }

    if (costos.costo_compra !== undefined && costos.costo_compra !== null && costos.costo_compra !== '') {
        $('#input-costo-compra').val(costos.costo_compra);
    } else if (costos.total !== undefined && costos.total !== null && costos.total !== '') {
        $('#input-costo-compra').val(costos.total);
    }

    if (costos.tipo_monto_impuestos === 'antes' || costos.tipo_monto_impuestos === 'incluye') {
        $(`input[name="tipo_monto_impuestos"][value="${costos.tipo_monto_impuestos}"]`).prop('checked', true);
    }

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    }

    if (typeof Calcular_Y_Pintar_Costos === 'function') {
        Calcular_Y_Pintar_Costos(empaque, {
            omitirSelect: false,
            forzarReinicioSelect: true,
            valorPresentacion: presDeseada,
            notificarCascada: true
        });
    }

    return true;
}
