function Obtener_Datos_Borrador_Combinados_Costos(borrador = window.borradorProducto) {
    const local = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(
            borrador?.ID ?? borrador?.id_borrador ?? null,
            borrador?.token ?? null
        )
        : null;

    let datosBorrador = borrador?.datos;
    if (typeof datosBorrador === 'string') {
        try {
            datosBorrador = JSON.parse(datosBorrador);
        } catch (_e) {
            datosBorrador = {};
        }
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const limpiar = (obj) =>
        typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(obj)
            : clonar(obj, {});

    return {
        ...limpiar(typeof datosBorrador === 'object' && datosBorrador !== null ? datosBorrador : {}),
        ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ...limpiar(typeof local?.datos === 'object' && local?.datos !== null ? local.datos : {})
    };
}

/**
 * Obtiene los datos de empaque desde la variable global window.empaqueGlobal
 * con respaldo al estado del borrador o datos previos.
 */
function Obtener_Empaque_Local_Para_Costos(empaqueData = null) {
    if (empaqueData && typeof empaqueData === 'object' && Array.isArray(empaqueData.niveles)) {
        return empaqueData;
    }

    if (window.empaqueGlobal && typeof window.empaqueGlobal === 'object' && Array.isArray(window.empaqueGlobal.niveles)) {
        const unidadBase = String(window.empaqueGlobal.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        return {
            unidad_base: unidadBase,
            niveles: window.empaqueGlobal.niveles.map((n, idx) => ({
                nivel: Number(n?.nivel) > 0 ? Number(n.nivel) : idx + 1,
                nombre: String(n?.nombre || '').trim().toUpperCase(),
                cantidad: Number(n?.cantidad) || 0,
                unidad_siguiente: String(n?.unidad_siguiente || unidadBase).trim().toUpperCase(),
                piezas_total: Number(n?.piezas_total) || 0
            })),
            total_piezas_nivel_1: Number(window.empaqueGlobal.total_piezas_nivel_1 ?? window.empaqueGlobal.niveles[0]?.piezas_total ?? 0) || 0
        };
    }

    const combinados = Obtener_Datos_Borrador_Combinados_Costos();
    return combinados.empaque ?? null;
}

/**
 * Obtiene el valor actual de `#select-presentacion-compra` desde `CustomSelect`.
 */
function Obtener_Valor_Presentacion_Compra() {
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        const val = window.CustomSelect.getValue('#select-presentacion-compra');
        if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
        }
    }
    return String($('#select-presentacion-compra').attr('data-value') || $('#select-presentacion-compra').val() || '').trim();
}

/**
 * Establece el valor de `#select-presentacion-compra` usando `CustomSelect.setValue`.
 */
function Establecer_Valor_Presentacion_Compra(valor, triggerChange = false) {
    const valStr = String(valor ?? '').trim();
    if (!valStr) return;

    if (window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
        window.CustomSelect.setValue('#select-presentacion-compra', valStr, triggerChange);
    } else {
        $('#select-presentacion-compra').attr('data-value', valStr).val(valStr);
    }
}

/**
 * Dispara el recálculo en cascada de Costos -> Precios/Ventas sin generar bucles.
 */
function Disparar_Recalculo_Desde_Costos(opts = {}) {
    if (typeof Sincronizar_Cascada_Empaque_Costos_Precios === 'function') {
        return Sincronizar_Cascada_Empaque_Costos_Precios({
            origen: 'costos',
            recalcularCostos: false,
            recalcularPrecios: true,
            ...opts
        });
    }
    if (typeof Calcular_Y_Pintar_Precios === 'function') {
        Calcular_Y_Pintar_Precios();
    }
    return window._estadoBorradorPayload || null;
}

/**
 * Monta o actualiza `#select-presentacion-compra` dentro de `#contenedor-presentacion-compra`
 * con `InsertarCustomSelect`.
 */
function Pintar_Select_Presentacion_Compra(presentaciones = [], valorDeseado = null, forzarReinicio = false) {
    const lista = Array.isArray(presentaciones) ? presentaciones : [];
    if (!lista.length) return;

    const $contenedor = $('#contenedor-presentacion-compra');
    if (!$contenedor.length) return;

    const valorPrevio = valorDeseado || Obtener_Valor_Presentacion_Compra();
    const existePrevio = lista.some((p) => String(p.clave) === String(valorPrevio));
    const seleccionFinal = existePrevio ? String(valorPrevio) : String(lista[0].clave);

    const firmaOpciones = lista.map((p) => `${p.clave}:${p.etiqueta}`).join('|');
    const firmaAnterior = String($contenedor.attr('data-opciones-firma') || '');
    const $selectActual = $('#select-presentacion-compra');
    const tieneCustomSelectMontado =
        $selectActual.length > 0 &&
        ($contenedor.find('.custom-select-trigger').length > 0);

    if (typeof InsertarCustomSelect === 'function') {
        if (forzarReinicio || firmaAnterior !== firmaOpciones || !tieneCustomSelectMontado) {
            if (window.CustomSelect && typeof window.CustomSelect.closeAll === 'function') {
                window.CustomSelect.closeAll();
            }
            $selectActual.remove();
            $contenedor.empty();
            $contenedor.attr('data-opciones-firma', firmaOpciones);

            InsertarCustomSelect({
                contenedor: '#contenedor-presentacion-compra',
                id: 'select-presentacion-compra',
                placeholder: 'Selecciona una presentación',
                opciones: lista.map((p) => ({
                    value: p.clave,
                    text: p.etiqueta,
                    selected: String(p.clave) === seleccionFinal
                })),
                buscador: false,
                onChange: (nuevaClave) => {
                    const claveLimpia = typeof nuevaClave === 'object' && nuevaClave !== null
                        ? String(nuevaClave.value ?? nuevaClave.id ?? '').trim()
                        : String(nuevaClave ?? '').trim();

                    $('#form-producto-costos')
                        .find('.is-invalid, .input-error')
                        .removeClass('is-invalid input-error');
                    $('#form-producto-costos').find('.error-produ-msg').hide().text('');

                    Calcular_Y_Pintar_Costos(Obtener_Empaque_Local_Para_Costos(), {
                        omitirSelect: true,
                        valorPresentacion: claveLimpia,
                        notificarCascada: true
                    });
                }
            });

            Establecer_Valor_Presentacion_Compra(seleccionFinal, false);
        } else {
            Establecer_Valor_Presentacion_Compra(seleccionFinal, false);
        }
    }
}

/**
 * Obtiene la configuración fiscal activa (tasa IVA, IEPS, cuotas y retenciones)
 * a partir del perfil seleccionado o del estado del borrador.
 */
function Obtener_Config_Impuestos_Costos() {
    const combinados = Obtener_Datos_Borrador_Combinados_Costos();
    let idPerfil = combinados.fiscal?.perfil_impuesto ?? '';

    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        const valCustom = window.CustomSelect.getValue('#select-perfil-impuesto');
        if (valCustom !== undefined && valCustom !== null && String(valCustom).trim() !== '') {
            idPerfil = valCustom;
        }
    }
    if (!idPerfil) {
        idPerfil = $('#select-perfil-impuesto').val() ?? '';
    }

    const catalogo = Array.isArray(window.impuestos) ? window.impuestos : [];
    const perfil = catalogo.find((item) => String(item?.id ?? item?.ID ?? '') === String(idPerfil ?? '').trim()) || null;

    const toNum = (v) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
    };

    const toDecimalRate = (v) => {
        const n = toNum(v);
        return n >= 1 ? n / 100 : n;
    };

    const tasaIva = perfil ? toDecimalRate(perfil.tasa_iva) : 0.16;
    const tasaIeps = perfil ? toDecimalRate(perfil.tasa_ieps) : 0;
    const cuotaUnidad = perfil ? toNum(perfil.ieps_cuota_unidad) : 0;
    const cuotaLitro = perfil ? toNum(perfil.ieps_cuota_litro) : 0;
    const retIva = perfil ? toDecimalRate(perfil.retencion_iva) : 0;
    const retIsr = perfil ? toDecimalRate(perfil.retencion_isr) : 0;

    const tasaAdValorem = Math.max(0, tasaIva + tasaIeps - retIva - retIsr);
    const cuotaFija = Math.max(0, cuotaUnidad + cuotaLitro);

    let etiqueta = 'Sin perfil';
    if (perfil?.nombre) {
        etiqueta = String(perfil.nombre);
    } else if (tasaAdValorem > 0) {
        etiqueta = `IVA ${Number((tasaAdValorem * 100).toFixed(2))}%`;
    } else {
        etiqueta = 'Tasa 0%';
    }

    return {
        perfilId: perfil ? (perfil.id ?? perfil.ID) : (idPerfil || null),
        nombrePerfil: etiqueta,
        tasaIva,
        tasaIeps,
        cuotaUnidad,
        cuotaLitro,
        tasaAdValorem,
        cuotaFija
    };
}

/**
 * Construye las presentaciones disponibles (niveles de empaque + unidad base)
 * con su factor de piezas respecto a la unidad base desde window.empaqueGlobal / empaque actual.
 */
function Obtener_Presentaciones_Costos(empaqueData = null) {
    const fuente = Obtener_Empaque_Local_Para_Costos(empaqueData);

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { locale: 'es-MX' };

    const presentaciones = [];

    if (fuente && typeof fuente === 'object') {
        const unidadBase = String(fuente.unidad_base || 'PIEZA').trim().toUpperCase() || 'PIEZA';
        const niveles = Array.isArray(fuente.niveles)
            ? fuente.niveles.slice().sort((a, b) => Number(a?.nivel ?? 0) - Number(b?.nivel ?? 0))
            : [];

        niveles.forEach((niv, idx) => {
            const nombre = String(niv?.nombre || `NIVEL ${idx + 1}`).trim().toUpperCase();
            const clave = `nivel_${idx + 1}_${nombre.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
            const piezas = Math.max(1, Number(niv?.piezas_total) || 1);
            presentaciones.push({
                clave,
                nombre,
                piezas,
                unidadBase,
                etiqueta: `1 ${nombre} (${piezas.toLocaleString(cfgMoneda.locale)} ${unidadBase.toLowerCase()})`
            });
        });

        const claveBase = `base_${unidadBase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        presentaciones.push({
            clave: claveBase,
            nombre: unidadBase,
            piezas: 1,
            unidadBase,
            etiqueta: `1 ${unidadBase} (1 ${unidadBase.toLowerCase()})`
        });

        return presentaciones;
    }

    $('#select-presentacion-compra .custom-option').each(function () {
        const $opt = $(this);
        const clave = String($opt.attr('data-value') || '').trim();
        const texto = String($opt.attr('title') || $opt.text() || '').trim();
        if (!clave) return;
        const matchPiezas = texto.match(/\(([\d,]+)\s*piez/i);
        const piezas = matchPiezas ? Math.max(1, parseFloat(matchPiezas[1].replace(/,/g, '')) || 1) : 1;
        const nombre = texto.replace(/^1\s+/i, '').replace(/\s*\(.*\)$/, '').trim().toUpperCase() || clave.toUpperCase();
        presentaciones.push({
            clave,
            nombre,
            piezas,
            unidadBase: 'PIEZA',
            etiqueta: texto || nombre
        });
    });

    if (!presentaciones.length) {
        presentaciones.push({
            clave: 'base_pieza',
            nombre: 'PIEZA',
            piezas: 1,
            unidadBase: 'PIEZA',
            etiqueta: '1 PIEZA (1 pieza)'
        });
    }

    return presentaciones;
}

/**
 * Calcula subtotal, impuesto y total según tratamiento ("incluye" o "antes"),
 * prorratea todas las presentaciones, renderiza `#detalle-costo-presentaciones`
 * mediante `TableService` marcando la presentación activa y sincroniza la cascada.
 */
function Calcular_Y_Pintar_Costos(empaqueData = null, opciones = {}) {
    const {
        omitirSelect = false,
        forzarReinicioSelect = false,
        valorPresentacion = null,
        notificarCascada = false
    } = opciones;

    const $seccion = $('#form-producto-costos');
    if (!$seccion.length) return null;

    const empaqueEfectivo = Obtener_Empaque_Local_Para_Costos(empaqueData);

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const escapar = (txt) =>
        typeof Escapar_HTML_Fiscal === 'function'
            ? Escapar_HTML_Fiscal(txt)
            : String(txt ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');

    const cfgMoneda = typeof Obtener_Config_Moneda_Y_Redondeo === 'function'
        ? Obtener_Config_Moneda_Y_Redondeo()
        : { codigoIso: 'MXN', simboloMoneda: '$', locale: 'es-MX', redondearPrecios: false };

    const fmtMoney = (n) => {
        if (typeof Formatear_Moneda_Precios === 'function') {
            return Formatear_Moneda_Precios(n, cfgMoneda);
        }
        const num = Number.isFinite(parseFloat(n)) ? parseFloat(n) : 0;
        return `${cfgMoneda.simboloMoneda}${num.toLocaleString(cfgMoneda.locale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;
    };

    const presentaciones = Obtener_Presentaciones_Costos(empaqueEfectivo);

    if (!omitirSelect) {
        Pintar_Select_Presentacion_Compra(presentaciones, valorPresentacion, forzarReinicioSelect);
    }

    const claveSeleccionada =
        valorPresentacion ||
        Obtener_Valor_Presentacion_Compra() ||
        presentaciones[0].clave;

    const presSel = presentaciones.find((p) => String(p.clave) === String(claveSeleccionada)) || presentaciones[0];

    const montoRaw = parseFloat(String($('#input-costo-compra').val() || '').replace(/,/g, ''));
    const montoIngresado = Number.isFinite(montoRaw) && montoRaw >= 0 ? montoRaw : 0;

    const tipoMonto = String(
        $('input[name="tipo_monto_impuestos"]:checked').val() || 'incluye'
    );

    const fiscalCfg = Obtener_Config_Impuestos_Costos();
    const { tasaAdValorem, cuotaFija, nombrePerfil } = fiscalCfg;

    let subtotal = 0;
    let impuesto = 0;
    let total = 0;

    if (tipoMonto === 'antes') {
        subtotal = montoIngresado;
        impuesto = subtotal * tasaAdValorem + cuotaFija;
        total = subtotal + impuesto;
    } else {
        total = montoIngresado;
        const baseSinCuota = Math.max(0, total - cuotaFija);
        subtotal = tasaAdValorem > 0 ? baseSinCuota / (1 + tasaAdValorem) : baseSinCuota;
        impuesto = Math.max(0, total - subtotal);
    }

    $('#titulo-desglose-compra').text(`Desglose por 1 ${presSel.nombre}`);
    $('#badge-tasa-impuesto-costo').text(nombrePerfil);
    $('#costo-compra-subtotal').text(fmtMoney(subtotal));
    $('#costo-compra-impuesto').text(fmtMoney(impuesto));
    $('#costo-compra-total').text(fmtMoney(total));

    const factorPiezasSel = Math.max(1, presSel.piezas || 1);
    const subtotalPorPieza = subtotal / factorPiezasSel;
    const totalPorPieza = total / factorPiezasSel;

    const desglosePresentaciones = presentaciones.map((p) => {
        const subPres = subtotalPorPieza * p.piezas;
        const totPres = totalPorPieza * p.piezas;
        const impPres = Math.max(0, totPres - subPres);
        const esActiva = String(p.clave) === String(presSel.clave);
        return {
            clave: p.clave,
            nombre: p.nombre,
            piezas: p.piezas,
            unidadBase: p.unidadBase || presSel.unidadBase || 'PIEZA',
            esSeleccionada: esActiva,
            active: esActiva,
            subtotal: Number(subPres.toFixed(4)),
            impuesto: Number(impPres.toFixed(4)),
            total: Number(totPres.toFixed(4))
        };
    });

    if (typeof TableService !== 'undefined' && typeof TableService.render === 'function') {
        if (!$('#ts-badge-compra-styles').length) {
            $('head').append(`
                <style id="ts-badge-compra-styles">
                    .ts-badge-compra {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        padding: 3px 10px;
                        margin-left: 10px;
                        border-radius: 9999px;
                        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
                        border: 1px solid #93c5fd;
                        color: #1e40af;
                        font-size: 0.6875rem;
                        font-weight: 700;
                        letter-spacing: 0.05em;
                        text-transform: uppercase;
                        line-height: 1.25;
                        vertical-align: middle;
                        box-shadow: 0 1px 2px rgba(30, 64, 175, 0.08);
                        transition: transform 0.15s ease, box-shadow 0.15s ease;
                    }
                    .ts-badge-compra::before {
                        content: "";
                        width: 6px;
                        height: 6px;
                        border-radius: 9999px;
                        background: #2563eb;
                        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.22);
                    }
                </style>
            `);
        }

        const headers = [
            {
                field: 'nombre',
                label: 'Presentación',
                align: 'left',
                render: (_val, row) => {
                    const badge = row.esSeleccionada
                        ? '<span class="ts-badge-compra">Compra</span>'
                        : '';
                    return `<span class="fw-600 text-dark">1 ${escapar(row.nombre)}</span>${badge}`;
                }
            },
            {
                field: 'piezas',
                label: 'Equivalencia',
                align: 'left',
                render: (val, row) =>
                    `${Number(val || 1).toLocaleString(cfgMoneda.locale)} ${escapar(String(row.unidadBase || 'pieza').toLowerCase())}`
            },
            {
                field: 'subtotal',
                label: 'Sin impuestos',
                align: 'right',
                render: (val) => fmtMoney(val)
            },
            {
                field: 'impuesto',
                label: 'Impuestos',
                align: 'right',
                render: (val) => fmtMoney(val)
            },
            {
                field: 'total',
                label: 'Con impuestos',
                align: 'right',
                render: (val) => `<span class="fw-700 text-dark">${fmtMoney(val)}</span>`
            }
        ];

        TableService.render('detalle-costo-presentaciones', headers, desglosePresentaciones, {
            emptyMessage: 'No hay presentaciones configuradas para calcular costos.',
            idField: 'clave',
            activeId: presSel.clave,
            selectable: true,
            onRowSelect: (row) => {
                if (!row || !row.clave) return;
                if (String(row.clave) === String(presSel.clave)) return;

                Establecer_Valor_Presentacion_Compra(row.clave, false);
                $('#form-producto-costos')
                    .find('.is-invalid, .input-error')
                    .removeClass('is-invalid input-error');
                $('#form-producto-costos').find('.error-produ-msg').hide().text('');

                Calcular_Y_Pintar_Costos(empaqueEfectivo, {
                    omitirSelect: true,
                    valorPresentacion: row.clave,
                    notificarCascada: true
                });
            }
        });
    }

    const estadoCostos = {
        presentacion_compra: presSel.clave,
        presentacion_nombre: presSel.nombre,
        costo_compra: Number(montoIngresado.toFixed(4)),
        tipo_monto_impuestos: tipoMonto,
        moneda_iso: cfgMoneda.codigoIso,
        simbolo_moneda: cfgMoneda.simboloMoneda,
        subtotal: Number(subtotal.toFixed(4)),
        impuesto: Number(impuesto.toFixed(4)),
        total: Number(total.toFixed(4)),
        costo_unitario_base_subtotal: Number(subtotalPorPieza.toFixed(4)),
        costo_unitario_base_total: Number(totalPorPieza.toFixed(4)),
        presentaciones: desglosePresentaciones
    };

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.costos = clonar(estadoCostos, estadoCostos);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.costos = clonar(estadoCostos, estadoCostos);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.costos = clonar(estadoCostos, estadoCostos);
    }

    if (notificarCascada) {
        Disparar_Recalculo_Desde_Costos({ recalcularCostos: false, recalcularPrecios: true });
    }

    return estadoCostos;
}

/**
 * Inicializa los eventos reactivos del Paso 6 (#form-producto-costos).
 */
function Eventos_Pagina_Costos() {
    const $seccion = $('#form-producto-costos');
    if (!$seccion.length) return;

    Calcular_Y_Pintar_Costos(Obtener_Empaque_Local_Para_Costos(), {
        omitirSelect: false,
        forzarReinicioSelect: true
    });

    $seccion
        .off('change.costos input.costos', '#input-costo-compra, .js-tipo-monto-impuesto, input[name="tipo_monto_impuestos"]')
        .on('change.costos input.costos', '#input-costo-compra, .js-tipo-monto-impuesto, input[name="tipo_monto_impuestos"]', function () {
            $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
            $seccion.find('.error-produ-msg').hide().text('');
            Calcular_Y_Pintar_Costos(Obtener_Empaque_Local_Para_Costos(), { omitirSelect: true, notificarCascada: true });
        });

    $(document)
        .off('change.costosPerfil', '#select-perfil-impuesto')
        .on('change.costosPerfil', '#select-perfil-impuesto', function () {
            Calcular_Y_Pintar_Costos(Obtener_Empaque_Local_Para_Costos(), { omitirSelect: true, notificarCascada: true });
        });

    $(document)
        .off('borradorRellenado.costos')
        .on('borradorRellenado.costos', function (_e, borrador) {
            const combinados = Obtener_Datos_Borrador_Combinados_Costos(borrador);
            const empaqueLocal = Obtener_Empaque_Local_Para_Costos(combinados.empaque || null);
            if (combinados.costos) {
                Rellenar_Datos_Costos_Borrador(combinados.costos, empaqueLocal);
            } else {
                Calcular_Y_Pintar_Costos(empaqueLocal, {
                    omitirSelect: false,
                    forzarReinicioSelect: true,
                    notificarCascada: true
                });
            }
        });

    $(document)
        .off('click.costosSeccion', '[data-seccion="form-producto-costos"], [data-target="#form-producto-costos"], [href="#form-producto-costos"]')
        .on('click.costosSeccion', '[data-seccion="form-producto-costos"], [data-target="#form-producto-costos"], [href="#form-producto-costos"]', function () {
            setTimeout(() => {
                Calcular_Y_Pintar_Costos(Obtener_Empaque_Local_Para_Costos(), {
                    omitirSelect: false,
                    forzarReinicioSelect: true
                });
            }, 0);
        });
}
