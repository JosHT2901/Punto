function Llenar_Atributos(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const $seccion = $('#form-producto-atributos');
    const $contenedor = $('#contenedor-atributos');

    const combinados = typeof Obtener_Datos_Borrador_Combinados_Atributos === 'function'
        ? Obtener_Datos_Borrador_Combinados_Atributos(borrador)
        : null;

    const rawAtributos = combinados?.atributos
        ?? window._estadoBorradorJSON?.atributos
        ?? window._estadoBorradorPayload?.atributos
        ?? window.datos?.atributos
        ?? borrador?.datos?.atributos
        ?? null;

    const listaGuardada = Array.isArray(rawAtributos)
        ? rawAtributos
        : (Array.isArray(rawAtributos?.items) ? rawAtributos.items : []);

    if (!listaGuardada.length || !$contenedor.length) {
        return false;
    }

    const clonar = (val, respaldo) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, respaldo)
            : JSON.parse(JSON.stringify(val ?? respaldo));

    const categoriaId = String(
        (!Array.isArray(rawAtributos) ? rawAtributos?.categoria_id : '')
        || (typeof Extraer_Id_Categoria_Seleccionada === 'function' ? Extraer_Id_Categoria_Seleccionada() : '')
        || combinados?.basicos?.categoria_id
        || ''
    ).trim();

    const estadoAtributos = Array.isArray(rawAtributos)
        ? clonar(listaGuardada, [])
        : clonar({ ...rawAtributos, categoria_id: categoriaId, items: listaGuardada }, { items: listaGuardada });

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.atributos = clonar(estadoAtributos, estadoAtributos);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.atributos = clonar(estadoAtributos, estadoAtributos);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.atributos = clonar(estadoAtributos, estadoAtributos);
    }

    if ($seccion.length) {
        $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
        $seccion.find('.error-produ-msg, .atributo-error').hide().text('');
    }

    const catalogoRaw = Array.isArray(window.atributos)
        ? window.atributos
        : (Array.isArray(window.atributos?.atributos) ? window.atributos.atributos : []);

    if (!$contenedor.find('.atributo-item').length) {
        const definicionesCategoria = categoriaId !== ''
            ? catalogoRaw.filter((attr) => {
                if (!attr || typeof attr !== 'object') return false;
                const catAttr = String(
                    attr.ID_Categoria ?? attr.id_categoria ?? attr.categoria_id ?? attr.idCategoria ?? ''
                ).trim();
                return catAttr === categoriaId;
            })
            : [];

        const listaParaInit = definicionesCategoria.length
            ? definicionesCategoria.map((attr) => {
                const idAttr = attr.ID ?? attr.id ?? attr.id_atributo;
                const guardado = listaGuardada.find((g) => String(g.id) === String(idAttr));
                return {
                    id: idAttr,
                    etiqueta: String(attr.Nombre_Atributo ?? attr.nombre_atributo ?? attr.nombre ?? attr.etiqueta ?? guardado?.etiqueta ?? '').trim(),
                    tipo: String(attr.Tipo_Dato ?? attr.tipo_dato ?? attr.tipo ?? guardado?.tipo ?? 'texto').trim(),
                    maxlength: attr.maxlength ?? attr.longitud_maxima ?? attr.limite_caracteres
                };
            })
            : listaGuardada.map((item) => ({
                id: item.id,
                etiqueta: item.etiqueta || 'Atributo',
                tipo: item.tipo || 'texto',
                maxlength: item.maxlength ?? item.longitud_maxima
            }));

        if (window.AtributoManager && typeof window.AtributoManager.init === 'function') {
            window.AtributoManager.init({
                listaAtributos: listaParaInit,
                contenedor: '#contenedor-atributos'
            });
        }
    }

    const escapar = (txt) => String(txt ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    setTimeout(() => {
        listaGuardada.forEach((itemGuardado) => {
            if (!itemGuardado || itemGuardado.id === undefined || itemGuardado.id === null) return;

            const idAttrEsc = String(itemGuardado.id).replace(/"/g, '\\"');
            const $item = $contenedor.find(`.atributo-item[data-atributo-id="${idAttrEsc}"]`).first();
            if (!$item.length) return;

            const tipo = String($item.data('tipo') || $item.attr('data-tipo') || itemGuardado.tipo || 'texto').trim().toLowerCase();
            const valor = itemGuardado.valor;

            if (tipo === 'texto' || tipo === 'textarea' || tipo === 'numero') {
                $item.find('.atributo-valor').first().val(valor ?? '').trigger('input').trigger('change');
            } else if (['peso', 'volumen', 'longitud'].includes(tipo)) {
                $item.find('.atributo-valor').first().val(valor ?? '').trigger('input').trigger('change');

                if (itemGuardado.unidad) {
                    const unidadStr = String(itemGuardado.unidad).trim();
                    const unidadEsc = unidadStr.replace(/"/g, '\\"');
                    const $unidadCont = $item.find(`#contenedor-unidad-${idAttrEsc}`);
                    const $customSelect = $unidadCont.find('.custom-select').first();

                    if ($customSelect.length && $customSelect.attr('id') && window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
                        window.CustomSelect.setValue(`#${$customSelect.attr('id')}`, unidadStr, true);
                    }

                    const $select = $unidadCont.find('select').first();
                    const $hidden = $unidadCont.find('input[type="hidden"]').first();
                    const $opcion = $unidadCont.find(`[data-value="${unidadEsc}"], [data-val="${unidadEsc}"]`).first();

                    if ($select.length) $select.val(unidadStr).trigger('change');
                    if ($hidden.length) $hidden.val(unidadStr).trigger('change');
                    if ($opcion.length) {
                        $opcion.trigger('click');
                    } else if (!$customSelect.length) {
                        $unidadCont.find('.custom-select-text, .selected-text').text(unidadStr);
                    }
                }
            } else if (tipo === 'booleano') {
                const marcado = valor === true || valor === 1 || ['1', 'true', 'on'].includes(String(valor ?? '').trim().toLowerCase());
                $item.find('.atributo-toggle, .atributo-valor').first().prop('checked', marcado).trigger('change');
            } else if (tipo === 'fecha') {
                $item.find('input[id^="fecha-input-"]').first().val(valor ?? '').trigger('change');
            } else if (tipo === 'seleccion' || tipo === 'seleccion_multiple') {
                const $chipsCont = $item.find('.contenedor-opciones-dinamico').first();
                if ($chipsCont.length) {
                    $chipsCont.empty();
                    const opciones = Array.isArray(valor) ? valor : (valor ? [valor] : []);
                    opciones.forEach((op) => {
                        const textoOp = String(op ?? '').trim();
                        if (!textoOp) return;
                        $chipsCont.append(`
                            <span class="rounded-8 bg-brand-soft p-2 text-brand-blue fw-600 fs-3 inline-flex items-center gap-2 shadow-xs h-30" style="max-width: 100%; overflow-wrap: anywhere;" data-valor="${escapar(textoOp)}">
                                ${escapar(textoOp)}
                                <button type="button" class="btn btn-option rounded-3xl p-1 btn-remover-opcion-chip shrink-0"><i class="ph ph-x"></i></button>
                            </span>
                        `);
                    });
                }
            } else if (tipo === 'color') {
                const $coloresCont = $item.find(`#contenedor-colores-${idAttrEsc}`).first();
                if ($coloresCont.length) {
                    $coloresCont.empty();
                    const colores = Array.isArray(valor) ? valor : (valor ? [valor] : []);
                    colores.forEach((hex) => {
                        const colorHex = String(hex ?? '').trim();
                        if (!colorHex) return;
                        $coloresCont.append(`
                            <div class="rounded-xl shadow-md cursor-pointer transition-transform hover:scale-105 chip-color-agregado" style="
                                background-color: ${escapar(colorHex)}; width: 30px; height: 30px; display: inline-block; border: 1px solid rgba(0,0,0,0.1);
                            " title="${escapar(colorHex)}"></div>
                        `);
                    });
                }
            }
        });
    }, 80);

    return true;
}