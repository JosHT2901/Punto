/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 1/7 · Utilidades y respaldos de dependencias externas
 *
 * Dependencias externas (definidas en otros archivos):
 *   Obtener_Config_Moneda_Y_Redondeo, Obtener_Mapa_Ajustes_Sistema,
 *   Obtener_Config_Impuestos_Costos (opcional), Calcular_Y_Pintar_Costos (opcional),
 *   Obtener_Presentaciones_Costos (opcional), Fusionar_Payload_Profundo (opcional),
 *   InputService (opcional), Escapar_HTML_Precios (si falta, se define abajo).
 *
 * Orden de carga (todos son scripts clásicos, no módulos):
 *   01-precios-utilidades.js
 *   02-precios-configuracion.js
 *   03-precios-calculo.js
 *   04-precios-estado.js
 *   05-precios-render.js
 *   06-precios-eventos.js
 *   07-precios-cascada.js
 * ========================================================================== */

window.MARGEN_GENERAL_DEFECTO = Number.isFinite(parseFloat(window.MARGEN_GENERAL_DEFECTO))
    ? parseFloat(window.MARGEN_GENERAL_DEFECTO)
    : 30;
var MARGEN_GENERAL_DEFECTO = window.MARGEN_GENERAL_DEFECTO;

if (typeof window.Escapar_HTML_Precios !== 'function') {
    window.Escapar_HTML_Precios = function (valor) {
        const mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
        return String(valor ?? '').replace(/[&<>"']/g, (c) => mapa[c]);
    };
}

function _Leer_Datos_Combinados_Utilidades_Precios() {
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

    return {
        ...limpiar(datosSrv),
        ...limpiar(window.datos),
        ...limpiar(window._estadoBorradorPayload),
        ...limpiar(window._estadoBorradorJSON),
        ...limpiar(local?.datos)
    };
}

/**
 * Respaldo: mapa clave -> valor de los ajustes del sistema (`window.ajustes`).
 * Acepta un arreglo de {clave|nombre|key, valor|value} o un objeto plano.
 * Si ya existe la función real en otro script, se usa esa.
 */
if (typeof window.Obtener_Mapa_Ajustes_Sistema !== 'function') {
    window.Obtener_Mapa_Ajustes_Sistema = function () {
        const a = window.ajustes;
        if (Array.isArray(a)) {
            return a.reduce((mapa, item) => {
                const clave = item?.clave ?? item?.nombre ?? item?.key;
                if (clave) mapa[clave] = item.valor ?? item.value;
                return mapa;
            }, {});
        }
        return a && typeof a === 'object' ? a : {};
    };
}

/**
 * Respaldo: moneda y redondeo desde los ajustes (MXN, "$", es-MX por defecto).
 */
if (typeof window.Obtener_Config_Moneda_Y_Redondeo !== 'function') {
    window.Obtener_Config_Moneda_Y_Redondeo = function () {
        const v = window.Obtener_Mapa_Ajustes_Sistema() || {};
        const redondeo = String(v.redondear_precios ?? '0').trim().toLowerCase();
        return {
            locale: v.locale || 'es-MX',
            simboloMoneda: v.simbolo_moneda || '$',
            codigoIso: v.codigo_iso || 'MXN',
            redondearPrecios: !['', '0', 'false'].includes(redondeo)
        };
    };
}

/* -------------------------------------------------------------------------
 * Números y moneda
 * ----------------------------------------------------------------------- */

/** Convierte a número tolerando separadores de miles ("1,234.50"). */
function Parsear_Numero_Precios(valor, defecto = 0) {
    if (typeof valor === 'number') {
        return Number.isFinite(valor) ? valor : defecto;
    }
    const limp = String(valor ?? '').replace(/[^0-9.-]/g, '').trim();
    if (!limp || limp === '-' || limp === '.' || limp === '-.') {
        return defecto;
    }
    const n = parseFloat(limp);
    return Number.isFinite(n) ? n : defecto;
}

/** Formatea un valor para un input numérico (usa InputService si existe). */
function Formatear_Input_Precios(valor, decimales = 2) {
    const num = Parsear_Numero_Precios(valor, 0);
    const dec = Math.max(0, parseInt(decimales, 10) || 0);
    if (typeof InputService !== 'undefined' && typeof InputService.formatearNumero === 'function') {
        return InputService.formatearNumero(num, dec);
    }
    return dec === 0 ? String(Math.round(num)) : num.toFixed(dec);
}

/** Aplica el redondeo automático al entero más cercano si está activo. */
function Redondear_Precio_Si_Aplica(precio, cfgMoneda = null) {
    const cfg = cfgMoneda || Obtener_Config_Moneda_Y_Redondeo();
    const num = Math.max(0, Parsear_Numero_Precios(precio, 0));
    return cfg?.redondearPrecios && num > 0 ? Math.max(1, Math.round(num)) : num;
}

/**
 * Formatea un número monetario usando `simbolo_moneda` y `codigo_iso` de `window.ajustes`.
 */
function Formatear_Moneda_Precios(valor, cfgMoneda = null) {
    const cfg = cfgMoneda || Obtener_Config_Moneda_Y_Redondeo();
    const rawNum = Parsear_Numero_Precios(valor, 0);
    const dec = cfg?.redondearPrecios ? 0 : 2;
    const factor = Math.pow(10, dec);
    const num = Math.round(rawNum * factor) / factor; // evita "-0.00"
    const formateado = Math.abs(num).toLocaleString(cfg.locale || 'es-MX', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec
    });
    return `${num < 0 ? '-' : ''}${cfg.simboloMoneda || '$'}${formateado}`;
}

/* -------------------------------------------------------------------------
 * Códigos de producto / presentación
 * ----------------------------------------------------------------------- */

/**
 * Obtiene el código general del producto (del Paso 1 o del borrador).
 */
function Obtener_Codigo_General_Producto() {
    const combinados = _Leer_Datos_Combinados_Utilidades_Precios();
    const ident = combinados.identificacion && typeof combinados.identificacion === 'object'
        ? combinados.identificacion
        : {};

    return String(
        $('#input-codigo').val() ||
        $('#codigo-producto').val() ||
        ident.codigo ||
        ident.sku ||
        ''
    )
        .trim()
        .toUpperCase();
}

/**
 * Resuelve el código efectivo de una presentación:
 * si tiene un código propio capturado, usa ese; si está vacío, usa el código general.
 */
function Resolver_Codigo_Presentacion(codigoCapturado = '') {
    const propio = String(codigoCapturado || '').trim().toUpperCase();
    return propio || Obtener_Codigo_General_Producto();
}

/**
 * Código propio de una tarjeta. El input se muestra prellenado con el código general
 * (`data-codigo-general`); solo cuenta como propio si el usuario lo cambió.
 */
function Leer_Codigo_Propio_Tarjeta($card) {
    if (!$card || !$card.length) return '';
    const $inp = $card.find('.js-precio-codigo');
    const valor = String($inp.val() || '').trim().toUpperCase();
    const base = String($inp.attr('data-codigo-general') || '').trim().toUpperCase();
    return valor && valor !== base ? valor : '';
}

/* -------------------------------------------------------------------------
 * Margen general
 * ----------------------------------------------------------------------- */

/**
 * Margen general: input personalizado > botón activo > estado guardado > 30.
 */
function Obtener_Margen_General() {
    const raw = String($('#venta-margen-custom').val() ?? '').trim();
    const custom = Parsear_Numero_Precios(raw, NaN);
    if (raw !== '' && Number.isFinite(custom) && custom >= 0) return custom;

    const $btn = $('#botones-margen-general .btn.active, #botones-margen-general .btn.is-active, #botones-margen-general .btn.selected').first();
    const delBoton = parseFloat($btn.attr('data-m'));
    if (Number.isFinite(delBoton) && delBoton >= 0) return delBoton;

    const combinados = _Leer_Datos_Combinados_Utilidades_Precios();
    const guardado = parseFloat(combinados?.precios?.margen_general);
    return Number.isFinite(guardado) && guardado >= 0 ? guardado : MARGEN_GENERAL_DEFECTO;
}

/** Resalta el botón de margen que coincide con el margen general (si existe). */
function Marcar_Boton_Margen_Activo(margen) {
    const target = Parsear_Numero_Precios(margen, NaN);
    const $botones = $('#botones-margen-general [data-m]');
    $botones.removeClass('active is-active selected btn-primary').addClass('btn-secondary');
    if (!Number.isFinite(target)) return;

    $botones
        .filter(function () {
            return Math.abs(parseFloat($(this).attr('data-m')) - target) < 0.0001;
        })
        .first()
        .removeClass('btn-secondary')
        .addClass('active is-active selected btn-primary');
}