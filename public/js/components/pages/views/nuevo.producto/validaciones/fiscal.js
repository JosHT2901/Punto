function Validacion_Fiscal(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 5,
        siguienteSeccionTimeline = 'form-producto-costos'
    } = opciones;

    const $seccion = $('#form-producto-fiscal');
    const $inputSat = $('#input-clave-sat');

    const notificarError = (mensaje, $campo = null) => {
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
    }

    const estadoFiscal = typeof Sincronizar_Estado_Fiscal === 'function'
        ? Sincronizar_Estado_Fiscal()
        : null;

    const claveSat = String(estadoFiscal?.clave_sat ?? '').trim();
    const textoSat = String(estadoFiscal?.clave_sat_texto ?? $inputSat.val() ?? '').trim();
    const perfilImpuesto = String(estadoFiscal?.perfil_impuesto ?? '').trim();
    const objetoImpuesto = String(estadoFiscal?.objeto_impuesto ?? '').trim();
    const unidadesSat = (estadoFiscal?.unidades_sat && typeof estadoFiscal.unidades_sat === 'object')
        ? estadoFiscal.unidades_sat
        : {};

    if (!claveSat && !textoSat) {
        notificarError('Ingresa o selecciona la clave SAT del producto.', $inputSat);
        return false;
    }

    if (!perfilImpuesto) {
        notificarError('Selecciona un perfil de impuesto.', $('#select-perfil-impuesto .custom-select-trigger').first());
        return false;
    }

    if (!objetoImpuesto) {
        notificarError('Selecciona un objeto de impuesto.', $('#select-objeto-impuesto .custom-select-trigger').first());
        return false;
    }

    let faltaUnidad = false;
    $('#contenedor-unidades-sat .js-unidad-sat-row').each(function () {
        if (faltaUnidad) return;
        const $fila = $(this);
        const $inputUnidad = $fila.find('.js-unidad-sat-input');
        const presentacion = String($fila.attr('data-presentacion') || '').trim();
        const nombrePresentacion = String($fila.find('.js-unidad-sat-nombre').text() || presentacion || 'presentación').trim();
        const valorUnidad = String($inputUnidad.val() || '').trim();
        const unidadInfo = presentacion ? unidadesSat[presentacion] : null;
        const claveUnidad = String(unidadInfo?.clave_sat || valorUnidad || '').trim();

        if (!claveUnidad) {
            notificarError(`Ingresa la clave SAT para ${nombrePresentacion}.`, $inputUnidad);
            faltaUnidad = true;
        }
    });

    if (faltaUnidad) {
        return false;
    }

    const fiscalData = {
        clave_sat: claveSat || textoSat,
        clave_sat_texto: textoSat || claveSat,
        perfil_impuesto: perfilImpuesto,
        objeto_impuesto: objetoImpuesto,
        unidades_sat: unidadesSat
    };

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.fiscal = clonar(fiscalData, fiscalData);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.fiscal = clonar(fiscalData, fiscalData);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.fiscal = clonar(fiscalData, fiscalData);
    }

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 5));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'fiscal',
            valorSeccion: fiscalData,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador fiscal con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador fiscal:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, fiscal: fiscalData },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}

function Validacion_Informacion_Fiscal(opciones = {}) {
    return Validacion_Fiscal(opciones);
}