function Validacion_Empaque(opciones = {}) {
    const {
        pasoDestino = 5,
        siguienteSeccionTimeline = 'form-producto-costos-precios'
    } = opciones;

    const $seccion = $('#form-producto-empaque');
    const $contenedor = $('#contenedor-niveles-empaque');
    const $unidadBase = $('#empaque-unidad-base');

    if (!$seccion.length) {
        return true;
    }

    $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
    $('#empaque-pendientes').empty().hide();

    if (typeof Eventos_Pagina_Empaque === 'function') {
        Eventos_Pagina_Empaque();
    }

    const alertarYMarcar = (mensaje, $campoError = null) => {
        if ($campoError && $campoError.length) {
            $campoError.addClass('is-invalid input-error');
            const el = $campoError.get(0);
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            $campoError.trigger('focus');
        }

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 230, false);
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje(mensaje, false, false, false);
        } else {
            console.warn(mensaje);
        }
    };

    const unidadBase = String($unidadBase.val() || '').trim().toUpperCase();
    if (!unidadBase) {
        alertarYMarcar('Debes indicar la unidad base (ej. PIEZA, KILO, LITRO)', $unidadBase);
        return false; // Detiene el avance del acordeón
    }

    const $filas = $contenedor.find('.js-nivel-empaque');
    if (!$filas.length) {
        alertarYMarcar('Debes configurar al menos un nivel de empaque');
        return false; // Detiene el avance del acordeón
    }

    const nombresVistos = new Set();
    let esValido = true;

    $filas.each(function (idx) {
        const $fila = $(this);
        const numeroNivel = idx + 1;
        const $inputNombre = $fila.find('.js-emp-nombre');
        const $inputCantidad = $fila.find('.js-emp-qty');

        const nombre = String($inputNombre.val() || '').trim().toUpperCase();
        const cantidad = Number($inputCantidad.val());

        if (!nombre) {
            alertarYMarcar(`Falta el nombre del nivel de empaque ${numeroNivel}`, $inputNombre);
            esValido = false;
            return false;
        }

        if (nombre === unidadBase) {
            alertarYMarcar(
                `El nombre del nivel ${numeroNivel} (${nombre}) no puede ser igual a la unidad base`,
                $inputNombre
            );
            esValido = false;
            return false;
        }

        if (nombresVistos.has(nombre)) {
            alertarYMarcar(
                `El nombre de empaque ${nombre} ya está usado en otro nivel`,
                $inputNombre
            );
            esValido = false;
            return false;
        }

        nombresVistos.add(nombre);

        if (!Number.isFinite(cantidad) || cantidad < 2) {
            alertarYMarcar(
                `La cantidad de ${nombre} (nivel ${numeroNivel}) debe ser al menos 2`,
                $inputCantidad
            );
            esValido = false;
            return false;
        }
    });

    if (!esValido) {
        return false; // Detiene el avance del acordeón
    }

    const fuenteEmpaque = window.empaqueGlobal || window._estadoBorradorPayload?.empaque || {
        unidad_base: unidadBase,
        niveles: [],
        total_piezas_nivel_1: 0
    };

    const nivelesLimpios = (Array.isArray(fuenteEmpaque.niveles) ? fuenteEmpaque.niveles : []).map((niv, idx) => ({
        nivel: idx + 1,
        nombre: String(niv?.nombre || '').trim().toUpperCase(),
        cantidad: Number(niv?.cantidad) || 0,
        unidad_siguiente: String(niv?.unidad_siguiente || unidadBase).trim().toUpperCase(),
        piezas_total: Number(niv?.piezas_total) || 0
    }));

    const estadoEmpaque = {
        unidad_base: String(fuenteEmpaque.unidad_base || unidadBase).trim().toUpperCase() || unidadBase,
        niveles: nivelesLimpios.map((n) => ({ ...n })),
        total_piezas_nivel_1: nivelesLimpios[0]?.piezas_total ?? 0
    };

    window.empaqueGlobal = {
        unidad_base: estadoEmpaque.unidad_base,
        niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
        total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
    };

    if (window.datos && typeof window.datos === 'object') {
        window.datos.empaque = {
            unidad_base: estadoEmpaque.unidad_base,
            niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
            total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
        };
    }

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.empaque = {
        unidad_base: estadoEmpaque.unidad_base,
        niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
        total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
    };

    console.log(estadoEmpaque)
    if (typeof Guardar_Seccion_Borrador === 'function') {
        Guardar_Seccion_Borrador(
            jQuery,
            {
                empaque: {
                    unidad_base: estadoEmpaque.unidad_base,
                    niveles: estadoEmpaque.niveles.map((n) => ({ ...n })),
                    total_piezas_nivel_1: estadoEmpaque.total_piezas_nivel_1
                }
            },
            {
                pasoActual: pasoDestino,
                reemplazarEmpaque: true,
                reemplazarNiveles: true
            }
        ).then((resp) => {
            if (!resp) {
                console.warn('No se pudo guardar el borrador de empaque.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de empaque:', err);
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}