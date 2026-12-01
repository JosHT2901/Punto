function Validacion_Costos(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 6,
        siguienteSeccionTimeline = 'form-producto-precios'
    } = opciones;

    const $seccion = $('#form-producto-costos');
    const $inputCosto = $('#input-costo-compra');

    const mostrarErrorCosto = (mensaje, $campo = null) => {
        if ($seccion.length) {
            $seccion.find('.error-produ-msg').text(mensaje).show();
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

    const empaqueEfectivo = typeof Obtener_Empaque_Local_Para_Costos === 'function'
        ? Obtener_Empaque_Local_Para_Costos()
        : null;

    const presentaciones = typeof Obtener_Presentaciones_Costos === 'function'
        ? Obtener_Presentaciones_Costos(empaqueEfectivo)
        : [];

    const claveSeleccionada = typeof Obtener_Valor_Presentacion_Compra === 'function'
        ? Obtener_Valor_Presentacion_Compra()
        : String($('#select-presentacion-compra').attr('data-value') || $('#select-presentacion-compra').val() || '').trim();

    if (!claveSeleccionada) {
        mostrarErrorCosto(
            'Selecciona la presentación de compra.',
            $('#contenedor-presentacion-compra .custom-select-trigger').first()
        );
        return false;
    }

    const presValida = presentaciones.some((p) => String(p.clave) === String(claveSeleccionada));
    if (!presValida && presentaciones.length > 0) {
        mostrarErrorCosto(
            'La presentación de compra seleccionada no corresponde con la estructura de empaque.',
            $('#contenedor-presentacion-compra .custom-select-trigger').first()
        );
        return false;
    }

    const textoCosto = String($inputCosto.val() || '').replace(/,/g, '').trim();
    const montoCosto = parseFloat(textoCosto);

    if (!textoCosto || !Number.isFinite(montoCosto) || montoCosto <= 0) {
        mostrarErrorCosto('Ingresa un costo de compra mayor a 0.', $inputCosto);
        return false;
    }

    const tipoMonto = String(
        $('input[name="tipo_monto_impuestos"]:checked').val() || 'incluye'
    ).trim();

    if (tipoMonto !== 'incluye' && tipoMonto !== 'antes') {
        mostrarErrorCosto(
            'Selecciona si el monto ingresado incluye impuestos o es antes de impuestos.',
            $('input[name="tipo_monto_impuestos"]').first()
        );
        return false;
    }

    // Recalcula y obtiene el objeto de costos normalizado
    const estadoCostos = typeof Calcular_Y_Pintar_Costos === 'function'
        ? Calcular_Y_Pintar_Costos(empaqueEfectivo, {
            omitirSelect: false,
            valorPresentacion: claveSeleccionada,
            notificarCascada: true
        })
        : null;

    if (!estadoCostos || typeof estadoCostos !== 'object') {
        mostrarErrorCosto('No se pudo calcular el desglose de costos.', $inputCosto);
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const costosData = clonar(estadoCostos, estadoCostos);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.costos = clonar(costosData, costosData);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.costos = clonar(costosData, costosData);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.costos = clonar(costosData, costosData);
    }

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 6));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'costos',
            valorSeccion: costosData,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de costos con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de costos:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, costos: costosData },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Disparar_Recalculo_Desde_Costos === 'function') {
        Disparar_Recalculo_Desde_Costos({ recalcularCostos: false, recalcularPrecios: true });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}

function Validacion_Informacion_Costos(opciones = {}) {
    return Validacion_Costos(opciones);
}