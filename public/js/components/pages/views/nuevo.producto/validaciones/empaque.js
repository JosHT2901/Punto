function Validacion_Empaque(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual =4,
        siguienteSeccionTimeline = 'form-producto-fiscal'
    } = opciones;

    const $seccion = $('#form-producto-empaque');
    const $contenedor = $('#contenedor-niveles-empaque');
    const $unidadBaseInput = $('#empaque-unidad-base');
    const $pendientes = $('#empaque-pendientes');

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

    const unidadBase = String($unidadBaseInput.val() || window.empaqueGlobal?.unidad_base || 'PIEZA')
        .trim()
        .toUpperCase();

    if ($unidadBaseInput.length && $unidadBaseInput.val() !== unidadBase) {
        $unidadBaseInput.val(unidadBase);
    }

    if (!unidadBase) {
        notificarError('Ingresa la unidad base del empaque (por ejemplo, PIEZA).', $unidadBaseInput);
        return false;
    }

    const $filas = $contenedor.find('.js-nivel-empaque');
    if (!$filas.length) {
        notificarError('Agrega al menos un nivel de empaque.', $('#btn-agregar-nivel-empaque'));
        return false;
    }

    // 1. Leer filas y validar nombre y cantidad (>= 2)
    const filas = [];
    let hayError = false;

    $filas.each(function (idx) {
        if (hayError) return;
        const numeroNivel = idx + 1;
        const $fila = $(this);
        const $inputNombre = $fila.find('.js-emp-nombre');
        const $inputQty = $fila.find('.js-emp-qty');

        const nombre = String($inputNombre.val() || '').trim().toUpperCase();
        if ($inputNombre.length && $inputNombre.val() !== nombre) {
            $inputNombre.val(nombre);
        }

        const qtyLimpia = String($inputQty.val() || '').replace(/,/g, '').trim();
        const cantidad = parseInt(qtyLimpia, 10);

        if (!nombre) {
            notificarError(`Falta el nombre del nivel ${numeroNivel}.`, $inputNombre);
            hayError = true;
            return;
        }

        if (!Number.isFinite(cantidad) || cantidad < 2) {
            notificarError(
                `La cantidad del nivel ${numeroNivel} (${nombre}) debe ser mayor o igual a 2.`,
                $inputQty
            );
            hayError = true;
        }

        filas.push({
            idx,
            numeroNivel,
            nombre,
            cantidad,
            piezasTotal: 0,
            unidadSiguiente: ''
        });
    });

    if (hayError) {
        return false;
    }

    // 2. Calcular totales en unidades base de derecha a izquierda (del último nivel al nivel 1)
    let multiplicadorAcumulado = 1;
    for (let i = filas.length - 1; i >= 0; i--) {
        const actual = filas[i];
        const siguiente = i + 1 < filas.length ? filas[i + 1] : null;
        actual.unidadSiguiente = siguiente ? siguiente.nombre : unidadBase;
        actual.piezasTotal = actual.cantidad * multiplicadorAcumulado;
        multiplicadorAcumulado = actual.piezasTotal;
    }

    const nivelesValidados = filas.map((item, idx) => {
        const $fila = $filas.eq(idx);
        $fila.find('.js-emp-piezas-total').val(item.piezasTotal);

        return {
            nivel: item.numeroNivel,
            nombre: item.nombre,
            cantidad: item.cantidad,
            unidad_siguiente: item.unidadSiguiente,
            piezas_total: item.piezasTotal
        };
    });

    if ($pendientes.length) {
        $pendientes.empty().hide();
    }

    const empaqueData = {
        unidad_base: unidadBase,
        niveles: nivelesValidados,
        total_piezas_nivel_1: nivelesValidados[0]?.piezas_total ?? 0
    };

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    window.empaqueGlobal = clonar(empaqueData, empaqueData);

    if (window.datos && typeof window.datos === 'object') {
        window.datos.empaque = clonar(empaqueData, empaqueData);
    }

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.empaque = clonar(empaqueData, empaqueData);

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 4));

    // 3. Persistir en localStorage y sincronizar con el servidor
    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'empaque',
            valorSeccion: empaqueData,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de empaque con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de empaque:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, empaque: empaqueData },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    // 4. Notificar cascada a costos y precios si aplica
    if (typeof Sincronizar_Cascada_Empaque_Costos_Precios === 'function') {
        Sincronizar_Cascada_Empaque_Costos_Precios({
            origen: 'empaque',
            recalcularCostos: true,
            recalcularPrecios: true
        });
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }
    
    Eventos_Pagina_Fiscal()
    Eventos_Pagina_Costos()
    return true;
}