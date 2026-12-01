function Validacion_Existencias_Sucursales(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 11,
        siguienteSeccionTimeline = null,
        requerirCantidadPositiva = false
    } = opciones || {};

    const $seccion = $('#form-producto-existencias');
    const $contenedor = $('#contenedor-existencias-sucursales');

    const mostrarErrorExistencias = (mensaje, $campo = null, $card = null) => {
        if ($seccion.length) {
            $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
            const $msg = $seccion.find('.error-produ-msg').first();
            if ($msg.length) {
                $msg.text(mensaje).show();
            }
        }
        if ($card && $card.length) {
            $card.css('border-color', 'var(--danger-500, #dc2626)');
        }
        if ($campo && $campo.length) {
            $campo.prop('disabled', false).addClass('is-invalid input-error');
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

    const $cards = $contenedor.length ? $contenedor.find('.js-existencia-sucursal-card') : $();
    if (!$cards.length) {
        mostrarErrorExistencias('No se encontraron sucursales configuradas para registrar existencias.');
        return false;
    }

    const empaqueLocal = typeof Obtener_Empaque_Local_Para_Existencias === 'function'
        ? Obtener_Empaque_Local_Para_Existencias()
        : null;
    const presentaciones = typeof Obtener_Presentaciones_Existencias === 'function'
        ? Obtener_Presentaciones_Existencias(empaqueLocal)
        : [{ valor: 'PIEZA', piezas: 1, unidadBase: 'PIEZA' }];
    const unidadBase = presentaciones[presentaciones.length - 1]?.unidadBase || 'PIEZA';

    const existenciasRecolectadas = [];
    let algunaActiva = false;
    let errorDetectado = false;

    $cards.each(function () {
        if (errorDetectado) return;

        const $card = $(this);
        const sidRaw = String($card.attr('data-sucursal-id') ?? $card.data('sucursal-id') ?? '').trim();
        if (!sidRaw) return;

        const esActual = $card.attr('data-es-actual') === '1';
        const $check = $card.find('.js-existencia-activa').first();
        const activa = esActual
            ? true
            : ($check.is(':checkbox') ? Boolean($check.is(':checked')) : Boolean(Number($check.val()) === 1));

        const nombre = String(
            $card.find('.js-existencia-sucursal-nombre').first().text() ||
            $card.attr('data-sucursal-nombre') ||
            `Sucursal ${sidRaw}`
        ).trim();

        const $inputCant = $card.find('.js-existencia-cantidad').first();
        const $selectPres = $card.find('.js-existencia-presentacion').first();

        const rawCant = String($inputCant.val() ?? '').trim();
        const presentacion = String($selectPres.val() || unidadBase).trim().toUpperCase();
        const factor = typeof Obtener_Factor_Presentacion_Existencias === 'function'
            ? Obtener_Factor_Presentacion_Existencias(presentacion, empaqueLocal)
            : 1;

        let cantNum = 0;

        if (activa) {
            algunaActiva = true;

            if (requerirCantidadPositiva && rawCant === '') {
                mostrarErrorExistencias(
                    `Ingresa la cantidad inicial para "${nombre}".`,
                    $inputCant,
                    $card
                );
                errorDetectado = true;
                return;
            }

            if (rawCant !== '') {
                const parsed = Number(rawCant);
                if (!Number.isFinite(parsed) || parsed < 0) {
                    mostrarErrorExistencias(
                        `La cantidad en "${nombre}" debe ser un número mayor o igual a 0.`,
                        $inputCant,
                        $card
                    );
                    errorDetectado = true;
                    return;
                }
                if (requerirCantidadPositiva && parsed <= 0) {
                    mostrarErrorExistencias(
                        `La cantidad en "${nombre}" debe ser mayor a 0.`,
                        $inputCant,
                        $card
                    );
                    errorDetectado = true;
                    return;
                }
                cantNum = parsed;
            }
        }

        const totalPiezas = activa ? cantNum * factor : 0;
        const idNum = Number(sidRaw);

        existenciasRecolectadas.push({
            sucursal_id: Number.isFinite(idNum) && idNum > 0 ? idNum : sidRaw,
            nombre,
            activa,
            cantidad: activa ? cantNum : 0,
            presentacion,
            factor,
            unidad_base: unidadBase,
            total_piezas: totalPiezas,
            es_actual: esActual
        });
    });

    if (errorDetectado) {
        return false;
    }

    if (!algunaActiva) {
        mostrarErrorExistencias('Activa al menos una sucursal para continuar.');
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const existenciasClonadas = clonar(existenciasRecolectadas, []);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.existencias_sucursales = clonar(existenciasClonadas, []);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.existencias_sucursales = clonar(existenciasClonadas, []);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.existencias_sucursales = clonar(existenciasClonadas, []);
    }

    const pasoFinal = Math.max(1, Math.min(11, Number(pasoActual) || 11));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'existencias_sucursales',
            valorSeccion: existenciasClonadas,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar existencias en sucursales con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de existencias en sucursales:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, existencias_sucursales: existenciasClonadas },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Emitir_Estado_Actualizado === 'function') {
        Emitir_Estado_Actualizado('existencias_sucursales');
    } else {
        $(document).trigger('estadoProductoActualizado', [
            { origen: 'existencias_sucursales', payload: window._estadoBorradorPayload || {} }
        ]);
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    if (typeof Guardar_Producto_JSON === 'function') {
        Guardar_Producto_JSON();
    }

    return true;
}