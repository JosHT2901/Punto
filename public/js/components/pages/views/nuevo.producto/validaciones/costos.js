function Validacion_Costos(opciones = {}) {
    const {
        pasoActual = 7,
        siguienteSeccionTimeline = 'form-producto-precios'
    } = opciones;

    const $seccion = $('#form-producto-costos');
    if (!$seccion.length) return false;

    $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
    $seccion.find('.error-produ-msg').hide().text('');

    const marcarError = (mensaje, $campo = null) => {
        if ($campo && $campo.length) {
            $campo.addClass('is-invalid input-error');
            const $msg = $campo.closest('.row-gap-0, .flex-1').find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
            const el = $campo.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campo.trigger('focus');
        }

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 230, false);
        } else {
            console.warn(mensaje);
        }
    };

    const presVal = typeof Obtener_Valor_Presentacion_Compra === 'function'
        ? Obtener_Valor_Presentacion_Compra()
        : '';

    if (!presVal) {
        const $triggerPres = $('#select-presentacion-compra .custom-select-trigger').first();
        marcarError(
            'Selecciona una presentación de compra',
            $triggerPres.length ? $triggerPres : $('#select-presentacion-compra')
        );
        return false; // Detiene el avance del acordeón
    }

    const $inputCosto = $('#input-costo-compra');
    const rawCosto = String($inputCosto.val() ?? '').trim();
    const numCosto = parseFloat(rawCosto);

    if (rawCosto === '' || !Number.isFinite(numCosto) || numCosto <= 0) {
        marcarError('Ingresa un costo de compra mayor a 0', $inputCosto);
        return false; // Detiene el avance del acordeón
    }

    const tipoMonto = String($('input[name="tipo_monto_impuestos"]:checked').val() || '').trim();
    if (tipoMonto !== 'incluye' && tipoMonto !== 'antes') {
        marcarError(
            'Indica si el monto incluye o es antes de impuestos',
            $('#producto-monto-incluye-impuestos')
        );
        return false; // Detiene el avance del acordeón
    }

    const empaqueActual = typeof Obtener_Empaque_Local_Para_Costos === 'function'
        ? Obtener_Empaque_Local_Para_Costos()
        : (window.empaqueGlobal || null);

    const estadoCostos = typeof Calcular_Y_Pintar_Costos === 'function'
        ? Calcular_Y_Pintar_Costos(empaqueActual, {
            omitirSelect: true,
            valorPresentacion: presVal,
            notificarCascada: true
        })
        : null;

    if (!estadoCostos) {
        return false; // Detiene el avance del acordeón
    }

    const costosLimpios = {
        ...estadoCostos,
        presentaciones: Array.isArray(estadoCostos.presentaciones)
            ? estadoCostos.presentaciones.map((p) => ({ ...p }))
            : []
    };

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.costos = costosLimpios;

    if (window.datos && typeof window.datos === 'object') {
        window.datos.costos = costosLimpios;
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        const datosAEnviar = {
            costos: costosLimpios
        };

        if (window.empaqueGlobal && Array.isArray(window.empaqueGlobal.niveles)) {
            datosAEnviar.empaque = {
                unidad_base: window.empaqueGlobal.unidad_base || 'PIEZA',
                niveles: window.empaqueGlobal.niveles.map((n, idx) => ({ ...n, nivel: idx + 1 })),
                total_piezas_nivel_1: window.empaqueGlobal.total_piezas_nivel_1 ?? 0
            };
        }

        Guardar_Seccion_Borrador(
            jQuery,
            datosAEnviar,
            {
                pasoActual,
                reemplazarEmpaque: true,
                reemplazarNiveles: true
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de costos.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de costos:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}