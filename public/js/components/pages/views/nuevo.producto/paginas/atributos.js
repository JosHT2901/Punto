function _Clonar_Atributos_Seguro(val, respaldo) {
    if (typeof Clonar_JSON_Seguro === 'function') {
        return Clonar_JSON_Seguro(val, respaldo);
    }
    try {
        return JSON.parse(JSON.stringify(val ?? respaldo));
    } catch (_e) {
        return respaldo;
    }
}

function _Limpiar_Claves_Atributos(obj) {
    if (typeof Limpiar_Claves_Raiz_En_Datos === 'function') {
        return Limpiar_Claves_Raiz_En_Datos(obj);
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const {
        ID, id, id_borrador, token, paso_actual, estado,
        fecha_creacion, fecha_actualizacion, datos,
        ...limpio
    } = obj;
    return limpio;
}

function _Obtener_Datos_Borrador_Atributos(borrador = window.borradorProducto) {
    const idBorrador = String(
        borrador?.ID ??
        borrador?.id_borrador ??
        borrador?.producto_id ??
        borrador?.id ??
        window._idBorradorLocal ??
        ''
    ).trim() || null;

    const tokenBorrador = borrador?.token ?? null;

    const localJson = typeof Leer_Borrador_JSON_Local === 'function'
        ? Leer_Borrador_JSON_Local(idBorrador, tokenBorrador)
        : null;

    const registroMemoria =
        window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? (
                window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador || 'borrador_actual') ||
                window.MemoriaLocal.ObtenerPorId('borrador_producto', 'borrador_actual') ||
                null
            )
            : null;

    let datosSrv = borrador?.datos;
    if (typeof datosSrv === 'string') {
        try {
            datosSrv = JSON.parse(datosSrv);
        } catch (_e) {
            datosSrv = {};
        }
    }

    return {
        ..._Limpiar_Claves_Atributos(typeof datosSrv === 'object' && datosSrv !== null ? datosSrv : {}),
        ..._Limpiar_Claves_Atributos(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
        ..._Limpiar_Claves_Atributos(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
        ..._Limpiar_Claves_Atributos(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
        ..._Limpiar_Claves_Atributos(typeof registroMemoria?.datos === 'object' && registroMemoria?.datos !== null ? registroMemoria.datos : {}),
        ..._Limpiar_Claves_Atributos(typeof localJson?.datos === 'object' && localJson?.datos !== null ? localJson.datos : {})
    };
}

function _Extraer_Catalogo_Atributos() {
    if (Array.isArray(window.atributos)) return window.atributos;
    if (Array.isArray(window.atributos?.atributos)) return window.atributos.atributos;
    if (Array.isArray(window.catalogoAtributos)) return window.catalogoAtributos;
    return [];
}

function Extraer_Id_Categoria_Seleccionada() {
    const normalizarValor = (val) => {
        if (val === null || val === undefined || val === '') return '';
        if (typeof val === 'object') {
            const extraido =
                val.id ??
                val.ID ??
                val.id_categoria ??
                val.ID_Categoria ??
                val.categoria_id ??
                val.valor ??
                val.value ??
                '';
            return String(extraido ?? '').trim();
        }
        return String(val).trim();
    };

    // 1. Variables globales conocidas (incluyendo typo histórico categori_seleccionada)
    const candidatosGlobales = [
        window.categoria?.seleccionada,
        window.categoria?.id,
        window.categoria?.ID,
        window.categori_seleccionada,
        window.categoria_seleccionada,
        window.categoriaIdSeleccionada
    ];

    for (const candidato of candidatosGlobales) {
        const id = normalizarValor(candidato);
        if (id !== '') return id;
    }

    // 2. Control CustomSelect o <select> de categoría en el DOM
    if (window.CustomSelect && typeof window.CustomSelect.getValue === 'function') {
        const idCustom = normalizarValor(window.CustomSelect.getValue('#select-categoria'));
        if (idCustom !== '') return idCustom;
    }

    const $selectCategoria = $('#select-categoria');
    if ($selectCategoria.length) {
        const idSelect = normalizarValor(
            $selectCategoria.attr('data-value') ??
            $selectCategoria.val() ??
            $selectCategoria.attr('data-id') ??
            $selectCategoria.data('id')
        );
        if (idSelect !== '') return idSelect;
    }

    // 3. Respaldo desde estado combinado del borrador / localStorage
    const combinados = _Obtener_Datos_Borrador_Atributos();
    const candidatosBorrador = [
        combinados?.basicos?.categoria_id,
        combinados?.basicos?.id_categoria,
        combinados?.identificacion?.categoria_id,
        combinados?.atributos?.categoria_id
    ];

    for (const candidato of candidatosBorrador) {
        const id = normalizarValor(candidato);
        if (id !== '') return id;
    }

    return '';
}

function Eventos_Pagina_Atributos() {
    const $ = window.jQuery || jQuery;
    const categoriaSeleccionada = Extraer_Id_Categoria_Seleccionada();
    const fuenteRaw = _Extraer_Catalogo_Atributos();

    const filtrados = categoriaSeleccionada !== ''
        ? fuenteRaw.filter((attr) => {
            if (!attr || typeof attr !== 'object') return false;
            const catAttr = String(
                attr.ID_Categoria ??
                attr.id_categoria ??
                attr.categoria_id ??
                attr.idCategoria ??
                ''
            ).trim();
            return catAttr === categoriaSeleccionada;
        })
        : [];

    const listaAtributos = filtrados
        .filter((attr) => attr && (attr.ID ?? attr.id ?? attr.id_atributo) !== undefined)
        .map((attr) => ({
            id: attr.ID ?? attr.id ?? attr.id_atributo,
            etiqueta: String(attr.Nombre_Atributo ?? attr.nombre_atributo ?? attr.nombre ?? attr.etiqueta ?? '').trim(),
            tipo: String(attr.Tipo_Dato ?? attr.tipo_dato ?? attr.tipo ?? 'texto').trim(),
            maxlength: attr.maxlength ?? attr.longitud_maxima ?? attr.limite_caracteres
        }));

    if (window.AtributoManager && typeof window.AtributoManager.init === 'function') {
        window.AtributoManager.init({
            listaAtributos,
            contenedor: '#contenedor-atributos'
        });
    } else {
        console.warn('Eventos_Pagina_Atributos: window.AtributoManager.init no está disponible.');
    }

    $(document)
        .off('change.atributosCategoria')
        .on('change.atributosCategoria', '#select-categoria', function () {
            Eventos_Pagina_Atributos();
            Llenar_Atributos();
        });

    $(document)
        .off('borradorRellenado.atributos')
        .on('borradorRellenado.atributos', function (_e, borrador) {
            Eventos_Pagina_Atributos();
            Llenar_Atributos(borrador?.datos?.atributos ?? null);
        });
}

function Llenar_Atributos(atributosFuente = null) {
    const $ = window.jQuery || jQuery;
    const combinados = _Obtener_Datos_Borrador_Atributos();

    const rawAtributos =
        atributosFuente ??
        combinados?.atributos ??
        null;

    const listaGuardada = Array.isArray(rawAtributos)
        ? rawAtributos
        : (Array.isArray(rawAtributos?.items) ? rawAtributos.items : []);

    if (!listaGuardada.length) {
        return false;
    }

    const $contenedor = $('#contenedor-atributos');
    if (!$contenedor.length) {
        return false;
    }

    const escaparTexto = (txt) => String(txt ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const estadoNormalizado = Array.isArray(rawAtributos)
        ? _Clonar_Atributos_Seguro(listaGuardada, [])
        : (
            rawAtributos && typeof rawAtributos === 'object'
                ? _Clonar_Atributos_Seguro({
                    ...rawAtributos,
                    categoria_id: String(rawAtributos.categoria_id ?? Extraer_Id_Categoria_Seleccionada() ?? '').trim(),
                    items: listaGuardada
                }, { items: listaGuardada })
                : _Clonar_Atributos_Seguro(listaGuardada, [])
        );

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.atributos = _Clonar_Atributos_Seguro(estadoNormalizado, estadoNormalizado);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.atributos = _Clonar_Atributos_Seguro(estadoNormalizado, estadoNormalizado);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.atributos = _Clonar_Atributos_Seguro(estadoNormalizado, estadoNormalizado);
    }

    // Si aún no existen los items en el DOM, inicializa AtributoManager con la categoría o los items guardados
    if (!$contenedor.find('.atributo-item').length) {
        const categoriaId = String(
            (!Array.isArray(rawAtributos) ? rawAtributos?.categoria_id : '') ??
            Extraer_Id_Categoria_Seleccionada() ??
            ''
        ).trim();

        const catalogoRaw = _Extraer_Catalogo_Atributos();

        const definicionesCategoria = categoriaId !== ''
            ? catalogoRaw.filter((attr) => {
                if (!attr || typeof attr !== 'object') return false;
                const catAttr = String(
                    attr.ID_Categoria ??
                    attr.id_categoria ??
                    attr.categoria_id ??
                    attr.idCategoria ??
                    ''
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

    const aplicarValoresAlDOM = () => {
        listaGuardada.forEach((itemGuardado) => {
            if (!itemGuardado || itemGuardado.id === undefined || itemGuardado.id === null) return;

            const idAttrEsc = String(itemGuardado.id).replace(/"/g, '\\"');
            const $item = $contenedor.find(`.atributo-item[data-atributo-id="${idAttrEsc}"]`).first();
            if (!$item.length) return;

            const tipo = String($item.data('tipo') || $item.attr('data-tipo') || itemGuardado.tipo || '').trim().toLowerCase();
            const valor = itemGuardado.valor;

            if (tipo === 'texto' || tipo === 'textarea' || tipo === 'numero') {
                const $campo = $item.find('.atributo-valor').first();
                $campo.val(valor ?? '').trigger('input').trigger('change');
            } else if (['peso', 'volumen', 'longitud'].includes(tipo)) {
                const $campo = $item.find('.atributo-valor').first();
                $campo.val(valor ?? '').trigger('input').trigger('change');

                if (itemGuardado.unidad !== undefined && itemGuardado.unidad !== null && String(itemGuardado.unidad).trim() !== '') {
                    const unidadStr = String(itemGuardado.unidad).trim();
                    const $unidadCont = $item.find(`#contenedor-unidad-${idAttrEsc}`);
                    const $customSelect = $unidadCont.find('.custom-select').first();

                    if ($customSelect.length && $customSelect.attr('id') && window.CustomSelect && typeof window.CustomSelect.setValue === 'function') {
                        window.CustomSelect.setValue(`#${$customSelect.attr('id')}`, unidadStr, true);
                    }

                    const $select = $unidadCont.find('select').first();
                    const $hidden = $unidadCont.find('input[type="hidden"]').first();
                    const $opcion = $unidadCont.find(`[data-value="${unidadStr.replace(/"/g, '\\"')}"]`).first();

                    if ($select.length) {
                        $select.val(unidadStr).trigger('change');
                    }
                    if ($hidden.length) {
                        $hidden.val(unidadStr).trigger('change');
                    }
                    if ($opcion.length) {
                        $opcion.trigger('click');
                    } else if (!$customSelect.length) {
                        $unidadCont.find('.custom-select-text, .selected-text').text(unidadStr);
                    }
                }
            } else if (tipo === 'booleano') {
                const $check = $item.find('.atributo-toggle, .atributo-valor').first();
                $check.prop('checked', Boolean(valor)).trigger('change');
            } else if (tipo === 'fecha') {
                const $inpFecha = $item.find('input[id^="fecha-input-"]').first();
                $inpFecha.val(valor ?? '').trigger('change');
            } else if (tipo === 'seleccion' || tipo === 'seleccion_multiple') {
                const $chipsCont = $item.find('.contenedor-opciones-dinamico').first();
                if ($chipsCont.length) {
                    $chipsCont.empty();
                    const opciones = Array.isArray(valor) ? valor : (valor ? [valor] : []);
                    opciones.forEach((op) => {
                        const textoOp = String(op ?? '').trim();
                        if (!textoOp) return;
                        const $chip = $(`
                            <span class="rounded-8 bg-brand-soft p-2 text-brand-blue fw-600 fs-3 inline-flex items-center gap-2 shadow-xs h-30" style="max-width: 100%; overflow-wrap: anywhere;" data-valor="${escaparTexto(textoOp)}">
                                ${escaparTexto(textoOp)}
                                <button type="button" class="btn btn-option rounded-3xl p-1 btn-remover-opcion-chip shrink-0"><i class="ph ph-x"></i></button>
                            </span>
                        `);
                        $chipsCont.append($chip);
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
                        const $chipColor = $(`
                            <div class="rounded-xl shadow-md cursor-pointer transition-transform hover:scale-105 chip-color-agregado" style="
                                background-color: ${escaparTexto(colorHex)}; width: 30px; height: 30px; display: inline-block; border: 1px solid rgba(0,0,0,0.1);
                            " title="${escaparTexto(colorHex)}"></div>
                        `);
                        $coloresCont.append($chipColor);
                    });
                }
            }
        });
    };

    setTimeout(aplicarValoresAlDOM, 80);

    return true;
}