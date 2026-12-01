function Validacion_Atributos(opciones = {}) {
    const $ = window.jQuery || jQuery;
    const {
        pasoActual = 8,
        siguienteSeccionTimeline = 'form-productos-relacionados'
    } = opciones || {};

    const $seccion = $('#form-producto-atributos');
    const $contenedor = $('#contenedor-atributos');

    const mostrarErrorAtributo = (mensaje, $campo = null, $item = null) => {
        if ($seccion.length) {
            $seccion.find('.error-produ-msg').hide().text('');
        }
        if ($item && $item.length) {
            const $msgItem = $item.find('.error-produ-msg, .atributo-error').first();
            if ($msgItem.length) {
                $msgItem.text(mensaje).show();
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

    const categoriaId = typeof Extraer_Id_Categoria_Seleccionada === 'function'
        ? String(Extraer_Id_Categoria_Seleccionada() || '').trim()
        : '';

    const parseNum = (val) => {
        if (typeof Parsear_Numero_Precios === 'function') {
            return Parsear_Numero_Precios(val, NaN);
        }
        const limp = String(val ?? '').replace(/,/g, '').trim();
        if (!limp) return NaN;
        const n = parseFloat(limp);
        return Number.isFinite(n) ? n : NaN;
    };

    const valoresManager = (window.AtributoManager && typeof window.AtributoManager.obtenerValores === 'function')
        ? window.AtributoManager.obtenerValores()
        : null;

    const mapaManager = new Map();
    if (Array.isArray(valoresManager)) {
        valoresManager.forEach((entry) => {
            if (entry && entry.id !== undefined && entry.id !== null) {
                mapaManager.set(String(entry.id), entry);
            }
        });
    }

    const $items = $contenedor.length ? $contenedor.find('.atributo-item') : $();
    const itemsRecolectados = [];
    let errorDetectado = false;

    $items.each(function () {
        if (errorDetectado) return;

        const $item = $(this);
        const idAttr = $item.attr('data-atributo-id') ?? $item.data('atributo-id');
        if (idAttr === undefined || idAttr === null || String(idAttr).trim() === '') return;

        const idStr = String(idAttr).trim();
        const idEsc = idStr.replace(/"/g, '\\"');
        const entryManager = mapaManager.get(idStr) || null;

        const etiqueta = String(
            entryManager?.etiqueta ||
            $item.attr('data-etiqueta') ||
            $item.data('etiqueta') ||
            $item.find('label').first().text() ||
            `Atributo ${idStr}`
        ).trim();

        const tipo = String(
            entryManager?.tipo ||
            $item.attr('data-tipo') ||
            $item.data('tipo') ||
            'texto'
        ).trim().toLowerCase();

        const maxlengthAttr = parseInt(
            $item.attr('data-maxlength') ||
            $item.find('.atributo-valor').first().attr('maxlength') ||
            '0',
            10
        );

        let valor = entryManager ? entryManager.valor : null;
        let unidad = entryManager && entryManager.unidad !== undefined ? entryManager.unidad : null;
        let $campoFocus = $item.find('.atributo-valor, input, select, textarea').first();

        if (tipo === 'texto' || tipo === 'textarea') {
            const $campo = $item.find('.atributo-valor, textarea, input[type="text"]').first();
            $campoFocus = $campo;
            const rawTexto = valor !== null && valor !== undefined ? String(valor) : String($campo.val() ?? '');
            const textoLimpio = rawTexto.trim();

            if (!textoLimpio) {
                mostrarErrorAtributo(`Ingresa el valor de "${etiqueta}".`, $campo, $item);
                errorDetectado = true;
                return;
            }

            if (maxlengthAttr > 0 && textoLimpio.length > maxlengthAttr) {
                mostrarErrorAtributo(`"${etiqueta}" no puede exceder ${maxlengthAttr} caracteres.`, $campo, $item);
                errorDetectado = true;
                return;
            }

            valor = textoLimpio;
        } else if (tipo === 'numero') {
            const $campo = $item.find('.atributo-valor, input[type="number"], input[type="text"]').first();
            $campoFocus = $campo;
            const raw = valor !== null && valor !== undefined ? String(valor).trim() : String($campo.val() ?? '').trim();

            if (!raw) {
                mostrarErrorAtributo(`Ingresa un número válido para "${etiqueta}".`, $campo, $item);
                errorDetectado = true;
                return;
            }

            const num = parseNum(raw);
            if (!Number.isFinite(num)) {
                mostrarErrorAtributo(`El valor numérico de "${etiqueta}" no es válido.`, $campo, $item);
                errorDetectado = true;
                return;
            }
            valor = num;
        } else if (['peso', 'volumen', 'longitud'].includes(tipo)) {
            const $campo = $item.find('.atributo-valor, input[type="number"], input[type="text"]').first();
            $campoFocus = $campo;
            const raw = valor !== null && valor !== undefined ? String(valor).trim() : String($campo.val() ?? '').trim();

            const $unidadCont = $item.find(`#contenedor-unidad-${idEsc}`);
            const $customSelect = $unidadCont.find('.custom-select').first();

            if (!unidad) {
                if ($customSelect.length && $customSelect.attr('id') && window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
                    unidad = String(window.CustomSelect.getValue(`#${$customSelect.attr('id')}`) || '').trim() || null;
                }
                if (!unidad) {
                    unidad = String(
                        $customSelect.attr('data-value') ||
                        $unidadCont.find('select').first().val() ||
                        $unidadCont.find('input[type="hidden"]').first().val() ||
                        ''
                    ).trim() || null;
                }
            }

            if (!raw) {
                mostrarErrorAtributo(`Ingresa la cantidad de "${etiqueta}".`, $campo, $item);
                errorDetectado = true;
                return;
            }

            const num = parseNum(raw);
            if (!Number.isFinite(num) || num <= 0) {
                mostrarErrorAtributo(`Ingresa una cantidad mayor a 0 en "${etiqueta}".`, $campo, $item);
                errorDetectado = true;
                return;
            }

            if (!unidad) {
                mostrarErrorAtributo(`Selecciona la unidad para "${etiqueta}".`, $customSelect.length ? $customSelect : $campo, $item);
                errorDetectado = true;
                return;
            }

            valor = num;
            unidad = String(unidad).trim();
        } else if (tipo === 'booleano') {
            const $check = $item.find('.atributo-toggle, .atributo-valor, input[type="checkbox"]').first();
            $campoFocus = $check;
            valor = valor !== null && valor !== undefined ? Boolean(valor) : Boolean($check.is(':checked'));
        } else if (tipo === 'fecha') {
            const $inpFecha = $item.find('input[id^="fecha-input-"], input[type="date"], input[type="text"]').first();
            $campoFocus = $inpFecha;
            const fechaStr = valor !== null && valor !== undefined ? String(valor).trim() : String($inpFecha.val() ?? '').trim();

            if (!fechaStr) {
                mostrarErrorAtributo(`Selecciona una fecha para "${etiqueta}".`, $inpFecha, $item);
                errorDetectado = true;
                return;
            }

            valor = fechaStr;
        } else if (tipo === 'seleccion' || tipo === 'seleccion_multiple') {
            let opcionesChips = Array.isArray(valor)
                ? valor.map((v) => String(v ?? '').trim()).filter(Boolean)
                : [];

            if (!opcionesChips.length) {
                $item.find('.contenedor-opciones-dinamico [data-valor]').each(function () {
                    const valChip = String($(this).attr('data-valor') ?? $(this).text() ?? '').trim();
                    if (valChip) opcionesChips.push(valChip);
                });
            }

            if (!opcionesChips.length) {
                mostrarErrorAtributo(`Agrega al menos una opción en "${etiqueta}".`, $item.find('input').first(), $item);
                errorDetectado = true;
                return;
            }

            valor = tipo === 'seleccion' ? opcionesChips[0] : opcionesChips;
        } else if (tipo === 'color') {
            let colores = Array.isArray(valor)
                ? valor.map((c) => String(c ?? '').trim()).filter(Boolean)
                : [];

            if (!colores.length) {
                $item.find(`#contenedor-colores-${idEsc} .chip-color-agregado`).each(function () {
                    const hex = String($(this).attr('title') || $(this).attr('data-color') || '').trim();
                    if (hex) colores.push(hex);
                });
            }

            if (!colores.length) {
                mostrarErrorAtributo(`Selecciona al menos un color para "${etiqueta}".`, $item.find('input').first(), $item);
                errorDetectado = true;
                return;
            }

            valor = colores;
        } else {
            const rawGenerico = valor !== null && valor !== undefined ? String(valor).trim() : String($campoFocus.val() ?? '').trim();
            if (!rawGenerico) {
                mostrarErrorAtributo(`Completa el campo "${etiqueta}".`, $campoFocus, $item);
                errorDetectado = true;
                return;
            }
            valor = rawGenerico;
        }

        const itemPayload = {
            id: idAttr,
            etiqueta,
            tipo,
            valor
        };
        if (unidad !== null && unidad !== undefined && String(unidad).trim() !== '') {
            itemPayload.unidad = String(unidad).trim();
        }

        itemsRecolectados.push(itemPayload);
    });

    if (errorDetectado) {
        return false;
    }

    const estadoAtributos = {
        categoria_id: categoriaId,
        items: itemsRecolectados
    };

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const atributosClonados = clonar(estadoAtributos, estadoAtributos);

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.atributos = clonar(atributosClonados, atributosClonados);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.atributos = clonar(atributosClonados, atributosClonados);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.atributos = clonar(atributosClonados, atributosClonados);
    }

    const pasoFinal = Math.max(1, Math.min(10, Number(pasoActual) || 8));

    if (typeof Guardar_Borrador_JSON === 'function') {
        Guardar_Borrador_JSON({
            seccion: 'atributos',
            valorSeccion: atributosClonados,
            pasoActual: pasoFinal
        }).then((resp) => {
            if (!resp) {
                console.warn('No se pudo sincronizar el borrador de atributos con el servidor; quedó en JSON local.');
            }
        }).catch((err) => {
            console.error('Error al guardar borrador de atributos:', err);
        });
    } else if (typeof Guardar_Borrador_JSON_Local === 'function') {
        const baseActual = typeof Limpiar_Claves_Raiz_En_Datos === 'function'
            ? Limpiar_Claves_Raiz_En_Datos(window._estadoBorradorJSON || {})
            : { ...(window._estadoBorradorJSON || {}) };

        Guardar_Borrador_JSON_Local(
            { ...baseActual, atributos: atributosClonados },
            {
                paso_actual: pasoFinal,
                estado: window.borradorProducto?.estado || 'activo'
            }
        );
    }

    if (typeof Emitir_Estado_Actualizado === 'function') {
        Emitir_Estado_Actualizado('atributos');
    } else {
        $(document).trigger('estadoProductoActualizado', [
            { origen: 'atributos', payload: window._estadoBorradorPayload || {} }
        ]);
    }

    if (typeof ActualizarTimelineActivo === 'function' && siguienteSeccionTimeline) {
        ActualizarTimelineActivo(siguienteSeccionTimeline);
    }

    return true;
}