/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 5/7 · Render (aviso, desglose, tarjetas, switch y recálculo por tarjeta)
 * Requiere: 01 a 04
 * ========================================================================== */

function _Margen_Defecto_Render() {
    if (typeof MARGEN_GENERAL_DEFECTO !== 'undefined' && Number.isFinite(parseFloat(MARGEN_GENERAL_DEFECTO))) {
        return Math.max(0, parseFloat(MARGEN_GENERAL_DEFECTO));
    }
    if (typeof Obtener_Margen_General === 'function') {
        const m = parseFloat(Obtener_Margen_General());
        if (Number.isFinite(m) && m >= 0) return m;
    }
    return 30;
}

function _Esc_Render(txt) {
    if (typeof Escapar_HTML_Precios === 'function') {
        return Escapar_HTML_Precios(txt);
    }
    return String(txt ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function _Num_Render(val, respaldo = 0) {
    if (typeof Parsear_Numero_Precios === 'function') {
        const n = Parsear_Numero_Precios(val, respaldo);
        return Number.isFinite(n) ? n : respaldo;
    }
    const limp = String(val ?? '').replace(/[^0-9.-]/g, '').trim();
    const n = parseFloat(limp);
    return Number.isFinite(n) ? n : respaldo;
}

function _Fmt_Money_Render(n, cfgMoneda) {
    if (typeof Formatear_Moneda_Precios === 'function') {
        return Formatear_Moneda_Precios(n, cfgMoneda);
    }
    const num = Number.isFinite(parseFloat(n)) ? parseFloat(n) : 0;
    const simbolo = cfgMoneda?.simboloMoneda || '$';
    const locale = cfgMoneda?.locale || 'es-MX';
    const dec = cfgMoneda?.redondearPrecios ? 0 : 2;
    return `${simbolo}${num.toLocaleString(locale, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec
    })}`;
}

function _Fmt_Input_Render(n, decimales = 2) {
    if (typeof Formatear_Input_Precios === 'function') {
        return Formatear_Input_Precios(n, decimales);
    }
    const num = Number.isFinite(parseFloat(n)) ? parseFloat(n) : 0;
    return decimales === 0 ? String(Math.round(num)) : num.toFixed(decimales);
}

function _Leer_Presentaciones_Guardadas_Render() {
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

    const pres = combinado?.precios?.presentaciones;
    return pres && typeof pres === 'object' ? pres : {};
}

/**
 * Pinta o actualiza el aviso que explica cómo se calcula el precio de venta
 * (divisor de margen sobre precio, impuestos del perfil fiscal, comisión de tarjeta y redondeo).
 */
function Pintar_Aviso_Calculo_Precios(margenPct = _Margen_Defecto_Render(), tipoMontoInfo = null) {
    const $seccion = $('#form-producto-precios');
    const $contenedorTarjetas = $('#contenedor-precios-presentaciones');
    if (!$seccion.length || !$contenedorTarjetas.length) return;

    const esc = _Esc_Render;
    const margenDef = _Margen_Defecto_Render();

    let $aviso = $('#aviso-calculo-precio-precios');
    if (!$aviso.length) {
        $aviso = $('<div id="aviso-calculo-precio-precios" class="p-3 rounded-8 bg-gray-100 border-1 border-default flex flex-column gap-1" role="note" aria-live="polite"></div>');
        $contenedorTarjetas.before($aviso);
    }

    const costosBase = typeof Obtener_Costos_Base_Precios === 'function'
        ? Obtener_Costos_Base_Precios()
        : { tipo_monto_impuestos: 'incluye' };

    const tipoMonto = tipoMontoInfo || costosBase?.tipo_monto_impuestos || 'incluye';

    const cfgImp = typeof Obtener_Impuestos_Precios === 'function'
        ? Obtener_Impuestos_Precios()
        : { nombrePerfil: 'IVA 16%', tasaAdValorem: 0.16, cuotaFija: 0 };

    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { tasaEfectiva: 0, etiqueta: 'Sin comisión (0%)' };

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { codigoIso: 'MXN', simboloMoneda: '$', locale: 'es-MX', redondearPrecios: false };

    const m = Math.max(0, _Num_Render(margenPct, margenDef));
    const divisor = typeof Calcular_Divisor_Precio === 'function'
        ? Calcular_Divisor_Precio(m, cfgTarjeta)
        : Math.max(0.05, 1 - m / 100 - (cfgTarjeta?.tasaEfectiva || 0));

    const baseCostoTexto = tipoMonto === 'antes'
        ? 'costo sin impuestos (base prorrateada del Paso 6)'
        : 'costo con impuestos (base prorrateada del Paso 6)';

    const textoImpuestos = tipoMonto === 'antes'
        ? `se calculan sobre el precio neto según el perfil (${cfgImp.nombrePerfil}).`
        : `se desglosan del precio final según el perfil (${cfgImp.nombrePerfil}).`;

    const textoRedondeo = cfgMoneda.redondearPrecios
        ? `El redondeo automático está <strong>ACTIVO</strong> (al entero más cercano en ${esc(cfgMoneda.codigoIso)} "${esc(cfgMoneda.simboloMoneda)}"), ajustando en consecuencia el margen y la ganancia mostrados.`
        : `El redondeo automático está <strong>INACTIVO</strong> (2 decimales en ${esc(cfgMoneda.codigoIso)} "${esc(cfgMoneda.simboloMoneda)}").`;

    $aviso.html(`
        <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="fs-3 fw-700 text-gray-900">¿Cómo se calcula el precio de venta?</span>
            <span class="fs-2 fw-600 text-brand bg-brand-soft px-2 py-0.5 rounded-8">Divisor: 1 / (1 - margen - comisión tarjeta) · ${esc(cfgMoneda.codigoIso)}</span>
        </div>
        <p class="fs-2 text-gray-600 m-0 fw-500">
            Tomamos el <strong>${esc(baseCostoTexto)}</strong> y aplicamos margen sobre venta usando el divisor <strong>1 / (1 - margen% - comisión efectiva de tarjeta)</strong> (con margen de <strong>${esc(Number(m.toFixed(2)))}%</strong> y comisión de tarjeta <strong>${esc(cfgTarjeta.etiqueta)}</strong>, el divisor actual es <strong>${esc(divisor.toFixed(4))}</strong>). Los impuestos ${esc(textoImpuestos)} ${textoRedondeo} Si dejas el código de presentación vacío, se usa el código general del producto.
        </p>
    `);
}

/**
 * Crea (una sola vez) el switch "Permitir decimales" encima de las tarjetas, bajo el aviso de cálculo.
 * Si la página ya trae un `#precios-permitir-decimales` propio, se reutiliza y no se crea otro.
 */
function Pintar_Switch_Permitir_Decimales() {
    if ($('#precios-permitir-decimales').length) return;

    const $aviso = $('#aviso-calculo-precio-precios');
    const $contenedorTarjetas = $('#contenedor-precios-presentaciones');
    if (!$contenedorTarjetas.length) return;

    const activo = typeof Obtener_Permitir_Decimales === 'function'
        ? Obtener_Permitir_Decimales()
        : true;

    const textoDec = typeof Texto_Permitir_Decimales === 'function'
        ? Texto_Permitir_Decimales(activo)
        : (activo ? 'Se pueden vender fracciones (ej. media unidad)' : 'Solo se venden unidades completas');

    const html = `
        <div id="contenedor-permitir-decimales" class="p-3 rounded-8 border-1 border-default bg-white flex items-center justify-between gap-2">
            <div class="flex flex-column">
                <span class="fs-3 fw-700 text-gray-900">Permitir decimales</span>
                <span id="precios-permitir-decimales-texto" class="fs-2 text-gray-500">${_Esc_Render(textoDec)}</span>
            </div>
            <label class="toggle-switch" for="precios-permitir-decimales" aria-label="Permitir decimales">
                <input type="checkbox" id="precios-permitir-decimales" name="precios[permitir_decimales]" value="1" ${activo ? 'checked' : ''}>
                <span class="toggle-switch-background"><span class="toggle-switch-handle"></span></span>
            </label>
        </div>
    `;

    if ($aviso.length) $aviso.after(html);
    else $contenedorTarjetas.before(html);
}

/**
 * Construye el HTML del desglose detallado de una presentación:
 * precio final arriba, barra de proporciones y una tabla alineada
 * (concepto · % del precio · monto) con costo, impuestos, comisión y ganancia.
 */
function Construir_Desglose_HTML(calc, costoTot, cfgMoneda, etiquetaTarjeta) {
    const fmt = (n) => _Fmt_Money_Render(n, cfgMoneda);
    const total = Number(calc?.precio_final) || 0;
    const costoVal = Number(costoTot) || 0;
    const impVal = Number(calc?.impuesto) || 0;
    const comVal = Number(calc?.comision_tarjeta) || 0;
    const ganVal = Number(calc?.ganancia) || 0;
    const subSinImp = Number(calc?.precio_sin_impuesto) || 0;

    const ancho = (v) => (total > 0 ? Math.max(0, Math.min(100, (Math.max(0, Number(v) || 0) / total) * 100)) : 0);
    const porcentaje = (v) => (total > 0 ? Math.round((Number(v || 0) / total) * 100) : 0);

    const COLOR_COSTO = '#94a3b8';
    const COLOR_IMPUESTO = '#cbd5e1';
    const COLOR_COMISION = '#f59e0b';
    const COLOR_GANANCIA = 'var(--brand-600)';

    const barra = [
        [costoVal, COLOR_COSTO],
        [impVal, COLOR_IMPUESTO],
        [comVal, COLOR_COMISION],
        [ganVal, COLOR_GANANCIA]
    ]
        .map(([valor, color]) => `<span style="width:${ancho(valor).toFixed(2)}%;background:${color};"></span>`)
        .join('');

    const punto = (color) =>
        `<span style="width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;flex-shrink:0;"></span>`;

    const numeros = 'font-variant-numeric:tabular-nums;';

    const concepto = (color, etiqueta, clase, valor, colorMonto = 'text-gray-900') => `
            <div class="flex items-center gap-2 fs-3">
                <span class="flex items-center gap-2 text-gray-700" style="flex:1;min-width:0;">${punto(color)}${etiqueta}</span>
                <span class="fs-2 text-gray-500" style="min-width:40px;text-align:right;${numeros}">${porcentaje(valor)}%</span>
                <strong class="${colorMonto} ${clase}" style="min-width:90px;text-align:right;${numeros}">${fmt(valor)}</strong>
            </div>`;

    const separador = '<div style="border-top:1px solid rgba(100,116,139,.25);"></div>';

    return `
        <div class="p-3 rounded-8 bg-gray-100 flex flex-column gap-3">
            <div class="flex justify-between items-center gap-2">
                <span class="fs-4 fw-700 text-gray-900">Precio final</span>
                <strong class="fs-4 text-gray-900 js-desglose-total" style="${numeros}">${fmt(total)}</strong>
            </div>
            <div style="display:flex;height:10px;border-radius:999px;overflow:hidden;background:#e2e8f0;">${barra}</div>
            <div class="flex flex-column gap-2">
                ${concepto(COLOR_COSTO, 'Costo', 'js-desglose-costo', costoVal)}
                ${concepto(COLOR_IMPUESTO, 'Impuestos', 'js-desglose-impuesto', impVal)}
                ${concepto(COLOR_COMISION, `Comisión tarjeta (${_Esc_Render(etiquetaTarjeta)})`, 'js-desglose-comision', comVal)}
                ${concepto(COLOR_GANANCIA, 'Ganancia', 'js-desglose-ganancia', ganVal, ganVal < 0 ? 'text-danger' : 'text-success')}
            </div>
            ${separador}
            <div class="flex justify-between items-center gap-2 fs-3">
                <span class="text-gray-600">Precio sin impuestos</span>
                <strong class="text-gray-900 js-desglose-subtotal" style="${numeros}">${fmt(subSinImp)}</strong>
            </div>
        </div>
    `;
}

/**
 * Renderiza el aviso de cálculo y las tarjetas de precios en `#contenedor-precios-presentaciones`.
 */
function Calcular_Y_Pintar_Precios(opciones = {}) {
    const {
        margenGeneralForzado = null,
        ajustesExternos = null,
        reemplazarAjustes = false
    } = opciones || {};

    const $seccion = $('#form-producto-precios');
    const $contenedor = $('#contenedor-precios-presentaciones');
    if (!$seccion.length || !$contenedor.length) return null;

    const esc = _Esc_Render;
    const margenDef = _Margen_Defecto_Render();

    const costosInfo = typeof Obtener_Costos_Base_Precios === 'function'
        ? Obtener_Costos_Base_Precios()
        : { tipo_monto_impuestos: 'incluye', presentaciones: [] };

    const tipoMonto = costosInfo?.tipo_monto_impuestos || 'incluye';
    const listaPresentaciones = Array.isArray(costosInfo?.presentaciones) ? costosInfo.presentaciones : [];

    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { incluirComision: false, tasaComision: 0, tasaIvaComision: 0, tasaEfectiva: 0, etiqueta: 'Sin comisión (0%)' };

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { codigoIso: 'MXN', simboloMoneda: '$', locale: 'es-MX', redondearPrecios: false };

    const codigoGeneral = typeof Obtener_Codigo_General_Producto === 'function'
        ? String(Obtener_Codigo_General_Producto() || '').trim().toUpperCase()
        : '';

    const margenActual = typeof Obtener_Margen_General === 'function'
        ? Obtener_Margen_General()
        : margenDef;

    const decimalesVenta = cfgMoneda.redondearPrecios ? 0 : 2;
    const decimalesMargen = 2;

    const margenGeneral = Math.max(
        0,
        _Num_Render(margenGeneralForzado ?? margenActual, margenDef)
    );

    Pintar_Aviso_Calculo_Precios(margenGeneral, tipoMonto);
    Pintar_Switch_Permitir_Decimales();

    if (typeof Marcar_Boton_Margen_Activo === 'function') {
        Marcar_Boton_Margen_Activo(margenGeneral);
    }

    const previosGuardados = _Leer_Presentaciones_Guardadas_Render();
    const ajustesPrevios = (!reemplazarAjustes && typeof Leer_Ajustes_Tarjetas_Precios_DOM === 'function')
        ? Leer_Ajustes_Tarjetas_Precios_DOM()
        : {};

    const fmtMoney = (n) => _Fmt_Money_Render(n, cfgMoneda);
    const iconoCaja = '<i class="ph ph-package fs-5"></i>';

    const tarjetasHtml = listaPresentaciones.map((pres) => {
        const clave = String(pres.clave);
        const nombre = String(pres.nombre || 'PRESENTACIÓN').trim().toUpperCase();
        const piezas = Math.max(1, Number(pres.piezas) || 1);
        const unidadBase = String(pres.unidadBase || 'PIEZA').toLowerCase();
        const equivTexto = `${piezas.toLocaleString(cfgMoneda.locale)} ${unidadBase}`;
        const costoSub = Number(pres.subtotal) || 0;
        const costoTot = Number(pres.total) || 0;

        const fuente = ajustesExternos?.[clave] || ajustesPrevios[clave] || previosGuardados[clave] || null;

        let esPersonalizado = false;
        let origenEdicion = 'margen';
        let calc;

        if (!reemplazarAjustes && fuente?.personalizado) {
            esPersonalizado = true;
            const precioGuardado = parseFloat(fuente.precio_final);
            origenEdicion = fuente.origen_edicion === 'precio' && Number.isFinite(precioGuardado) ? 'precio' : 'margen';

            if (typeof Calcular_Desglose_Segun_Origen === 'function') {
                calc = Calcular_Desglose_Segun_Origen({
                    origen: origenEdicion,
                    precioFinal: precioGuardado,
                    margenPct: parseFloat(fuente.margen_pct),
                    costoSub,
                    costoTot,
                    tipoMonto,
                    margenDefecto: margenGeneral
                });
            }
        } else if (typeof Calcular_Desglose_Desde_Margen === 'function') {
            calc = Calcular_Desglose_Desde_Margen(costoSub, costoTot, margenGeneral, tipoMonto);
        }

        if (!calc) {
            calc = {
                margen_pct: margenGeneral,
                precio_sin_impuesto: costoSub,
                impuesto: 0,
                comision_tarjeta: 0,
                precio_final: costoTot,
                ganancia: 0
            };
        }

        const codigoBruto = fuente
            ? ('codigo_personalizado' in fuente ? fuente.codigo_personalizado : fuente.codigo)
            : '';
        let codigoPropio = String(codigoBruto || '').trim().toUpperCase();
        if (codigoPropio === codigoGeneral) codigoPropio = '';
        const codigoVisible = codigoPropio || codigoGeneral;

        const habilitadoValor = fuente && fuente.habilitado !== undefined ? Boolean(fuente.habilitado) : true;

        const claveEsc = esc(clave);
        const margenFmt = `${Number((Number(calc.margen_pct) || 0).toFixed(2))}%`;
        const inputIdCodigo = `precio-codigo-${claveEsc}`;
        const inputIdMargen = `precio-margen-${claveEsc}`;
        const inputIdVenta = `precio-venta-${claveEsc}`;
        const inputIdHab = `precio-habilitado-${claveEsc}`;
        const ventaInicial = _Fmt_Input_Render(calc.precio_final, decimalesVenta);
        const margenInicial = _Fmt_Input_Render(calc.margen_pct, decimalesMargen);

        return `
            <div class="p-3 gap-3 border-2 border-default bg-white rounded-8 flex flex-column js-precio-presentacion"
                 data-presentacion="${claveEsc}"
                 data-piezas="${piezas}"
                 data-unidad-base="${esc(unidadBase)}"
                 data-costo-sub="${costoSub}"
                 data-costo-tot="${costoTot}"
                 data-tipo-monto="${esc(tipoMonto)}"
                 data-personalizado="${esPersonalizado ? '1' : '0'}"
                 data-origen-edicion="${origenEdicion}"
                 style="border-top:3px solid ${habilitadoValor ? 'var(--brand-600)' : '#cbd5e1'};">

                <div class="flex justify-between items-center gap-2">
                    <div class="flex items-center gap-2">
                        <span class="text-brand bg-brand-soft rounded-8 flex-center" style="width:36px;height:36px;">${iconoCaja}</span>
                        <div class="flex flex-column">
                            <strong style="text-transform:uppercase;">${esc(nombre)}</strong>
                            <span class="fs-2 text-gray-500">${esc(equivTexto)}</span>
                        </div>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="fs-2 fw-600 text-gray-600 js-precio-habilitado-texto">${habilitadoValor ? 'Habilitado' : 'Deshabilitado'}</span>
                        <label class="toggle-switch" for="${inputIdHab}" aria-label="Habilitado para venta">
                            <input type="checkbox" id="${inputIdHab}" name="precios[${claveEsc}][habilitado]" value="1" class="js-precio-habilitado" ${habilitadoValor ? 'checked' : ''}>
                            <span class="toggle-switch-background"><span class="toggle-switch-handle"></span></span>
                        </label>
                    </div>
                </div>

                <div class="flex flex-column gap-3 js-precio-resumen" style="transition:opacity .2s ease;${habilitadoValor ? '' : 'opacity:.55;'}">
                    <div class="p-3 rounded-8 bg-brand-soft flex items-center justify-between gap-2">
                        <div class="flex flex-column">
                            <span class="fs-3 fw-600 text-gray-600">Precio de venta</span>
                            <span class="fs-6 fw-700 text-gray-900 js-precio-final">${fmtMoney(calc.precio_final)}</span>
                        </div>
                        <span class="fs-2 fw-600 text-brand bg-white px-2 py-0.5 rounded-8 js-precio-badge-personalizado" style="${esPersonalizado ? '' : 'display:none;'}">Personalizado</span>
                    </div>

                    <div class="flex gap-2">
                        <div class="flex-1 p-2 rounded-8 bg-gray-100 flex flex-column">
                            <span class="fs-2 text-gray-500 flex items-center gap-1"><i class="ph ph-coins"></i>Costo</span>
                            <strong class="fs-4 text-gray-900 js-precio-costo">${fmtMoney(costoTot)}</strong>
                        </div>
                        <div class="flex-1 p-2 rounded-8 bg-gray-100 flex flex-column">
                            <span class="fs-2 text-gray-500 flex items-center gap-1"><i class="ph ph-percent"></i>Margen</span>
                            <strong class="fs-4 text-gray-900 js-precio-margen-texto">${esc(margenFmt)}</strong>
                        </div>
                        <div class="flex-1 p-2 rounded-8 bg-gray-100 flex flex-column">
                            <span class="fs-2 text-gray-500 flex items-center gap-1"><i class="ph ph-trend-up"></i>Ganancia</span>
                            <strong class="fs-4 ${(Number(calc.ganancia) || 0) < 0 ? 'text-danger' : 'text-success'} js-precio-ganancia">${fmtMoney(calc.ganancia)}</strong>
                        </div>
                    </div>

                    <div class="flex flex-column gap-2">
                        <span class="fs-3 fw-700 text-gray-700">Desglose del precio</span>
                        <div class="js-desglose-precio-presentacion">
                            ${Construir_Desglose_HTML(calc, costoTot, cfgMoneda, cfgTarjeta.etiqueta)}
                        </div>
                    </div>
                </div>

                <div class="flex flex-column gap-1" style="border-top:1px solid var(--gray-200, #e2e8f0);padding-top:12px;">
                    <span class="fs-2 fw-700 text-gray-500" style="text-transform:uppercase;letter-spacing:.04em;">Editar precio</span>
                    <div class="flex items-center justify-between gap-2 mt-1">
                        <label for="${inputIdVenta}" class="fs-4 fw-600">Precio venta ${esc(cfgMoneda.simboloMoneda)}:</label>
                        <div class="w-200"><input type="text" id="${inputIdVenta}" name="precios[${claveEsc}][precio_venta]" class="js-precio-venta" value="${esc(ventaInicial)}" autocomplete="off"></div>
                    </div>

                    <div class="flex items-center justify-between gap-2 mt-1">
                        <label for="${inputIdMargen}" class="fs-4 fw-600">Margen %:</label>
                        <div class="w-200"><input type="text" id="${inputIdMargen}" name="precios[${claveEsc}][margen]" class="js-precio-margen" value="${esc(margenInicial)}" autocomplete="off"></div>
                    </div>

                    <div class="flex items-center justify-between gap-2 mt-1">
                        <label for="${inputIdCodigo}" class="fs-4 fw-600">Código</label>
                        <div class="flex-1"><input type="text" id="${inputIdCodigo}" name="precios[${claveEsc}][codigo]" class="input-mayus js-precio-codigo" value="${esc(codigoVisible)}" data-codigo-general="${esc(codigoGeneral)}" placeholder="${esc(codigoGeneral || 'Código del producto')}" autocomplete="off"></div>
                    </div>

                    <span class="error-produ-msg fs-2 text-danger fw-600" style="display: none;"></span>
                </div>
            </div>
        `;
    });

    $contenedor.html(tarjetasHtml.join(''));

    if (typeof InputService !== 'undefined' && typeof InputService.numerosDecimales === 'function') {
        const selector = (el) => `#${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(el.id) : el.id}`;
        $contenedor.find('.js-precio-venta').each(function () {
            if (this.id) InputService.numerosDecimales(selector(this), decimalesVenta, 'right');
        });
        $contenedor.find('.js-precio-margen').each(function () {
            if (this.id) InputService.numerosDecimales(selector(this), decimalesMargen, 'right');
        });
    }

    if (!window._sincronizandoCascadaPrecios && typeof Sincronizar_Estado_Precios === 'function') {
        return Sincronizar_Estado_Precios();
    }

    return window._estadoBorradorPayload?.precios || null;
}

/** Refleja el estado "habilitado" en la tarjeta (acento superior, texto y atenuado del resumen). */
function Aplicar_Estado_Habilitado_Tarjeta($card) {
    if (!$card || !$card.length) return;
    const activo = $card.find('.js-precio-habilitado').is(':checked');
    $card.css('border-top-color', activo ? 'var(--brand-600)' : '#cbd5e1');
    $card.find('.js-precio-resumen').css('opacity', activo ? '' : '0.55');
    $card.find('.js-precio-habilitado-texto').text(activo ? 'Habilitado' : 'Deshabilitado');
}

/**
 * Recalcula una tarjeta `.js-precio-presentacion` al modificar el Margen (%) o el Precio de venta.
 * `normalizar` (solo en `change`) reescribe el precio redondeado en el propio input;
 * hacerlo mientras se escribe estropearía la captura.
 */
function Recalcular_Tarjeta_Precio($card, origenEdicion = 'margen', normalizar = false) {
    if (!$card || !$card.length) return;

    const cfgTarjeta = typeof Obtener_Config_Comision_Tarjeta === 'function'
        ? Obtener_Config_Comision_Tarjeta()
        : { incluirComision: false, tasaComision: 0, tasaIvaComision: 0, tasaEfectiva: 0, etiqueta: 'Sin comisión (0%)' };

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { codigoIso: 'MXN', simboloMoneda: '$', locale: 'es-MX', redondearPrecios: false };

    const decimalesVenta = cfgMoneda.redondearPrecios ? 0 : 2;
    const costoSub = _Num_Render($card.attr('data-costo-sub'), 0);
    const costoTot = _Num_Render($card.attr('data-costo-tot'), 0);

    const $inpMargen = $card.find('.js-precio-margen');
    const $inpVenta = $card.find('.js-precio-venta');

    const calc = typeof Calcular_Desglose_Segun_Origen === 'function'
        ? Calcular_Desglose_Segun_Origen({
            origen: origenEdicion,
            precioFinal: _Num_Render($inpVenta.val(), 0),
            margenPct: _Num_Render($inpMargen.val(), 0),
            costoSub,
            costoTot,
            tipoMonto: $card.attr('data-tipo-monto') || 'incluye',
            margenDefecto: 0
        })
        : {
            margen_pct: _Num_Render($inpMargen.val(), 0),
            precio_sin_impuesto: costoSub,
            impuesto: 0,
            comision_tarjeta: 0,
            precio_final: _Num_Render($inpVenta.val(), 0),
            ganancia: 0
        };

    if (origenEdicion === 'precio') {
        $inpMargen.val(_Fmt_Input_Render(calc.margen_pct, 2));
        if (normalizar && cfgMoneda.redondearPrecios) {
            $inpVenta.val(_Fmt_Input_Render(calc.precio_final, decimalesVenta));
        }
    } else {
        $inpVenta.val(_Fmt_Input_Render(calc.precio_final, decimalesVenta));
    }

    const fmtMoney = (n) => _Fmt_Money_Render(n, cfgMoneda);

    $card.attr({ 'data-origen-edicion': origenEdicion, 'data-personalizado': '1' });
    $card.find('.js-precio-final').text(fmtMoney(calc.precio_final));
    $card.find('.js-precio-costo').text(fmtMoney(costoTot));
    $card.find('.js-precio-margen-texto').text(`${Number((Number(calc.margen_pct) || 0).toFixed(2))}%`);
    $card.find('.js-precio-ganancia')
        .text(fmtMoney(calc.ganancia))
        .toggleClass('text-danger', (Number(calc.ganancia) || 0) < 0)
        .toggleClass('text-success', (Number(calc.ganancia) || 0) >= 0);
    $card.find('.js-precio-badge-personalizado').show();
    $card.find('.js-desglose-precio-presentacion').html(
        Construir_Desglose_HTML(calc, costoTot, cfgMoneda, cfgTarjeta.etiqueta)
    );

    if (!window._sincronizandoCascadaPrecios && typeof Sincronizar_Estado_Precios === 'function') {
        Sincronizar_Estado_Precios();
    }
}