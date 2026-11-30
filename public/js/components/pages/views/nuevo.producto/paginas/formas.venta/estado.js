/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 4/7 · Lectura y sincronización del estado
 * Requiere: 01 a 03
 * ========================================================================== */

/** Interpreta true/1/"1"/"true" como verdadero. */
function Es_Verdadero_Precios(valor) {
    return valor === true || valor === 1 || ['1', 'true'].includes(String(valor).trim().toLowerCase());
}

/** Texto de apoyo del switch "Permitir decimales". */
function Texto_Permitir_Decimales(activo) {
    return activo ? 'Se pueden vender fracciones (ej. media unidad)' : 'Solo se venden unidades completas';
}

/**
 * ¿Se permiten decimales en la venta del producto? Prioridad: switch en pantalla >
 * valor del borrador > inverso del ajuste `redondear_precios` de window.ajustes
 * (redondeo a enteros activo => decimales desactivados por defecto).
 */
function Obtener_Permitir_Decimales() {
    const $switch = $('#precios-permitir-decimales');
    if ($switch.length) return $switch.is(':checked');

    const precios = window._estadoBorradorPayload?.precios || {};
    if (precios.permitir_decimales !== undefined && precios.permitir_decimales !== null) {
        return Es_Verdadero_Precios(precios.permitir_decimales);
    }
    // Compatibilidad con borradores que guardaron `solo_enteros`
    if (precios.solo_enteros !== undefined && precios.solo_enteros !== null) {
        return !Es_Verdadero_Precios(precios.solo_enteros);
    }
    return !Obtener_Config_Moneda_Y_Redondeo().redondearPrecios;
}

/**
 * Lee los ajustes actuales capturados en las tarjetas `.js-precio-presentacion`.
 */
function Leer_Ajustes_Tarjetas_Precios_DOM() {
    const ajustes = {};
    $('#contenedor-precios-presentaciones .js-precio-presentacion').each(function () {
        const $card = $(this);
        const clave = String($card.attr('data-presentacion') || '').trim();
        if (!clave) return;

        const margen = Parsear_Numero_Precios($card.find('.js-precio-margen').val(), NaN);
        const precio = Parsear_Numero_Precios($card.find('.js-precio-venta').val(), NaN);

        ajustes[clave] = {
            personalizado: $card.attr('data-personalizado') === '1',
            origen_edicion: String($card.attr('data-origen-edicion') || 'margen'),
            codigo_personalizado: Leer_Codigo_Propio_Tarjeta($card),
            margen_pct: Number.isFinite(margen) ? margen : null,
            precio_final: Number.isFinite(precio) ? precio : null,
            habilitado: $card.find('.js-precio-habilitado').is(':checked')
        };
    });
    return ajustes;
}

/**
 * Sincroniza `window._estadoBorradorPayload.precios` a partir del DOM actual de las tarjetas.
 */
function Sincronizar_Estado_Precios() {
    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const cfgMoneda = Obtener_Config_Moneda_Y_Redondeo();
    const margenGeneral = Math.max(0, Obtener_Margen_General());

    const presentacionesEstado = {};

    $('#contenedor-precios-presentaciones .js-precio-presentacion').each(function () {
        const $card = $(this);
        const clave = String($card.attr('data-presentacion') || '').trim();
        if (!clave) return;

        const costoSub = Parsear_Numero_Precios($card.attr('data-costo-sub'), 0);
        const costoTot = Parsear_Numero_Precios($card.attr('data-costo-tot'), 0);
        const codigoPropio = Leer_Codigo_Propio_Tarjeta($card);

        const calc = Calcular_Desglose_Segun_Origen({
            origen: $card.attr('data-origen-edicion'),
            precioFinal: Parsear_Numero_Precios($card.find('.js-precio-venta').val(), NaN),
            margenPct: Parsear_Numero_Precios($card.find('.js-precio-margen').val(), NaN),
            costoSub,
            costoTot,
            tipoMonto: $card.attr('data-tipo-monto') || 'incluye',
            margenDefecto: margenGeneral
        });

        presentacionesEstado[clave] = {
            clave,
            nombre: String($card.find('strong').first().text() || '').trim().toUpperCase(),
            piezas: Math.max(1, Number($card.attr('data-piezas')) || 1),
            unidad_base: String($card.attr('data-unidad-base') || 'pieza').toLowerCase(),
            codigo: Resolver_Codigo_Presentacion(codigoPropio),
            codigo_personalizado: codigoPropio || null,
            habilitado: $card.find('.js-precio-habilitado').is(':checked'),
            personalizado: $card.attr('data-personalizado') === '1',
            moneda_iso: cfgMoneda.codigoIso,
            simbolo_moneda: cfgMoneda.simboloMoneda,
            redondeado: cfgMoneda.redondearPrecios,
            incluye_comision_tarjeta: cfgTarjeta.incluirComision,
            costo_sin_impuesto: Number(costoSub.toFixed(4)),
            costo_con_impuesto: Number(costoTot.toFixed(4)),
            margen_pct: calc.margen_pct,
            precio_sin_impuesto: calc.precio_sin_impuesto,
            impuesto: calc.impuesto,
            comision_tarjeta: calc.comision_tarjeta,
            comision_tarjeta_base: calc.comision_tarjeta_base,
            comision_tarjeta_iva: calc.comision_tarjeta_iva,
            precio_final: calc.precio_final,
            ganancia: calc.ganancia
        };
    });

    const estadoPrecios = {
        margen_general: Number(margenGeneral.toFixed(2)),
        moneda_iso: cfgMoneda.codigoIso,
        simbolo_moneda: cfgMoneda.simboloMoneda,
        redondear_precios: cfgMoneda.redondearPrecios,
        permitir_decimales: Obtener_Permitir_Decimales(),
        incluye_comision_tarjeta: cfgTarjeta.incluirComision,
        comision_tarjeta_config: {
            tasa_comision: cfgTarjeta.tasaComision,
            tasa_iva_comision: cfgTarjeta.tasaIvaComision,
            etiqueta: cfgTarjeta.etiqueta
        },
        presentaciones: presentacionesEstado
    };

    const payload = (window._estadoBorradorPayload = window._estadoBorradorPayload || {});
    // Vaciar antes de fusionar: una fusión profunda dejaría presentaciones eliminadas.
    if (payload.precios) payload.precios.presentaciones = {};

    if (typeof Fusionar_Payload_Profundo === 'function') {
        window._estadoBorradorPayload = Fusionar_Payload_Profundo(payload, { precios: estadoPrecios });
    } else {
        payload.precios = estadoPrecios;
    }

    return estadoPrecios;
}

/** Notifica al resto de la app que el estado del producto cambió. */
function Emitir_Estado_Actualizado(origen) {
    $(document).trigger('estadoProductoActualizado', [
        { origen, payload: window._estadoBorradorPayload || {} }
    ]);
}