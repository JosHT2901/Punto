/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 4/7 · Lectura y sincronización del estado
 * Requiere: 01 a 03
 * ========================================================================== */

function _Num_Precios_Estado(val, respaldo = 0) {
    if (typeof Parsear_Numero_Precios === 'function') {
        const n = Parsear_Numero_Precios(val, respaldo);
        return Number.isFinite(n) ? n : respaldo;
    }
    const limp = String(val ?? '').replace(/[^0-9.-]/g, '').trim();
    const n = parseFloat(limp);
    return Number.isFinite(n) ? n : respaldo;
}

function _Clonar_Precios_Estado(val, respaldo) {
    if (typeof Clonar_JSON_Seguro === 'function') {
        return Clonar_JSON_Seguro(val, respaldo);
    }
    try {
        return JSON.parse(JSON.stringify(val ?? respaldo));
    } catch (_e) {
        return respaldo;
    }
}

function _Leer_Precios_Borrador_Combinados() {
    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            window.borradorProducto?.ID ?? window.borradorProducto?.id_borrador ?? null,
            window.borradorProducto?.token ?? null
        )
        : null;

    let datosSrv = window.borradorProducto?.datos;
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

    return combinado.precios && typeof combinado.precios === 'object'
        ? combinado.precios
        : {};
}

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

    const precios = _Leer_Precios_Borrador_Combinados();
    if (precios.permitir_decimales !== undefined && precios.permitir_decimales !== null) {
        return Es_Verdadero_Precios(precios.permitir_decimales);
    }
    // Compatibilidad con borradores que guardaron `solo_enteros`
    if (precios.solo_enteros !== undefined && precios.solo_enteros !== null) {
        return !Es_Verdadero_Precios(precios.solo_enteros);
    }

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { redondearPrecios: false };

    return !Boolean(cfgMoneda?.redondearPrecios);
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

        const margen = _Num_Precios_Estado($card.find('.js-precio-margen').val(), NaN);
        const precio = _Num_Precios_Estado($card.find('.js-precio-venta').val(), NaN);
        const codigoPropio = typeof Leer_Codigo_Propio_Tarjeta === 'function'
            ? Leer_Codigo_Propio_Tarjeta($card)
            : String($card.find('.js-precio-codigo-propio, .js-codigo-presentacion').val() || '').trim();

        ajustes[clave] = {
            personalizado: $card.attr('data-personalizado') === '1',
            origen_edicion: String($card.attr('data-origen-edicion') || 'margen'),
            codigo_personalizado: codigoPropio || null,
            margen_pct: Number.isFinite(margen) ? margen : null,
            precio_final: Number.isFinite(precio) ? precio : null,
            habilitado: $card.find('.js-precio-habilitado').is(':checked')
        };
    });
    return ajustes;
}

/**
 * Sincroniza `window._estadoBorradorPayload.precios` (y espejo en `window._estadoBorradorJSON` / `window.datos`)
 * a partir del DOM actual de las tarjetas.
 */
function Sincronizar_Estado_Precios() {
    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { incluirComision: false, tasaComision: 0, tasaIvaComision: 0, tasaEfectiva: 0, etiqueta: 'Sin comisión (0%)' };

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { codigoIso: 'MXN', simboloMoneda: '$', locale: 'es-MX', redondearPrecios: false };

    const margenGeneral = Math.max(
        0,
        _Num_Precios_Estado(typeof Obtener_Margen_General === 'function' ? Obtener_Margen_General() : 0, 0)
    );

    const presentacionesEstado = {};

    $('#contenedor-precios-presentaciones .js-precio-presentacion').each(function () {
        const $card = $(this);
        const clave = String($card.attr('data-presentacion') || '').trim();
        if (!clave) return;

        const costoSub = _Num_Precios_Estado($card.attr('data-costo-sub'), 0);
        const costoTot = _Num_Precios_Estado($card.attr('data-costo-tot'), 0);
        const codigoPropio = typeof Leer_Codigo_Propio_Tarjeta === 'function'
            ? Leer_Codigo_Propio_Tarjeta($card)
            : String($card.find('.js-precio-codigo-propio, .js-codigo-presentacion').val() || '').trim();

        const precioVal = _Num_Precios_Estado($card.find('.js-precio-venta').val(), NaN);
        const margenVal = _Num_Precios_Estado($card.find('.js-precio-margen').val(), NaN);

        const calc = typeof Calcular_Desglose_Segun_Origen === 'function'
            ? Calcular_Desglose_Segun_Origen({
                origen: $card.attr('data-origen-edicion') || 'margen',
                precioFinal: precioVal,
                margenPct: margenVal,
                costoSub,
                costoTot,
                tipoMonto: $card.attr('data-tipo-monto') || 'incluye',
                margenDefecto: margenGeneral
            })
            : {
                margen_pct: Number((Number.isFinite(margenVal) ? margenVal : margenGeneral).toFixed(2)),
                precio_sin_impuesto: Number(costoSub.toFixed(4)),
                impuesto: 0,
                comision_tarjeta: 0,
                comision_tarjeta_base: 0,
                comision_tarjeta_iva: 0,
                precio_final: Number((Number.isFinite(precioVal) ? precioVal : costoTot).toFixed(4)),
                ganancia: 0
            };

        const codigoResuelto = typeof Resolver_Codigo_Presentacion === 'function'
            ? Resolver_Codigo_Presentacion(codigoPropio)
            : (codigoPropio || '');

        presentacionesEstado[clave] = {
            clave,
            nombre: String($card.find('strong').first().text() || '').trim().toUpperCase(),
            piezas: Math.max(1, Number($card.attr('data-piezas')) || 1),
            unidad_base: String($card.attr('data-unidad-base') || 'pieza').toLowerCase(),
            codigo: codigoResuelto,
            codigo_personalizado: codigoPropio || null,
            habilitado: $card.find('.js-precio-habilitado').is(':checked'),
            personalizado: $card.attr('data-personalizado') === '1',
            moneda_iso: cfgMoneda.codigoIso,
            simbolo_moneda: cfgMoneda.simboloMoneda,
            redondeado: Boolean(cfgMoneda.redondearPrecios),
            incluye_comision_tarjeta: Boolean(cfgTarjeta.incluirComision),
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
        redondear_precios: Boolean(cfgMoneda.redondearPrecios),
        permitir_decimales: Obtener_Permitir_Decimales(),
        incluye_comision_tarjeta: Boolean(cfgTarjeta.incluirComision),
        comision_tarjeta_config: {
            tasa_comision: cfgTarjeta.tasaComision,
            tasa_iva_comision: cfgTarjeta.tasaIvaComision,
            etiqueta: cfgTarjeta.etiqueta
        },
        presentaciones: presentacionesEstado
    };

    const payload = (window._estadoBorradorPayload = window._estadoBorradorPayload || {});
    // Vaciar antes de fusionar: una fusión profunda dejaría presentaciones eliminadas.
    if (payload.precios && typeof payload.precios === 'object') {
        payload.precios.presentaciones = {};
    }

    if (typeof Fusionar_Payload_Profundo === 'function') {
        window._estadoBorradorPayload = Fusionar_Payload_Profundo(payload, { precios: estadoPrecios });
    } else {
        payload.precios = _Clonar_Precios_Estado(estadoPrecios, estadoPrecios);
    }

    const preciosFinales = _Clonar_Precios_Estado(
        window._estadoBorradorPayload.precios,
        estadoPrecios
    );

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.precios = _Clonar_Precios_Estado(preciosFinales, preciosFinales);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.precios = _Clonar_Precios_Estado(preciosFinales, preciosFinales);
    }

    return preciosFinales;
}

/** Notifica al resto de la app que el estado del producto cambió. */
function Emitir_Estado_Actualizado(origen) {
    $(document).trigger('estadoProductoActualizado', [
        { origen, payload: window._estadoBorradorPayload || {} }
    ]);
}