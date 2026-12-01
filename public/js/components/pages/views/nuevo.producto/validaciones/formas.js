function Validacion_Precios(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 7,
        siguienteSeccionTimeline = 'form-producto-atributos'
    } = opciones || {};

    const $seccion = $('#form-producto-precios');
    const $contenedor = $('#contenedor-precios-presentaciones');

    const mostrarErrorPrecio = (mensaje, $campo = null, $tarjeta = null) => {
        if ($seccion.length) {
            $seccion.find('.error-produ-msg').hide().text('');
        }
        if ($tarjeta && $tarjeta.length) {
            const $msgTarjeta = $tarjeta.find('.error-produ-msg').first();
            if ($msgTarjeta.length) {
                $msgTarjeta.text(mensaje).show();
            }
        }
        if ($campo && $campo.length) {
            $campo.addClass('is-invalid input-error');
            const el = $campo.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campo.trigger('focus');
        }
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 250, false);
        } else {
            console.warn(mensaje);
        }
    };

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg').hide().text('');
    }

    const $tarjetas = $contenedor.find('.js-precio-presentacion');
    if (!$tarjetas.length) {
        mostrarErrorPrecio('No hay presentaciones configuradas para asignar precios.');
        return false;
    }

    let alMenosUnaHabilitada = false;
    let errorDetectado = false;

    const parseNum = (val, def = NaN) => {
        if (typeof Parsear_Numero_Precios === 'function') {
            return Parsear_Numero_Precios(val, def);
        }
        const limp = String(val ?? '').replace(/[^0-9.-]/g, '').trim();
        if (!limp) return def;
        const n = parseFloat(limp);
        return Number.isFinite(n) ? n : def;
    };

    $tarjetas.each(function () {
        if (errorDetectado) return;

        const $card = $(this);
        const $chkHabilitado = $card.find('.js-precio-habilitado');
        const habilitado = $chkHabilitado.length ? $chkHabilitado.is(':checked') : true;
        const nombrePres = String($card.find('strong').first().text() || $card.attr('data-presentacion') || 'presentación').trim();

        const $inpVenta = $card.find('.js-precio-venta');
        const $inpMargen = $card.find('.js-precio-margen');
        const $inpCodigo = $card.find('.js-precio-codigo');

        const precioVenta = parseNum($inpVenta.val(), NaN);
        const margenPct = parseNum($inpMargen.val(), NaN);
        const codigoVal = String($inpCodigo.val() || '').trim();

        if (!habilitado) {
            if ($inpVenta.val() !== '' && (!Number.isFinite(precioVenta) || precioVenta < 0)) {
                mostrarErrorPrecio(`El precio de venta de "${nombrePres}" no es válido.`, $inpVenta, $card);
                errorDetectado = true;
            }
            return;
        }

        alMenosUnaHabilitada = true;

        if (!Number.isFinite(precioVenta) || precioVenta <= 0) {
            mostrarErrorPrecio(`Ingresa un precio de venta mayor a 0 para "${nombrePres}".`, $inpVenta, $card);
            errorDetectado = true;
            return;
        }

        if (!Number.isFinite(margenPct) || margenPct < 0 || margenPct >= 100) {
            mostrarErrorPrecio(`El margen de "${nombrePres}" debe estar entre 0% y menos de 100%.`, $inpMargen, $card);
            errorDetectado = true;
            return;
        }

        const codigoEfectivo = typeof Resolver_Codigo_Presentacion === 'function'
            ? Resolver_Codigo_Presentacion(codigoVal)
            : codigoVal;

        if (!codigoEfectivo) {
            mostrarErrorPrecio(`Ingresa un código para "${nombrePres}" o define el código general del producto.`, $inpCodigo, $card);
            errorDetectado = true;
            return;
        }
    });

    if (errorDetectado) {
        return false;
    }

    if (!alMenosUnaHabilitada) {
        mostrarErrorPrecio('Habilita al menos una presentación para la venta.', $tarjetas.find('.js-precio-habilitado').first());
        return false;
    }

    const estadoPrecios = typeof Sincronizar_Estado_Precios === 'function'
        ? Sincronizar_Estado_Precios()
        : null;

    if (!estadoPrecios || typeof estadoPrecios !== 'object') {
        mostrarErrorPrecio('No se pudo sincronizar la información de precios.');
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const preciosData = clonar(estadoPrecios, estadoPrecios);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.precios = clonar(preciosData, preciosData);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.precios = clonar(preciosData, preciosData);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.precios = clonar(preciosData, preciosData);
    }

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 7));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'precios',
            valorSeccion: preciosData,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de precios con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de precios:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, precios: preciosData },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Emitir_Estado_Actualizado === 'function') {
        Emitir_Estado_Actualizado('precios');
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}
