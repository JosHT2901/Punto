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
            $selectCategoria.val() ??
            $selectCategoria.attr('data-id') ??
            $selectCategoria.data('id')
        );
        if (idSelect !== '') return idSelect;
    }

    // 3. Respaldo desde MemoriaLocal / estado de borrador
    const idBorrador = String(
        window.borradorProducto?.ID ??
        window.borradorProducto?.producto_id ??
        window.borradorProducto?.id ??
        window._idBorradorLocal ??
        'borrador_actual'
    );

    const registroLocal =
        window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador)
            : null;

    const candidatosBorrador = [
        registroLocal?.datos?.basicos?.categoria_id,
        window._estadoBorradorPayload?.basicos?.categoria_id,
        window.borradorProducto?.datos?.basicos?.categoria_id,
        window.datos?.basicos?.categoria_id
    ];

    for (const candidato of candidatosBorrador) {
        const id = normalizarValor(candidato);
        if (id !== '') return id;
    }

    return '';
}

function Eventos_Pagina_Atributos() {
    console.log(window.atributos);
    console.log('window.categoria:', window.categoria);

    const categoriaSeleccionada = Extraer_Id_Categoria_Seleccionada();
    const fuenteRaw = Array.isArray(window.atributos)
        ? window.atributos
        : (Array.isArray(window.atributos?.atributos) ? window.atributos.atributos : []);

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
            tipo: String(attr.Tipo_Dato ?? attr.tipo_dato ?? attr.tipo ?? 'texto').trim()
        }));

    if (window.AtributoManager && typeof window.AtributoManager.init === 'function') {
        window.AtributoManager.init({
            listaAtributos,
            contenedor: '#contenedor-atributos'
        });
    } else {
        console.warn('Eventos_Pagina_Atributos: window.AtributoManager.init no está disponible.');
    }
}

function Llenar_Atributos(atributosFuente = null) {
    const idBorrador = String(
        window.borradorProducto?.ID ??
        window.borradorProducto?.producto_id ??
        window.borradorProducto?.id ??
        window._idBorradorLocal ??
        'borrador_actual'
    );

    const registroLocal =
        window.MemoriaLocal && typeof window.MemoriaLocal.ObtenerPorId === 'function'
            ? window.MemoriaLocal.ObtenerPorId('borrador_producto', idBorrador)
            : null;

    const rawAtributos =
        atributosFuente ??
        registroLocal?.datos?.atributos ??
        window._estadoBorradorPayload?.atributos ??
        window.borradorProducto?.datos?.atributos ??
        window.datos?.atributos ??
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

    // Si aún no existen los items en el DOM, inicializa AtributoManager con la categoría o los items guardados
    if (!$contenedor.find('.atributo-item').length) {
        const categoriaId = String(
            rawAtributos?.categoria_id ??
            (typeof Extraer_Id_Categoria_Seleccionada === 'function' ? Extraer_Id_Categoria_Seleccionada() : '') ??
            ''
        ).trim();

        const catalogoRaw = Array.isArray(window.atributos)
            ? window.atributos
            : (Array.isArray(window.atributos?.atributos) ? window.atributos.atributos : []);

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

            const $item = $contenedor.find(`.atributo-item[data-atributo-id="${itemGuardado.id}"]`).first();
            if (!$item.length) return;

            const tipo = String($item.data('tipo') || itemGuardado.tipo || '').trim().toLowerCase();
            const valor = itemGuardado.valor;

            if (tipo === 'texto' || tipo === 'textarea' || tipo === 'numero') {
                const $campo = $item.find('.atributo-valor').first();
                $campo.val(valor ?? '').trigger('input').trigger('change');
            } else if (['peso', 'volumen', 'longitud'].includes(tipo)) {
                const $campo = $item.find('.atributo-valor').first();
                $campo.val(valor ?? '').trigger('input').trigger('change');

                if (itemGuardado.unidad) {
                    const $unidadCont = $item.find(`#contenedor-unidad-${itemGuardado.id}`);
                    const $select = $unidadCont.find('select').first();
                    const $hidden = $unidadCont.find('input[type="hidden"]').first();
                    const $opcion = $unidadCont.find(`[data-value="${itemGuardado.unidad}"], [data-val="${itemGuardado.unidad}"]`).first();

                    if ($select.length) {
                        $select.val(itemGuardado.unidad).trigger('change');
                    }
                    if ($hidden.length) {
                        $hidden.val(itemGuardado.unidad).trigger('change');
                    }
                    if ($opcion.length) {
                        $opcion.trigger('click');
                    } else {
                        $unidadCont.find('.custom-select-text, .selected-text').text(String(itemGuardado.unidad));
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
                $chipsCont.empty();

                const opciones = Array.isArray(valor) ? valor : (valor ? [valor] : []);
                opciones.forEach((op) => {
                    const textoOp = String(op ?? '').trim();
                    if (!textoOp) return;
                    const $chip = $(`
                        <span class="rounded-8 bg-brand-soft p-2 text-brand-blue fw-600 fs-3 inline-flex items-center gap-2 shadow-xs h-30" style="max-width: 100%; overflow-wrap: anywhere;" data-valor="${textoOp}">
                            ${textoOp}
                            <button type="button" class="btn btn-option rounded-3xl p-1 btn-remover-opcion-chip shrink-0"><i class="ph ph-x"></i></button>
                        </span>
                    `);
                    $chipsCont.append($chip);
                });
            } else if (tipo === 'color') {
                const $coloresCont = $item.find(`#contenedor-colores-${itemGuardado.id}`).first();
                $coloresCont.empty();

                const colores = Array.isArray(valor) ? valor : (valor ? [valor] : []);
                colores.forEach((hex) => {
                    const colorHex = String(hex ?? '').trim();
                    if (!colorHex) return;
                    const $chipColor = $(`
                        <div class="rounded-xl shadow-md cursor-pointer transition-transform hover:scale-105 chip-color-agregado" style="
                            background-color: ${colorHex}; width: 30px; height: 30px; display: inline-block; border: 1px solid rgba(0,0,0,0.1);
                        " title="${colorHex}"></div>
                    `);
                    $coloresCont.append($chipColor);
                });
            }
        });
    };

    // Espera un breve tick si AtributoManager acaba de renderizar los campos
    setTimeout(aplicarValoresAlDOM, 80);

    return true;
}