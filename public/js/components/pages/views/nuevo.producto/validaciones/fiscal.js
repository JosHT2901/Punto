function Validacion_Fiscal(opciones = {}) {
    const {
        pasoDestino = 6,
        siguienteSeccionTimeline = 'form-producto-resumen'
    } = opciones;

    const $claveSat = $('#input-clave-sat');
    const $filasUnidades = $('#contenedor-unidades-sat .js-unidad-sat-row');

    $('.js-unidad-sat-input, #input-clave-sat').removeClass('is-invalid input-error');

    const textoClaveSat = String($claveSat.val() || '').trim();
    const dataIdClaveSat = String($claveSat.attr('data-id') ?? $claveSat.data('id') ?? '').trim();

    if (!dataIdClaveSat) {
        const mensajeSat = textoClaveSat
            ? 'Selecciona una clave SAT válida de la lista o usa la clave genérica'
            : 'Ingresa o selecciona la clave de producto SAT';

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensajeSat, 250, false);
        }
        $claveSat.addClass('is-invalid input-error').focus();
        return false; // Detiene el avance del acordeón
    }

    const estadoFiscal = typeof Sincronizar_Estado_Fiscal === 'function'
        ? Sincronizar_Estado_Fiscal()
        : null;

    const claveSat = String(estadoFiscal?.clave_sat || dataIdClaveSat).trim();
    const perfilImpuesto = String(estadoFiscal?.perfil_impuesto ?? '').trim();
    const objetoImpuesto = String(estadoFiscal?.objeto_impuesto ?? '').trim();

    if (!claveSat) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta('Selecciona una clave SAT válida de la lista o usa la clave genérica', 250, false);
        }
        $claveSat.addClass('is-invalid input-error').focus();
        return false; // Detiene el avance del acordeón
    }

    if (!perfilImpuesto) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta('Selecciona un perfil de impuesto', 250, false);
        }
        return false; // Detiene el avance del acordeón
    }

    if (!objetoImpuesto) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta('Selecciona un objeto de impuesto', 250, false);
        }
        return false; // Detiene el avance del acordeón
    }

    let unidadInvalida = null;
    $filasUnidades.each(function () {
        const $fila = $(this);
        const $inputUnidad = $fila.find('.js-unidad-sat-input');
        const nombrePresentacion = String($fila.find('.js-unidad-sat-nombre').text() || 'unidad').trim();
        const valorUnidad = String($inputUnidad.attr('data-unidad-sat-id') ?? $inputUnidad.attr('data-id') ?? $inputUnidad.data('id') ?? '').trim();

        if (!valorUnidad) {
            unidadInvalida = { $inputUnidad, nombrePresentacion };
            return false;
        }
    });

    if (unidadInvalida) {
        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(`Selecciona la clave SAT para ${unidadInvalida.nombrePresentacion}`, 250, false);
        }
        unidadInvalida.$inputUnidad.addClass('is-invalid input-error').focus();
        return false; // Detiene el avance del acordeón
    }

    const unidadesSatLimpias = estadoFiscal?.unidades_sat && typeof estadoFiscal.unidades_sat === 'object'
        ? { ...estadoFiscal.unidades_sat }
        : {};

    const payloadFiscal = {
        clave_sat: claveSat,
        clave_sat_texto: textoClaveSat,
        perfil_impuesto: perfilImpuesto,
        objeto_impuesto: objetoImpuesto,
        unidades_sat: unidadesSatLimpias
    };

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.fiscal = {
        ...payloadFiscal,
        unidades_sat: { ...unidadesSatLimpias }
    };

    if (window.empaqueGlobal && typeof window.empaqueGlobal === 'object') {
        window._estadoBorradorPayload.empaque = {
            unidad_base: window.empaqueGlobal.unidad_base || 'PIEZA',
            niveles: Array.isArray(window.empaqueGlobal.niveles)
                ? window.empaqueGlobal.niveles.map((n, idx) => ({ ...n, nivel: idx + 1 }))
                : [],
            total_piezas_nivel_1: window.empaqueGlobal.total_piezas_nivel_1 ?? 0
        };
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.fiscal = {
            ...payloadFiscal,
            unidades_sat: { ...unidadesSatLimpias }
        };
    }

    if (typeof Guardar_Seccion_Borrador === 'function') {
        const datosAEnviar = {
            fiscal: {
                ...payloadFiscal,
                unidades_sat: { ...unidadesSatLimpias }
            }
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
                pasoActual: pasoDestino,
                reemplazarEmpaque: true,
                reemplazarNiveles: true
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de información fiscal.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de información fiscal:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}