/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 5/7 · Render (aviso, desglose, tarjetas, switch y recálculo por tarjeta)
 * Requiere: 01 a 04
 * ========================================================================== */

/**
 * Pinta o actualiza el aviso que explica cómo se calcula el precio de venta
 * (divisor de margen sobre precio, impuestos del perfil fiscal, comisión de tarjeta y redondeo).
 */
function Pintar_Aviso_Calculo_Precios(margenPct = MARGEN_GENERAL_DEFECTO, tipoMontoInfo = null) {
    const $seccion = $('#form-producto-precios');
    const $contenedorTarjetas = $('#contenedor-precios-presentaciones');
    if (!$seccion.length || !$contenedorTarjetas.length) return;

    const esc = Escapar_HTML_Precios;

    let $aviso = $('#aviso-calculo-precio-precios');
    if (!$aviso.length) {
        $aviso = $('<div id="aviso-calculo-precio-precios" class="p-3 rounded-8 bg-gray-100 border-1 border-default flex flex-column gap-1" role="note" aria-live="polite"></div>');
        $contenedorTarjetas.before($aviso);
    }

    const tipoMonto = tipoMontoInfo || Obtener_Costos_Base_Precios().tipo_monto_impuestos || 'incluye';
    const cfgImp = Obtener_Impuestos_Precios();
    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const cfgMoneda = Obtener_Config_Moneda_Y_Redondeo();

    const m = Math.max(0, Parsear_Numero_Precios(margenPct, MARGEN_GENERAL_DEFECTO));
    const divisor = Calcular_Divisor_Precio(m, cfgTarjeta);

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

    const activo = Obtener_Permitir_Decimales();
    const html = `
        <div id="contenedor-permitir-decimales" class="p-3 rounded-8 border-1 border-default bg-white flex items-center justify-between gap-2">
            <div class="flex flex-column">
                <span class="fs-3 fw-700 text-gray-900">Permitir decimales</span>
                <span id="precios-permitir-decimales-texto" class="fs-2 text-gray-500">${Texto_Permitir_Decimales(activo)}</span>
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
    const fmt = (n) => Formatear_Moneda_Precios(n, cfgMoneda);
    const total = Number(calc.precio_final) || 0;
    const ancho = (v) => (total > 0 ? Math.max(0, Math.min(100, (Number(v) / total) * 100)) : 0);
    const porcentaje = (v) => (total > 0 ? Math.round((Number(v) / total) * 100) : 0);

    const COLOR_COSTO = '#94a3b8';
    const COLOR_IMPUESTO = '#cbd5e1';
    const COLOR_COMISION = '#f59e0b';
    const COLOR_GANANCIA = 'var(--brand-600)';

    const barra = [
        [costoTot, COLOR_COSTO],
        [calc.impuesto, COLOR_IMPUESTO],
        [calc.comision_tarjeta, COLOR_COMISION],
        [calc.ganancia, COLOR_GANANCIA]
    ]
        .map(([valor, color]) => `<span style="width:${ancho(valor).toFixed(2)}%;background:${color};"></span>`)
        .join('');

    const punto = (color) =>
        `<span style="width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;flex-shrink:0;"></span>`;

    const numeros = 'font-variant-numeric:tabular-nums;';

    // Fila: punto + concepto | % | monto (columnas alineadas a la derecha)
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
                <strong class="fs-4 text-gray-900 js-desglose-total" style="${numeros}">${fmt(calc.precio_final)}</strong>
            </div>
            <div style="display:flex;height:10px;border-radius:999px;overflow:hidden;background:#e2e8f0;">${barra}</div>
            <div class="flex flex-column gap-2">
                ${concepto(COLOR_COSTO, 'Costo', 'js-desglose-costo', costoTot)}
                ${concepto(COLOR_IMPUESTO, 'Impuestos', 'js-desglose-impuesto', calc.impuesto)}
                ${concepto(COLOR_COMISION, `Comisión tarjeta (${Escapar_HTML_Precios(etiquetaTarjeta)})`, 'js-desglose-comision', calc.comision_tarjeta)}
                ${concepto(COLOR_GANANCIA, 'Ganancia', 'js-desglose-ganancia', calc.ganancia, calc.ganancia < 0 ? 'text-danger' : 'text-success')}
            </div>
            ${separador}
            <div class="flex justify-between items-center gap-2 fs-3">
                <span class="text-gray-600">Precio sin impuestos</span>
                <strong class="text-gray-900 js-desglose-subtotal" style="${numeros}">${fmt(calc.precio_sin_impuesto)}</strong>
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
    } = opciones;

    const $seccion = $('#form-producto-precios');
    const $contenedor = $('#contenedor-precios-presentaciones');
    if (!$seccion.length || !$contenedor.length) return null;

    const esc = Escapar_HTML_Precios;
    const costosInfo = Obtener_Costos_Base_Precios();
    const tipoMonto = costosInfo.tipo_monto_impuestos || 'incluye';
    const listaPresentaciones = Array.isArray(costosInfo.presentaciones) ? costosInfo.presentaciones : [];
    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const cfgMoneda = Obtener_Config_Moneda_Y_Redondeo();
    const codigoGeneral = Obtener_Codigo_General_Producto();
    const decimalesVenta = cfgMoneda.redondearPrecios ? 0 : 2;
    const decimalesMargen = 2;

    const margenGeneral = Math.max(
        0,
        Parsear_Numero_Precios(margenGeneralForzado ?? Obtener_Margen_General(), MARGEN_GENERAL_DEFECTO)
    );

    Pintar_Aviso_Calculo_Precios(margenGeneral, tipoMonto);
    Pintar_Switch_Permitir_Decimales();
    Marcar_Boton_Margen_Activo(margenGeneral);

    const previosGuardados = window._estadoBorradorPayload?.precios?.presentaciones || {};
    const ajustesPrevios = reemplazarAjustes ? {} : Leer_Ajustes_Tarjetas_Precios_DOM();

    const fmtMoney = (n) => Formatear_Moneda_Precios(n, cfgMoneda);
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

        // Ajuste personalizado: se conserva salvo que se pida reemplazarlo
        // (botón de margen general / margen personalizado).
        let esPersonalizado = false;
        let origenEdicion = 'margen';
        let calc;

        if (!reemplazarAjustes && fuente?.personalizado) {
            esPersonalizado = true;
            const precioGuardado = parseFloat(fuente.precio_final);
            origenEdicion = fuente.origen_edicion === 'precio' && Number.isFinite(precioGuardado) ? 'precio' : 'margen';
            calc = Calcular_Desglose_Segun_Origen({
                origen: origenEdicion,
                precioFinal: precioGuardado,
                margenPct: parseFloat(fuente.margen_pct),
                costoSub,
                costoTot,
                tipoMonto,
                margenDefecto: margenGeneral
            });
        } else {
            calc = Calcular_Desglose_Desde_Margen(costoSub, costoTot, margenGeneral, tipoMonto);
        }

        // Código propio: solo si difiere del general (si no, se hereda el general).
        const codigoBruto = fuente
            ? ('codigo_personalizado' in fuente ? fuente.codigo_personalizado : fuente.codigo)
            : '';
        let codigoPropio = String(codigoBruto || '').trim().toUpperCase();
        if (codigoPropio === codigoGeneral) codigoPropio = '';
        const codigoVisible = codigoPropio || codigoGeneral;

        const habilitadoValor = fuente && fuente.habilitado !== undefined ? Boolean(fuente.habilitado) : true;

        const claveEsc = esc(clave);
        const margenFmt = `${Number(calc.margen_pct.toFixed(2))}%`;
        const inputIdCodigo = `precio-codigo-${claveEsc}`;
        const inputIdMargen = `precio-margen-${claveEsc}`;
        const inputIdVenta = `precio-venta-${claveEsc}`;
        const inputIdHab = `precio-habilitado-${claveEsc}`;
        const ventaInicial = Formatear_Input_Precios(calc.precio_final, decimalesVenta);
        const margenInicial = Formatear_Input_Precios(calc.margen_pct, decimalesMargen);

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
                            <strong class="fs-4 ${calc.ganancia < 0 ? 'text-danger' : 'text-success'} js-precio-ganancia">${fmtMoney(calc.ganancia)}</strong>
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

    return Sincronizar_Estado_Precios();
}

/** Refleja el estado "habilitado" en la tarjeta (acento superior, texto y atenuado del resumen). */
function Aplicar_Estado_Habilitado_Tarjeta($card) {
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

    const cfgTarjeta = Obtener_Config_Comision_Tarjeta();
    const cfgMoneda = Obtener_Config_Moneda_Y_Redondeo();
    const decimalesVenta = cfgMoneda.redondearPrecios ? 0 : 2;
    const costoSub = Parsear_Numero_Precios($card.attr('data-costo-sub'), 0);
    const costoTot = Parsear_Numero_Precios($card.attr('data-costo-tot'), 0);

    const $inpMargen = $card.find('.js-precio-margen');
    const $inpVenta = $card.find('.js-precio-venta');

    const calc = Calcular_Desglose_Segun_Origen({
        origen: origenEdicion,
        precioFinal: Parsear_Numero_Precios($inpVenta.val(), 0),
        margenPct: Parsear_Numero_Precios($inpMargen.val(), 0),
        costoSub,
        costoTot,
        tipoMonto: $card.attr('data-tipo-monto') || 'incluye',
        margenDefecto: 0
    });

    if (origenEdicion === 'precio') {
        $inpMargen.val(Formatear_Input_Precios(calc.margen_pct, 2));
        if (normalizar && cfgMoneda.redondearPrecios) {
            $inpVenta.val(Formatear_Input_Precios(calc.precio_final, decimalesVenta));
        }
    } else {
        $inpVenta.val(Formatear_Input_Precios(calc.precio_final, decimalesVenta));
    }

    const fmtMoney = (n) => Formatear_Moneda_Precios(n, cfgMoneda);

    $card.attr({ 'data-origen-edicion': origenEdicion, 'data-personalizado': '1' });
    $card.find('.js-precio-final').text(fmtMoney(calc.precio_final));
    $card.find('.js-precio-costo').text(fmtMoney(costoTot));
    $card.find('.js-precio-margen-texto').text(`${Number(calc.margen_pct.toFixed(2))}%`);
    $card.find('.js-precio-ganancia')
        .text(fmtMoney(calc.ganancia))
        .toggleClass('text-danger', calc.ganancia < 0)
        .toggleClass('text-success', calc.ganancia >= 0);
    $card.find('.js-precio-badge-personalizado').show();
    $card.find('.js-desglose-precio-presentacion').html(
        Construir_Desglose_HTML(calc, costoTot, cfgMoneda, cfgTarjeta.etiqueta)
    );

    Sincronizar_Estado_Precios();
}