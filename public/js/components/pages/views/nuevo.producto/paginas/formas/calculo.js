/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 3/7 · Cálculo (funciones puras de margen, precio e impuestos)
 * Requiere: 01-precios-utilidades.js, 02-precios-configuracion.js
 * ========================================================================== */

function _Num_Puro_Precio(val, respaldo = 0) {
    if (typeof Parsear_Numero_Precios === 'function') {
        const n = Parsear_Numero_Precios(val, respaldo);
        return Number.isFinite(n) ? n : respaldo;
    }
    const limp = String(val ?? '').replace(/[^0-9.-]/g, '').trim();
    const n = parseFloat(limp);
    return Number.isFinite(n) ? n : respaldo;
}

function _Redondear_Seguro_Precio(valor, cfgMoneda) {
    const num = Math.max(0, _Num_Puro_Precio(valor, 0));
    if (typeof Redondear_Precio_Si_Aplica === 'function') {
        const r = Redondear_Precio_Si_Aplica(num, cfgMoneda);
        return Number.isFinite(r) ? Math.max(0, r) : num;
    }
    return cfgMoneda?.redondearPrecios ? Math.round(num) : num;
}

/** Divisor sobre precio: 1 - margen - comisión efectiva de tarjeta (mínimo 0.05). */
function Calcular_Divisor_Precio(margenPct, cfgTarjeta = {}) {
    const m = Math.max(0, _Num_Puro_Precio(margenPct, 0));
    const tasaTarjeta = Math.min(0.9, Math.max(0, _Num_Puro_Precio(cfgTarjeta?.tasaEfectiva, 0)));
    return Math.max(0.05, 1 - m / 100 - tasaTarjeta);
}

/** Desglosa un precio final (con impuestos): impuesto, comisión y ganancia. */
function Desglosar_Precio_Final(precioCon, costoTot, cfgImp = {}, cfgTarjeta = {}) {
    const pCon = Math.max(0, _Num_Puro_Precio(precioCon, 0));
    const cTot = Math.max(0, _Num_Puro_Precio(costoTot, 0));
    const tasaAdValorem = Math.max(0, _Num_Puro_Precio(cfgImp?.tasaAdValorem, 0));
    const cuotaFija = Math.max(0, _Num_Puro_Precio(cfgImp?.cuotaFija, 0));
    const tasaComision = Math.max(0, _Num_Puro_Precio(cfgTarjeta?.tasaComision, 0));
    const tasaIvaComision = Math.max(0, _Num_Puro_Precio(cfgTarjeta?.tasaIvaComision, 0));

    const baseSinCuota = Math.max(0, pCon - cuotaFija);
    const precioSin = tasaAdValorem > 0
        ? baseSinCuota / (1 + tasaAdValorem)
        : baseSinCuota;
    const impuesto = Math.max(0, pCon - precioSin);

    const comisionBase = pCon * tasaComision;
    const ivaComision = comisionBase * tasaIvaComision;
    const comision = comisionBase + ivaComision;

    return {
        precioSin,
        impuesto,
        comisionBase,
        ivaComision,
        comision,
        ganancia: pCon - cTot - impuesto - comision
    };
}

/** Arma el objeto de resultado con 4 decimales. */
function Armar_Resultado_Desglose(margenPct, precioCon, d) {
    const r4 = (n) => Number((Number.isFinite(n) ? n : 0).toFixed(4));
    const pCon = Math.max(0, _Num_Puro_Precio(precioCon, 0));
    const mPct = Math.max(0, _Num_Puro_Precio(margenPct, 0));

    return {
        margen_pct: Number(mPct.toFixed(2)),
        precio_sin_impuesto: r4(d?.precioSin),
        impuesto: r4(d?.impuesto),
        comision_tarjeta: r4(d?.comision),
        comision_tarjeta_base: r4(d?.comisionBase),
        comision_tarjeta_iva: r4(d?.ivaComision),
        precio_final: r4(pCon),
        ganancia: r4(d?.ganancia)
    };
}

/**
 * Calcula precio neto, impuestos de venta, comisión bancaria de tarjeta y ganancia neta
 * usando margen sobre venta con divisor: 1 - margen - tasaEfectivaTarjeta,
 * y aplicando redondeo si `redondear_precios` está activo en `window.ajustes`.
 */
function Calcular_Desglose_Desde_Margen(costoBaseSub, costoBaseTot, margenPct, tipoMonto = 'incluye') {
    const m = Math.max(0, _Num_Puro_Precio(margenPct, 0));
    const costoSub = Math.max(0, _Num_Puro_Precio(costoBaseSub, 0));
    const costoTot = Math.max(0, _Num_Puro_Precio(costoBaseTot, 0));
    const modo = tipoMonto === 'antes' ? 'antes' : 'incluye';

    const cfgImp = typeof Obtener_Impuestos_Precios === 'function'
        ? Obtener_Impuestos_Precios()
        : { tasaAdValorem: 0, cuotaFija: 0 };

    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { tasaComision: 0, tasaIvaComision: 0, tasaEfectiva: 0 };

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { redondearPrecios: false };

    const divisor = Calcular_Divisor_Precio(m, cfgTarjeta);
    const tasaAdValorem = Math.max(0, _Num_Puro_Precio(cfgImp?.tasaAdValorem, 0));
    const cuotaFija = Math.max(0, _Num_Puro_Precio(cfgImp?.cuotaFija, 0));

    const precioCon = modo === 'antes'
        ? (costoSub / divisor) * (1 + tasaAdValorem) + cuotaFija
        : costoTot / divisor;

    if (cfgMoneda?.redondearPrecios && precioCon > 0) {
        const precioRedondeado = _Redondear_Seguro_Precio(precioCon, cfgMoneda);
        if (Math.abs(precioRedondeado - precioCon) > 0.0001) {
            return Calcular_Desglose_Desde_Precio(costoSub, costoTot, precioRedondeado, modo);
        }
    }

    return Armar_Resultado_Desglose(m, precioCon, Desglosar_Precio_Final(precioCon, costoTot, cfgImp, cfgTarjeta));
}

/**
 * Calcula margen % sobre precio, impuestos de venta, comisión bancaria de tarjeta y
 * ganancia neta a partir de un precio final de venta capturado manualmente.
 */
function Calcular_Desglose_Desde_Precio(costoBaseSub, costoBaseTot, precioFinalInput, tipoMonto = 'incluye', opts = {}) {
    const { forzarMargenExacto = null } = opts || {};
    const precioCon = Math.max(0, _Num_Puro_Precio(precioFinalInput, 0));
    const costoSub = Math.max(0, _Num_Puro_Precio(costoBaseSub, 0));
    const costoTot = Math.max(0, _Num_Puro_Precio(costoBaseTot, 0));
    const modo = tipoMonto === 'antes' ? 'antes' : 'incluye';

    const cfgImp = typeof Obtener_Impuestos_Precios === 'function'
        ? Obtener_Impuestos_Precios()
        : { tasaAdValorem: 0, cuotaFija: 0 };

    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { tasaComision: 0, tasaIvaComision: 0, tasaEfectiva: 0 };

    const tasaTarjeta = Math.min(0.9, Math.max(0, _Num_Puro_Precio(cfgTarjeta?.tasaEfectiva, 0)));
    const d = Desglosar_Precio_Final(precioCon, costoTot, cfgImp, cfgTarjeta);

    let margenPct;
    if (forzarMargenExacto !== null && Number.isFinite(parseFloat(forzarMargenExacto))) {
        margenPct = Math.max(0, parseFloat(forzarMargenExacto));
    } else {
        const base = modo === 'antes' ? d.precioSin : precioCon;
        const costo = modo === 'antes' ? costoSub : costoTot;
        margenPct = base > 0 ? Math.max(0, (1 - costo / base - tasaTarjeta) * 100) : 0;
    }

    return Armar_Resultado_Desglose(margenPct, precioCon, d);
}

/**
 * Calcula el desglose según el último campo editado ('precio' o 'margen').
 */
function Calcular_Desglose_Segun_Origen({
    origen = 'margen',
    precioFinal,
    margenPct,
    costoSub,
    costoTot,
    tipoMonto = 'incluye',
    margenDefecto = 0
} = {}) {
    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { redondearPrecios: false };

    const pNum = _Num_Puro_Precio(precioFinal, NaN);
    if (origen === 'precio' && Number.isFinite(pNum) && pNum >= 0) {
        const precio = _Redondear_Seguro_Precio(pNum, cfgMoneda);
        return Calcular_Desglose_Desde_Precio(costoSub, costoTot, precio, tipoMonto);
    }

    const mNum = _Num_Puro_Precio(margenPct, NaN);
    const mDef = Math.max(0, _Num_Puro_Precio(margenDefecto, 0));
    const m = Number.isFinite(mNum) && mNum >= 0 ? mNum : mDef;
    return Calcular_Desglose_Desde_Margen(costoSub, costoTot, m, tipoMonto);
}