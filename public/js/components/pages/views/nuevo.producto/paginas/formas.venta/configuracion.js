/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 2/7 · Configuración (comisión de tarjeta, impuestos, costos base)
 * Requiere: 01-precios-utilidades.js
 * ========================================================================== */

/**
 * Configuración de comisión bancaria por pago con tarjeta desde `window.ajustes`
 * (con fallback a 2.5% + 16% IVA sobre la comisión).
 */
function Obtener_Config_Comision_Tarjeta() {
    const vars = Obtener_Mapa_Ajustes_Sistema() || {};
    const cfg = window._configComisionTarjeta || {};

    const aPorcentaje = (v, def) => {
        const n = parseFloat(v);
        return Number.isFinite(n) && n >= 0 ? n : def;
    };
    const aPct = (tasa) => (tasa !== undefined ? Number(tasa) * 100 : undefined);

    const rawIncluir = vars.incluir_comision_tarjeta ?? cfg.incluir_comision_tarjeta ?? '1';
    const incluirComision = !['0', 'false'].includes(String(rawIncluir).trim().toLowerCase());

    const pctComision = aPorcentaje(vars.comision_tarjeta ?? aPct(cfg.tasa_comision), 2.5);
    const pctIvaCom = aPorcentaje(vars.iva_comision ?? aPct(cfg.tasa_iva_comision), 16);

    const tasaComision = incluirComision ? pctComision / 100 : 0;
    const tasaIvaComision = incluirComision ? pctIvaCom / 100 : 0;

    return {
        incluirComision,
        tasaComision,
        tasaIvaComision,
        tasaEfectiva: tasaComision * (1 + tasaIvaComision),
        etiqueta: incluirComision ? `${Number(pctComision.toFixed(2))}% + IVA` : 'Sin comisión (0%)'
    };
}

/** Perfil de impuestos con valores por defecto seguros. */
function Obtener_Impuestos_Precios() {
    const defecto = { nombrePerfil: 'IVA 16%', tasaAdValorem: 0.16, cuotaFija: 0 };
    if (typeof Obtener_Config_Impuestos_Costos !== 'function') return defecto;
    const cfg = Obtener_Config_Impuestos_Costos() || {};
    return {
        nombrePerfil: cfg.nombrePerfil || defecto.nombrePerfil,
        tasaAdValorem: Number(cfg.tasaAdValorem) || 0,
        cuotaFija: Number(cfg.cuotaFija) || 0
    };
}

/**
 * Obtiene el desglose de costos por presentación (del Paso 6 o calculado al vuelo)
 * usando el objeto local de empaque como fuente prioritaria.
 */
function Obtener_Costos_Base_Precios() {
    const hayPresentaciones = (c) => c && Array.isArray(c.presentaciones) && c.presentaciones.length;

    const empaqueLocal = typeof Obtener_Empaque_Local_Para_Costos === 'function'
        ? Obtener_Empaque_Local_Para_Costos()
        : (
            window.empaqueGlobal ||
            window._empaqueLocal ||
            window._estadoBorradorPayload?.empaque ||
            window.datos?.empaque ||
            window.borradorProducto?.datos?.empaque ||
            null
        );

    let costos = window._estadoBorradorPayload?.costos || window.borradorProducto?.datos?.costos || null;

    if (!hayPresentaciones(costos) && typeof Calcular_Y_Pintar_Costos === 'function') {
        costos = Calcular_Y_Pintar_Costos(empaqueLocal, { omitirSelect: true });
    }
    if (hayPresentaciones(costos)) return costos;

    const presFallback = typeof Obtener_Presentaciones_Costos === 'function'
        ? Obtener_Presentaciones_Costos(empaqueLocal)
        : [{ clave: 'base_pieza', nombre: 'PIEZA', piezas: 1, unidadBase: 'PIEZA' }];

    return {
        tipo_monto_impuestos: 'incluye',
        presentaciones: presFallback.map((p) => ({
            clave: p.clave,
            nombre: p.nombre,
            piezas: p.piezas || 1,
            unidadBase: p.unidadBase || 'PIEZA',
            subtotal: 0,
            impuesto: 0,
            total: 0
        }))
    };
}