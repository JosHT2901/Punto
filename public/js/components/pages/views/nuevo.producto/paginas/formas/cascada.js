/* ==========================================================================
 * Paso 7 · Precios por presentación
 * Archivo 7/7 · Cascada Empaque -> Costos -> Precios e inicialización
 * Requiere: 01 a 06 (este debe cargarse al final)
 * ========================================================================== */

/** Bandera anti-recursión para evitar bucles al pintar secciones que disparan eventos. */
let _sincronizandoCascadaPrecios = false;
window._sincronizandoCascadaPrecios = false;

function _Sync_Estado_Precios_Global() {
    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const payloadPrecios = window._estadoBorradorPayload?.precios;
    if (payloadPrecios && typeof payloadPrecios === 'object') {
        const copia = clonar(payloadPrecios, payloadPrecios);
        if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
            window._estadoBorradorJSON.precios = clonar(copia, copia);
        }
        if (window.datos && typeof window.datos === 'object') {
            window.datos.precios = clonar(copia, copia);
        }
    }
}

/**
 * Reconstruye y sincroniza en cascada:
 *   1) Formas de empaque -> Costos (`Calcular_Y_Pintar_Costos`)
 *   2) Costos / Ajustes -> Formas de venta y precios (`Calcular_Y_Pintar_Precios`)
 *   3) Estado global del borrador (`window._estadoBorradorPayload`, `window._estadoBorradorJSON`, `window.datos`)
 */
function Sincronizar_Cascada_Empaque_Costos_Precios(opciones = {}) {
    if (_sincronizandoCascadaPrecios || window._sincronizandoCascadaPrecios) {
        return window._estadoBorradorPayload || null;
    }

    const {
        origen = 'todo',
        recalcularCostos = origen === 'empaque' || origen === 'todo',
        recalcularPrecios = true,
        reemplazarAjustesPrecios = false,
        margenGeneralForzado = null
    } = opciones || {};

    _sincronizandoCascadaPrecios = true;
    window._sincronizandoCascadaPrecios = true;

    try {
        const empaqueActual = typeof Obtener_Empaque_Local_Para_Costos === 'function'
            ? Obtener_Empaque_Local_Para_Costos()
            : (window.empaqueGlobal || null);

        if (recalcularCostos && typeof Calcular_Y_Pintar_Costos === 'function') {
            Calcular_Y_Pintar_Costos(empaqueActual, {
                omitirSelect: true,
                notificarCascada: false
            });
        }

        if (recalcularPrecios) {
            if (typeof Calcular_Y_Pintar_Precios === 'function') {
                Calcular_Y_Pintar_Precios({
                    margenGeneralForzado,
                    reemplazarAjustes: reemplazarAjustesPrecios
                });
            } else if (typeof Sincronizar_Estado_Precios === 'function') {
                Sincronizar_Estado_Precios();
            }
        } else if (typeof Sincronizar_Estado_Precios === 'function') {
            Sincronizar_Estado_Precios();
        }

        _Sync_Estado_Precios_Global();

        if (typeof Emitir_Estado_Actualizado === 'function') {
            Emitir_Estado_Actualizado(origen);
        }

        return window._estadoBorradorPayload || null;
    } finally {
        _sincronizandoCascadaPrecios = false;
        window._sincronizandoCascadaPrecios = false;
    }
}

/**
 * Conecta los eventos de Formas de empaque, Costos, Código general y Ajustes.
 * (Los eventos de las propias tarjetas de precios viven en `Eventos_Pagina_Precios`.)
 */
function Inicializar_Reactividad_Empaque_Costos_Precios() {
    let timerDebounce = null;

    const dispararCascada = (opts, delay = 40) => {
        if (_sincronizandoCascadaPrecios || window._sincronizandoCascadaPrecios) return;
        clearTimeout(timerDebounce);
        timerDebounce = setTimeout(() => {
            Sincronizar_Cascada_Empaque_Costos_Precios(opts);
        }, delay);
    };

    const enlazar = (espacio, eventos, selectores, handler) => {
        const lista = eventos.map((ev) => `${ev}.${espacio}`).join(' ');
        $(document).off(lista).on(lista, selectores.join(', '), handler);
    };

    enlazar('cascadaEmpaque', ['input', 'change', 'click'], [
        '[data-step-id="empaque"] input',
        '[data-step-id="empaque"] select',
        '[data-step-id="empaque"] button',
        '#form-producto-empaque input',
        '#form-producto-empaque select',
        '#form-producto-empaque button',
        '.js-presentacion-item input',
        '.js-presentacion-item select'
    ], function (e) {
        if ($(this).is('button') && $(this).attr('type') === 'submit') return;
        if (e.type === 'click' && !$(this).is('button')) return;
        dispararCascada({ origen: 'empaque', recalcularCostos: true, recalcularPrecios: true });
    });

    enlazar('cascadaCostos', ['input', 'change'], [
        '[data-step-id="costos"] input',
        '[data-step-id="costos"] select',
        '#form-producto-costos input',
        '#form-producto-costos select',
        '.js-costo-input',
        '.js-impuesto-costo'
    ], function () {
        dispararCascada({ origen: 'costos', recalcularCostos: true, recalcularPrecios: true });
    });

    enlazar('cascadaCodigo', ['input', 'change'], ['#input-codigo', '#codigo-producto'], function () {
        dispararCascada({ origen: 'venta', recalcularCostos: false, recalcularPrecios: true });
    });

    $(document)
        .off('ajustesActualizados.cascada borradorRellenado.cascada')
        .on('ajustesActualizados.cascada borradorRellenado.cascada', function () {
            dispararCascada({ origen: 'ajustes', recalcularCostos: true, recalcularPrecios: true }, 10);
        });
}

/* -------------------------------------------------------------------------
 * Arranque
 * ----------------------------------------------------------------------- */

$(function () {
    if (typeof Eventos_Pagina_Precios === 'function') {
        Eventos_Pagina_Precios();
    }
    Inicializar_Reactividad_Empaque_Costos_Precios();
});