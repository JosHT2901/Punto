/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 3/7 · Cálculo (funciones puras de margen, precio e impuestos)
 * Requiere: 01-precios-utilidades.js, 02-precios-configuracion.js
 * ========================================================================== */

/** Divisor sobre precio: 1 - margen - comisión efectiva de tarjeta (mínimo 0.05). */
function Calcular_Divisor_Precio(margenPct, cfgTarjeta) {
    const tasaTarjeta = Math.min(0.9, Math.max(0, cfgTarjeta.tasaEfectiva || 0));
    return Math.max(0.05, 1 - margenPct / 100 - tasaTarjeta);
}

/** Desglosa un precio final (con impuestos): impuesto, comisión y ganancia. */
function Desglosar_Precio_Final(precioCon, costoTot, cfgImp, cfgTarjeta) {
    const baseSinCuota = Math.max(0, precioCon - cfgImp.cuotaFija);
    const precioSin = cfgImp.tasaAdValorem > 0 ? baseSinCuota / (1 + cfgImp.tasaAdValorem) : baseSinCuota;
    const impuesto = Math.max(0, precioCon - precioSin);

    const comisionBase = precioCon * cfgTarjeta.tasaComision;
    const ivaComision = comisionBase * cfgTarjeta.tasaIvaComision;
    const comision = comisionBase + ivaComision;

    return {
        precioSin,
        impuesto,
        comisionBase,
        ivaComision,
        comision,
        ganancia: precioCon - costoTot - impuesto - comision
    };
}

/** Arma el objeto de resultado con 4 decimales. */
function Armar_Resultado_Desglose(margenPct, precioCon, d) {
    const r4 = (n) => Number(n.toFixed(4));
    return {
        margen_pct: Number(margenPct.toFixed(2)),
        precio_sin_impuesto: r4(d.precioSin),
        impuesto: r4(d.impuesto),
        comision_tarjeta: r4(d.comision),
        comision_tarjeta_base: r4(d.comisionBase),
        comision_tarjeta_iva: r4(d.ivaComision),
        precio_final: r4(precioCon),
        ganancia: r4(d.ganancia)
    };
}

/**
 * Calcula precio neto, impuestos de venta, comisión bancaria de tarjeta y ganancia neta
 * usando margen sobre venta con divisor: 1 - margen - tasaEfectivaTarjeta,
 * y aplicando redondeo si `redondear_precios` está activo en `window.ajustes`.
 */
function Calcular_Desglose_Desde_Margen(costoBaseSub, costoBaseTot, margenPct, tipoMonto = 'incluye') {
    const m = Math.max(0, Parsear_Numero_Precios(margenPct, 0));
    const costoSub = Math.max(0, Number(costoBaseSub) || 0);
    const costoTot = Math.max(0, Number(costoBaseTot) || 0);

    const cfgImp = Obtener_Impuestos_Precios();
    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const cfgMoneda = Obtener_Config_Moneda_Y_Redondeo();
    const divisor = Calcular_Divisor_Precio(m, cfgTarjeta);

    const precioCon = tipoMonto === 'antes'
        ? (costoSub / divisor) * (1 + cfgImp.tasaAdValorem) + cfgImp.cuotaFija
        : costoTot / divisor;

    // Con redondeo activo, el margen mostrado se recalcula desde el precio redondeado.
    if (cfgMoneda.redondearPrecios && precioCon > 0) {
        return Calcular_Desglose_Desde_Precio(costoSub, costoTot, Redondear_Precio_Si_Aplica(precioCon, cfgMoneda), tipoMonto);
    }

    return Armar_Resultado_Desglose(m, precioCon, Desglosar_Precio_Final(precioCon, costoTot, cfgImp, cfgTarjeta));
}

/**
 * Calcula margen % sobre precio, impuestos de venta, comisión bancaria de tarjeta y
 * ganancia neta a partir de un precio final de venta capturado manualmente.
 */
function Calcular_Desglose_Desde_Precio(costoBaseSub, costoBaseTot, precioFinalInput, tipoMonto = 'incluye', opts = {}) {
    const { forzarMargenExacto = null } = opts;
    const precioCon = Math.max(0, Parsear_Numero_Precios(precioFinalInput, 0));
    const costoSub = Math.max(0, Number(costoBaseSub) || 0);
    const costoTot = Math.max(0, Number(costoBaseTot) || 0);

    const cfgImp = Obtener_Impuestos_Precios();
    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const tasaTarjeta = Math.min(0.9, Math.max(0, cfgTarjeta.tasaEfectiva || 0));

    const d = Desglosar_Precio_Final(precioCon, costoTot, cfgImp, cfgTarjeta);

    let margenPct;
    if (forzarMargenExacto !== null && Number.isFinite(parseFloat(forzarMargenExacto))) {
        margenPct = Math.max(0, parseFloat(forzarMargenExacto));
    } else {
        const base = tipoMonto === 'antes' ? d.precioSin : precioCon;
        const costo = tipoMonto === 'antes' ? costoSub : costoTot;
        margenPct = base > 0 ? Math.max(0, (1 - costo / base - tasaTarjeta) * 100) : 0;
    }

    return Armar_Resultado_Desglose(margenPct, precioCon, d);
}

/**
 * Calcula el desglose según el último campo editado ('precio' o 'margen').
 */
function Calcular_Desglose_Segun_Origen({ origen, precioFinal, margenPct, costoSub, costoTot, tipoMonto, margenDefecto }) {
    if (origen === 'precio' && Number.isFinite(precioFinal) && precioFinal >= 0) {
        const precio = Redondear_Precio_Si_Aplica(precioFinal, Obtener_Config_Moneda_Y_Redondeo());
        return Calcular_Desglose_Desde_Precio(costoSub, costoTot, precio, tipoMonto);
    }
    const m = Number.isFinite(margenPct) && margenPct >= 0 ? margenPct : margenDefecto;
    return Calcular_Desglose_Desde_Margen(costoSub, costoTot, m, tipoMonto);
}