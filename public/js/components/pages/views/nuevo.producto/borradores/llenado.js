function Iniciar_llenado()
{
    window.datos=window.borradorProducto.datos
    Llenar_Datos_Identificacion()
    Llenar_Datos_Informacion_Basica()
    Llenar_Imagenes_Desde_Borrador()
    Cargar_Empaque_Desde_Borrador()
    Llenar_Datos_Informacion_Fiscal()
    Llenar_Datos_Costos()
    Llenar_Atributos()
    Llenar_Ubicacion_Sucursales()
}
/**
 * Navega al paso indicado del wizard usando `listaDePasosWizard`,
 * agrega `d-none` a las demás tarjetas, quita `d-none` de la del paso actual
 * y recorre el scroll hasta ella.
 *
 * @param {number|string} pasoActual - Número de paso (1..10).
 * @param {Object} [opciones]
 * @returns {boolean}
 */
function Ir_A_Paso_Borrador(pasoActual = 1, opciones = {}) {
    const pasos = Array.isArray(window.listaDePasosWizard)
        ? window.listaDePasosWizard
        : (typeof listaDePasosWizard !== 'undefined' ? listaDePasosWizard : []);

    if (!Array.isArray(pasos) || pasos.length === 0) {
        return false;
    }

    const numeroPaso = Math.max(1, Math.min(pasos.length, Number(pasoActual) || 1));
    const pasoConfig = pasos.find((item) => Number(item.paso) === numeroPaso) || pasos[0];
    if (!pasoConfig || !pasoConfig.id) {
        return false;
    }

    const $seccionActiva = $('#' + pasoConfig.id);
    if (!$seccionActiva.length) {
        return false;
    }

    const selectorTarjeta = '.flex-1.min-h-0.my-3.flex.flex-column.row-gap-1.card-body.js-panel-toggle';

    // 1. Ocultar con `d-none` las tarjetas de los demás pasos
    pasos.forEach((item) => {
        if (!item?.id || item.id === pasoConfig.id) return;

        const $otraSeccion = $('#' + item.id);
        if (!$otraSeccion.length) return;

        $otraSeccion.find(selectorTarjeta).each(function () {
            $(this).addClass('d-none');
        });
    });

    // 2. Mostrar quitando `d-none` en la tarjeta del paso actual
    let $tarjeta = $seccionActiva.find(selectorTarjeta).first();
    if (!$tarjeta.length && $seccionActiva.is(selectorTarjeta)) {
        $tarjeta = $seccionActiva;
    }
    if (!$tarjeta.length) {
        $tarjeta = $seccionActiva.find('.js-panel-toggle').first();
    }

    if ($tarjeta.length) {
        $tarjeta.removeClass('d-none');
    }

    if (typeof ActualizarTimelineActivo === 'function') {
        ActualizarTimelineActivo(pasoConfig.id);
    }

    // 3. Desplazar el scroll hasta la tarjeta activa
    const $objetivoScroll = ($tarjeta.length && !$tarjeta.hasClass('d-none')) ? $tarjeta : $seccionActiva;
    const elementoDom = $objetivoScroll.get(0);

    if (elementoDom) {
        const offsetExtra = Number(opciones.offset ?? 24) || 0;
        const $contenedorScroll = $objetivoScroll.parents().filter(function () {
            const estilo = window.getComputedStyle(this);
            const overflowY = estilo.overflowY;
            return (overflowY === 'auto' || overflowY === 'scroll') && this.scrollHeight > this.clientHeight;
        }).first();

        if ($contenedorScroll.length) {
            const topContenedor = $contenedorScroll.get(0).getBoundingClientRect().top;
            const topElemento = elementoDom.getBoundingClientRect().top;
            const destinoTop = $contenedorScroll.scrollTop() + (topElemento - topContenedor) - offsetExtra;

            $contenedorScroll.stop(true).animate(
                { scrollTop: Math.max(0, destinoTop) },
                opciones.duracion ?? 300
            );
        } else if (typeof elementoDom.scrollIntoView === 'function') {
            elementoDom.scrollIntoView({
                behavior: opciones.comportamiento || 'smooth',
                block: opciones.block || 'start'
            });
        }
    }

    return true;
}
