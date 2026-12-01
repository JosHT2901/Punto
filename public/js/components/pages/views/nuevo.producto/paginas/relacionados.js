window._hidratandoRelacionados = Boolean(window._hidratandoRelacionados);

function _Obtener_Clave_Producto_Relacionado(prod) {
    if (!prod || typeof prod !== 'object') return '';
    const idStr = String(prod.id ?? prod.ID ?? prod.producto_id ?? '').trim();
    if (idStr) return `id:${idStr.toLowerCase()}`;

    const cod = String(prod.codigo ?? prod.Codigo ?? '').trim().toLowerCase();
    const sku = String(prod.sku ?? prod.SKU ?? '').trim().toLowerCase();
    const nom = String(prod.nombre ?? prod.Nombre ?? '').trim().toLowerCase();
    return [cod, sku, nom].filter(Boolean).join('|');
}

function _Obtener_Ids_Relacionados_Actuales() {
    const $ = window.jQuery || jQuery;
    const ids = [];

    $('#contenedor-productos-relacionados .chip-producto-relacionado').each(function () {
        const idNum = Number($(this).attr('data-id'));
        if (Number.isFinite(idNum) && idNum > 0) {
            ids.push(idNum);
        }
    });

    if (ids.length) {
        return [...new Set(ids)];
    }

    const fuenteEstado =
        window._estadoBorradorPayload?.relacionados ??
        window._estadoBorradorJSON?.relacionados ??
        window.datos?.relacionados ??
        window.borradorProducto?.datos?.relacionados ??
        [];

    const lista = Array.isArray(fuenteEstado)
        ? fuenteEstado
        : (Array.isArray(fuenteEstado?.items) ? fuenteEstado.items : []);

    return [...new Set(
        lista
            .map((item) => Number(item?.id ?? item?.ID ?? item?.producto_id ?? 0))
            .filter((n) => Number.isFinite(n) && n > 0)
    )];
}

function _Calcular_Ids_A_Excluir() {
    const actual = typeof idProductoActual !== 'undefined' ? Number(idProductoActual) : 0;
    const excluidos = _Obtener_Ids_Relacionados_Actuales();
    if (Number.isFinite(actual) && actual > 0) {
        excluidos.push(actual);
    }
    return [...new Set(excluidos)];
}

function _Alternar_Estado_Vacio_Relacionados() {
    const $ = window.jQuery || jQuery;
    const $contenedor = $('#contenedor-productos-relacionados');
    if (!$contenedor.length) return;

    const tieneChips = $contenedor.find('.chip-producto-relacionado').length > 0;
    $contenedor.find('.js-empty-relacionados').toggleClass('d-none', tieneChips);
}

function _Actualizar_Exclusiones_Buscador_Relacionados() {
    const idsExcluir = _Calcular_Ids_A_Excluir();
    if (window.BuscadorProductosService && typeof window.BuscadorProductosService.obtener === 'function') {
        const instancia = window.BuscadorProductosService.obtener('#input-buscar-producto-relacionado');
        if (instancia && typeof instancia.setExcluirIds === 'function') {
            instancia.setExcluirIds(idsExcluir);
        }
    }
    return idsExcluir;
}

function _Sincronizar_Productos_Relacionados_Estado() {
    const $ = window.jQuery || jQuery;
    const $contenedor = $('#contenedor-productos-relacionados');
    if (!$contenedor.length) return [];

    const vistos = new Set();
    const relacionados = [];

    $contenedor.find('.chip-producto-relacionado').each(function () {
        const $chip = $(this);
        const rawData = $chip.data('producto');
        const item = (rawData && typeof rawData === 'object')
            ? rawData
            : {
                id: $chip.attr('data-id') || '',
                nombre: String($chip.attr('data-nombre') || '').trim(),
                codigo: String($chip.attr('data-codigo') || '').trim(),
                sku: String($chip.attr('data-sku') || '').trim(),
                precio: Number($chip.attr('data-precio') || 0) || 0,
                imagen: String($chip.attr('data-imagen') || '').trim()
            };

        const clave = _Obtener_Clave_Producto_Relacionado(item);
        if (!clave || vistos.has(clave)) return;
        vistos.add(clave);
        relacionados.push(item);
    });

    const clonar = (val) =>
        typeof Clonar_JSON_Seguro === 'function'
            ? Clonar_JSON_Seguro(val, [])
            : JSON.parse(JSON.stringify(val ?? []));

    window._estadoBorradorPayload = window._estadoBorradorPayload || {};
    window._estadoBorradorPayload.relacionados = clonar(relacionados);

    if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
        window._estadoBorradorJSON.relacionados = clonar(relacionados);
    }

    if (window.datos && typeof window.datos === 'object') {
        window.datos.relacionados = clonar(relacionados);
    }

    _Alternar_Estado_Vacio_Relacionados();
    _Actualizar_Exclusiones_Buscador_Relacionados();

    return relacionados;
}

function _Inyectar_Estilos_Chips_Relacionados() {
    const $ = window.jQuery || jQuery;
    if ($('#estilos-chips-productos-relacionados').length) return;

    $('head').append(`
        <style id="estilos-chips-productos-relacionados">
            #contenedor-productos-relacionados {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .chip-producto-relacionado {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 9px 12px;
                border-radius: 10px;
                background: linear-gradient(135deg, #ffffff 0%, #f8faff 100%);
                border: 1px solid #dbe4f3;
                box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
                width: 100%;
                box-sizing: border-box;
                transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
                animation: chipRelacionadoIn 0.18s ease-out;
            }
            .chip-producto-relacionado:hover {
                border-color: #93c5fd;
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.09);
            }
            .chip-rel-main {
                display: flex;
                align-items: center;
                gap: 10px;
                min-width: 0;
                flex: 1;
            }
            .chip-rel-thumb-wrap {
                width: 38px;
                height: 38px;
                border-radius: 8px;
                overflow: hidden;
                flex-shrink: 0;
                background: #f1f5f9;
                border: 1px solid #e2e8f0;
            }
            .chip-rel-thumb-wrap img {
                width: 80%;
                height: 80%;
                object-fit: cover;
                display: block;
            }
            .chip-rel-info {
                display: flex;
                flex-direction: column;
                gap: 3px;
                min-width: 0;
                line-height: 1.2;
            }
            .chip-rel-titulo {
                font-size: 13px;
                font-weight: 700;
                color: #0f172a;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .chip-rel-meta {
                display: flex;
                align-items: center;
                gap: 6px;
                flex-wrap: wrap;
            }
            .chip-rel-badge {
                font-size: 10.5px;
                font-weight: 700;
                padding: 1.5px 7px;
                border-radius: 999px;
                background: #eff6ff;
                color: #1d4ed8;
                border: 1px solid #bfdbfe;
            }
            .chip-rel-precio {
                font-size: 11.5px;
                font-weight: 700;
                color: #047857;
                background: #ecfdf5;
                border: 1px solid #a7f3d0;
                padding: 1.5px 8px;
                border-radius: 999px;
            }
            .btn-quitar-producto-relacionado {
                width: 28px;
                height: 28px;
                border-radius: 8px;
                border: 1px solid #e2e8f0;
                background: #f8fafc;
                color: #64748b;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                flex-shrink: 0;
                transition: all 0.15s ease;
            }
            .btn-quitar-producto-relacionado:hover {
                background: #fee2e2;
                border-color: #fca5a5;
                color: #dc2626;
            }
            @keyframes chipRelacionadoIn {
                from {
                    opacity: 0;
                    transform: translateY(4px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
        </style>
    `);
}

function Agregar_Chip_Producto_Relacionado(producto, opciones = {}) {
    const $ = window.jQuery || jQuery;
    const { sincronizarEstado = true, silencioso = false } = opciones || {};

    if (!producto || typeof producto !== 'object') return false;

    const $contenedor = $('#contenedor-productos-relacionados');
    if (!$contenedor.length) return false;

    _Inyectar_Estilos_Chips_Relacionados();

    const idProd = String(producto.id ?? producto.ID ?? producto.producto_id ?? '').trim();
    const nombre = String(producto.nombre ?? producto.Nombre ?? '').trim();
    const codigo = String(producto.codigo ?? producto.Codigo ?? '').trim();
    const sku = String(producto.sku ?? producto.SKU ?? '').trim();
    const imgSrc = String(producto.imagen ?? producto.imagen_principal ?? producto.url_imagen ?? '../../icons/Pixel_Perfect/caja.png').trim() || '../../icons/Pixel_Perfect/caja.png';
    const precioRaw = producto.precio ?? producto.precio_base ?? producto.precio_final;
    const precioNum = Number(precioRaw);
    const precioTexto = precioRaw !== undefined && precioRaw !== null && precioRaw !== '' && Number.isFinite(precioNum)
        ? `$${precioNum.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '';

    if (!idProd && !nombre) return false;

    const escapar = (v) => String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const idEsc = idProd.replace(/"/g, '\\"');
    const yaExisteEnDom = idProd && $contenedor.find(`.chip-producto-relacionado[data-id="${idEsc}"]`).length > 0;
    const idsYaRelacionados = _Obtener_Ids_Relacionados_Actuales().map(String);

    if (yaExisteEnDom || (idProd && idsYaRelacionados.includes(idProd) && sincronizarEstado)) {
        if (!silencioso && !window._hidratandoRelacionados && typeof MostrarAlerta === 'function') {
            MostrarAlerta('Este producto ya está vinculado.', 200, false);
        }
        return false;
    }

    const etiquetaCodigo = codigo ? `CÓD ${codigo}` : (sku ? `SKU ${sku}` : '');

    const $chip = $(`
        <div class="chip-producto-relacionado"
             data-id="${escapar(idProd)}"
             data-nombre="${escapar(nombre)}"
             data-codigo="${escapar(codigo)}"
             data-sku="${escapar(sku)}"
             data-precio="${Number.isFinite(precioNum) ? precioNum : 0}"
             data-imagen="${escapar(imgSrc)}">
            <div class="chip-rel-main">
                <div class="chip-rel-thumb-wrap flex justify-center items-center">
                    <img src="${escapar(imgSrc)}" alt="${escapar(nombre)}">
                </div>
                <div class="chip-rel-info">
                    <span class="chip-rel-titulo" title="${escapar(nombre)}">${escapar(nombre || idProd)}</span>
                    <div class="chip-rel-meta">
                        ${etiquetaCodigo ? `<span class="chip-rel-badge">${escapar(etiquetaCodigo)}</span>` : ''}
                        ${precioTexto ? `<span class="chip-rel-precio">${escapar(precioTexto)}</span>` : ''}
                    </div>
                </div>
            </div>
            <button type="button" class="btn-quitar-producto-relacionado" title="Quitar producto">
                <i class="ph ph-x"></i>
            </button>
        </div>
    `);

    const productoNormalizado = {
        ...producto,
        id: idProd || producto.id,
        nombre: nombre || producto.nombre,
        codigo: codigo || producto.codigo,
        sku: sku || producto.sku,
        imagen: imgSrc,
        precio: Number.isFinite(precioNum) ? precioNum : (producto.precio ?? 0)
    };

    $chip.data('producto', productoNormalizado);
    $contenedor.append($chip);

    $('#form-productos-relacionados .error-produ-msg').hide().text('');

    if (sincronizarEstado) {
        _Sincronizar_Productos_Relacionados_Estado();
    } else {
        _Alternar_Estado_Vacio_Relacionados();
        _Actualizar_Exclusiones_Buscador_Relacionados();
    }

    return true;
}

function Llenar_Productos_Relacionados(borrador = window.borradorProducto) {
    const $ = window.jQuery || jQuery;
    const $seccion = $('#form-productos-relacionados');
    const $contenedor = $('#contenedor-productos-relacionados');

    if (!$contenedor.length || window._hidratandoRelacionados) {
        return false;
    }

    window._hidratandoRelacionados = true;

    try {
        const clonar = (val, respaldo) =>
            typeof Clonar_JSON_Seguro === 'function'
                ? Clonar_JSON_Seguro(val, respaldo)
                : JSON.parse(JSON.stringify(val ?? respaldo));

        const limpiar = (obj) => {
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
        };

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

        const combinado = {
            ...limpiar(typeof datosSrv === 'object' && datosSrv !== null ? datosSrv : {}),
            ...limpiar(typeof window.datos === 'object' && window.datos !== null ? window.datos : {}),
            ...limpiar(typeof window._estadoBorradorPayload === 'object' && window._estadoBorradorPayload !== null ? window._estadoBorradorPayload : {}),
            ...limpiar(typeof window._estadoBorradorJSON === 'object' && window._estadoBorradorJSON !== null ? window._estadoBorradorJSON : {}),
            ...limpiar(typeof registroMemoria?.datos === 'object' && registroMemoria?.datos !== null ? registroMemoria.datos : {}),
            ...limpiar(typeof localJson?.datos === 'object' && localJson?.datos !== null ? localJson.datos : {})
        };

        const rawRelacionados = combinado?.relacionados
            ?? window._estadoBorradorJSON?.relacionados
            ?? window._estadoBorradorPayload?.relacionados
            ?? window.datos?.relacionados
            ?? datosSrv?.relacionados
            ?? null;

        const listaRaw = Array.isArray(rawRelacionados)
            ? rawRelacionados
            : (Array.isArray(rawRelacionados?.items) ? rawRelacionados.items : []);

        const clavesVistas = new Set();
        const listaGuardada = [];
        listaRaw.forEach((item) => {
            const clave = _Obtener_Clave_Producto_Relacionado(item);
            if (!clave || clavesVistas.has(clave)) return;
            clavesVistas.add(clave);
            listaGuardada.push(item);
        });

        _Inyectar_Estilos_Chips_Relacionados();
        $contenedor.find('.chip-producto-relacionado').remove();

        const relacionadosClonados = clonar(listaGuardada, []);

        window._estadoBorradorPayload = window._estadoBorradorPayload || {};
        window._estadoBorradorPayload.relacionados = clonar(relacionadosClonados, []);

        if (window._estadoBorradorJSON && typeof window._estadoBorradorJSON === 'object') {
            window._estadoBorradorJSON.relacionados = clonar(relacionadosClonados, []);
        }

        if (window.datos && typeof window.datos === 'object') {
            window.datos.relacionados = clonar(relacionadosClonados, []);
        }

        relacionadosClonados.forEach((prod) => {
            if (!prod || typeof prod !== 'object') return;
            Agregar_Chip_Producto_Relacionado(prod, {
                sincronizarEstado: false,
                silencioso: true
            });
        });

        _Alternar_Estado_Vacio_Relacionados();
        _Actualizar_Exclusiones_Buscador_Relacionados();

        if ($seccion.length) {
            $seccion.find('.is-invalid, .input-error').removeClass('is-invalid input-error');
            $seccion.find('.error-produ-msg').hide().text('');
        }

        return relacionadosClonados.length > 0;
    } finally {
        window._hidratandoRelacionados = false;
    }
}

function Eventos_Pagina_Relacionados() {
    const $ = window.jQuery || jQuery;
    _Inyectar_Estilos_Chips_Relacionados();
    _Alternar_Estado_Vacio_Relacionados();

    $(document)
        .off('click.prodRelacionadosQuitar')
        .on('click.prodRelacionadosQuitar', '#contenedor-productos-relacionados .btn-quitar-producto-relacionado', function (e) {
            e.preventDefault();
            e.stopPropagation();
            $(this).closest('.chip-producto-relacionado').remove();
            _Sincronizar_Productos_Relacionados_Estado();
        });

    $(document)
        .off('click.prodRelacionadosVincularBtn')
        .on('click.prodRelacionadosVincularBtn', '#btn-agregar-producto-relacionado', function (e) {
            e.preventDefault();
            const $input = $('#input-buscar-producto-relacionado');
            const seleccionado = $input.data('producto-seleccionado');
            if (seleccionado && typeof seleccionado === 'object') {
                Agregar_Chip_Producto_Relacionado(seleccionado, { sincronizarEstado: true });
                $input.val('').removeAttr('data-id').removeData('producto-seleccionado').data('menu-opcion-seleccionado', false);
            }
        });

    if (window.BuscadorProductosService && typeof window.BuscadorProductosService.vincular === 'function') {
        window.BuscadorProductosService.vincular({
            selector: '#input-buscar-producto-relacionado',
            url: '../../../src/controllers/php/controllers/productos.php',
            campos: ['id', 'codigo', 'sku', 'nombre', 'imagen', 'precio'],
            limpiarAlSeleccionar: true,
            excluirIds: _Calcular_Ids_A_Excluir(),
            getExcluirIds: () => _Calcular_Ids_A_Excluir(),
            onResultados: (items, $input) => {
                if (!items.length) {
                    const q = String($input.val() || '').trim().toLowerCase();
                    const relacionados = _Sincronizar_Productos_Relacionados_Estado();
                    const yaExiste = relacionados.some((p) => {
                        const nom = String(p?.nombre ?? '').trim().toLowerCase();
                        const cod = String(p?.codigo ?? '').trim().toLowerCase();
                        const sku = String(p?.sku ?? '').trim().toLowerCase();
                        return q !== '' && (nom === q || cod === q || sku === q);
                    });

                    if (yaExiste && window.MenuOpcionesController && typeof window.MenuOpcionesController.cerrar === 'function') {
                        window.MenuOpcionesController.cerrar();
                    }
                }
            },
            onSelect: (producto) => {
                Agregar_Chip_Producto_Relacionado(producto, { sincronizarEstado: true });
            }
        });
    }

    _Actualizar_Exclusiones_Buscador_Relacionados();
}