/* =============================================
    SERVICIO: BUSCADOR DE PRODUCTOS (Independiente)
============================================= */
window.BuscadorProductosService = (function ($) {
    const instancias = new Map();

    const CAMPOS_DEFECTO = ['id', 'codigo', 'sku', 'nombre', 'imagen', 'precio'];

    const escapar = (v) => String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const escaparRegex = (s) => String(s ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const inyectarEstilos = () => {
        if ($('#estilos-buscador-productos-servicio').length) return;
        $('head').append(`
            <style id="estilos-buscador-productos-servicio">
                .bps-item {
                    display: flex;
                    align-items: center;
                    padding: 10px 12px;
                    gap: 12px;
                    border-bottom: 1px solid #f1f5f9;
                    background: #ffffff;
                    transition: background-color 0.14s ease, transform 0.14s ease;
                }
                .bps-item:last-child {
                    border-bottom: none;
                }
                .bps-item:hover {
                    background: linear-gradient(90deg, #eff6ff 0%, #f8fafc 100%);
                }
                .bps-thumb {
                    width: 44px;
                    height: 44px;
                    flex-shrink: 0;
                    border-radius: 10px;
                    overflow: hidden;
                    border: 1px solid #e2e8f0;
                    background: #f8fafc;
                    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
                }
                .bps-thumb img {
                    width: 80%;
                    height: 80%;
                    object-fit: cover;
                    display: block;
                }
                .bps-info {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .bps-titulo {
                    font-weight: 700;
                    font-size: 13.5px;
                    color: #0f172a;
                    line-height: 1.25;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .bps-highlight {
                    background: linear-gradient(180deg, transparent 55%, #fef08a 55%);
                    font-weight: 800;
                    color: #0f172a;
                    padding: 0 1px;
                    border-radius: 2px;
                }
                .bps-badges {
                    display: flex;
                    gap: 5px;
                    flex-wrap: wrap;
                    align-items: center;
                }
                .bps-badge {
                    font-size: 10.5px;
                    padding: 1.5px 7px;
                    border-radius: 999px;
                    font-weight: 700;
                    letter-spacing: 0.01em;
                    line-height: 1.3;
                }
                .bps-badge-cod { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
                .bps-badge-sku { background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
                .bps-badge-pres { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
                .bps-badge-marca { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
                .bps-badge-cat { background: #faf5ff; color: #7e22ce; border: 1px solid #e9d5ff; }
                .bps-precio {
                    font-size: 12.5px;
                    font-weight: 800;
                    color: #047857;
                    background: #ecfdf5;
                    border: 1px solid #a7f3d0;
                    padding: 3px 8px;
                    border-radius: 8px;
                    white-space: nowrap;
                    flex-shrink: 0;
                }
                .bps-vacio {
                    padding: 16px 18px;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    background: #fafbfc;
                    color: #475569;
                    cursor: default;
                    user-select: none;
                }
                .bps-vacio-icono {
                    width: 34px;
                    height: 34px;
                    border-radius: 10px;
                    background: #f1f5f9;
                    border: 1px solid #e2e8f0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 15px;
                    font-weight: 700;
                    color: #64748b;
                    flex-shrink: 0;
                }
                .bps-vacio-texto {
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    min-width: 0;
                }
                .bps-vacio-titulo {
                    font-size: 13px;
                    font-weight: 700;
                    color: #1e293b;
                }
                .bps-vacio-sub {
                    font-size: 11.5px;
                    color: #64748b;
                }
                .bps-oculto {
                    display: none !important;
                }
            </style>
        `);
    };

    const resaltarTexto = (texto, busqueda) => {
        const str = escapar(texto);
        const q = String(busqueda || '').trim();
        if (!q) return str;
        return str.replace(
            new RegExp(`(${escaparRegex(q)})`, 'gi'),
            '<span class="bps-highlight">$1</span>'
        );
    };

    const normalizarCampos = (campos) => {
        if (Array.isArray(campos) && campos.length) {
            return campos.map((c) => String(c).trim()).filter(Boolean);
        }
        if (typeof campos === 'string' && campos.trim()) {
            return campos.split(',').map((c) => c.trim()).filter(Boolean);
        }
        return [...CAMPOS_DEFECTO];
    };

    const resolverImagen = (prod, fallbackImg) => {
        const raw = prod.imagen ?? prod.imagen_principal ?? prod.url_imagen ?? '';
        const limp = String(raw || '').trim();
        return limp || fallbackImg;
    };

    const obtenerIdsExcluidos = (cfg) => {
        const base = Array.isArray(cfg.excluirIds)
            ? cfg.excluirIds
            : (typeof cfg.getExcluirIds === 'function' ? cfg.getExcluirIds() : []);
        return [...new Set(
            (Array.isArray(base) ? base : [])
                .map((v) => String(v ?? '').trim())
                .filter(Boolean)
        )];
    };

    const filtrarProductosOcultos = (items, cfg) => {
        const lista = Array.isArray(items) ? items : [];
        const idsExcluidos = new Set(obtenerIdsExcluidos(cfg));
        const excluidosExtra = Array.isArray(cfg.excluirProductos)
            ? cfg.excluirProductos
            : (typeof cfg.getExcluirProductos === 'function' ? cfg.getExcluirProductos() : []);
        const filtroFn = typeof cfg.filtrarProducto === 'function'
            ? cfg.filtrarProducto
            : (typeof cfg.filtroResultados === 'function' ? cfg.filtroResultados : null);

        return lista.filter((prod) => {
            if (!prod || typeof prod !== 'object') return false;

            const idStr = String(prod.id ?? prod.ID ?? prod.producto_id ?? '').trim();
            if (idStr && idsExcluidos.has(idStr)) return false;

            if (Array.isArray(excluidosExtra) && excluidosExtra.some((ex) => {
                if (ex === null || ex === undefined) return false;
                if (typeof ex === 'object') {
                    const exId = String(ex.id ?? ex.ID ?? ex.producto_id ?? '').trim();
                    const exCod = String(ex.codigo ?? ex.Codigo ?? '').trim();
                    const exSku = String(ex.sku ?? ex.SKU ?? '').trim();
                    if (exId && idStr === exId) return true;
                    if (exCod && String(prod.codigo ?? prod.Codigo ?? '').trim() === exCod) return true;
                    if (exSku && String(prod.sku ?? prod.SKU ?? '').trim() === exSku) return true;
                    return false;
                }
                const exStr = String(ex).trim();
                return exStr !== '' && (
                    exStr === idStr ||
                    exStr === String(prod.codigo ?? prod.Codigo ?? '').trim() ||
                    exStr === String(prod.sku ?? prod.SKU ?? '').trim()
                );
            })) {
                return false;
            }

            if (filtroFn && filtroFn(prod) === false) {
                return false;
            }

            return true;
        });
    };

    const construirOpcionSinResultados = (termino, mensajeVacio = 'No hay resultados') => {
        const q = String(termino || '').trim();
        const html = `
            <div class="bps-vacio buscador-sin-resultados">
                <div class="bps-vacio-icono">?</div>
                <div class="bps-vacio-texto">
                    <span class="bps-vacio-titulo">
                        ${escapar(mensajeVacio)}${q ? ` para "${escapar(q)}"` : ''}
                    </span>
                    <span class="bps-vacio-sub">
                        Verifica la ortografía o intenta con otro código, SKU o nombre.
                    </span>
                </div>
            </div>
        `;

        return {
            texto: html,
            disabled: true,
            onClick: (e) => {
                if (e && typeof e.preventDefault === 'function') e.preventDefault();
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            }
        };
    };

    const consultar = async (cfg, termino = '', camposOverride = null) => {
        const q = String(termino ?? '').trim();
        const campos = normalizarCampos(camposOverride || cfg.campos);
        const excluirIds = obtenerIdsExcluidos(cfg);

        const payload = {
            accion: cfg.accion || 'buscar_productos_servicio',
            q,
            campos,
            limite: cfg.limite ?? 15,
            excluir_ids: excluirIds,
            ...(cfg.extraParams && typeof cfg.extraParams === 'object' ? cfg.extraParams : {})
        };

        let rawItems = [];
        if (typeof window.AjaxService !== 'undefined' && typeof window.AjaxService.enviar === 'function') {
            const res = await window.AjaxService.enviar(cfg.url, payload, false);
            rawItems = Array.isArray(res?.items) ? res.items : (Array.isArray(res?.data) ? res.data : []);
        } else {
            const resp = await $.ajax({
                url: cfg.url,
                method: 'POST',
                data: payload,
                dataType: 'json'
            });
            rawItems = Array.isArray(resp?.items) ? resp.items : (Array.isArray(resp?.data) ? resp.data : []);
        }

        return filtrarProductosOcultos(rawItems, cfg);
    };

    const construirOpcionMenu = (prod, cfg, termino) => {
        const campos = cfg.campos;
        const tiene = (c) => campos.includes(c);

        const idProd = prod.id ?? prod.ID ?? '';
        const nombre = prod.nombre ?? prod.Nombre ?? '';
        const codigo = prod.codigo ?? prod.Codigo ?? '';
        const sku = prod.sku ?? prod.SKU ?? '';
        const marca = prod.marca ?? prod.marca_nombre ?? prod.Marca ?? '';
        const categoria = prod.categoria ?? prod.categoria_nombre ?? prod.Categoria ?? '';
        const presentacion = prod.presentacion ?? prod.presentacion_base ?? '';
        const imgSrc = resolverImagen(prod, cfg.imagenPorDefecto);

        const precioRaw = prod.precio ?? prod.precio_base ?? prod.precio_final;
        const precioNum = Number(precioRaw);
        const precioTexto = precioRaw !== undefined && precioRaw !== null && precioRaw !== '' && Number.isFinite(precioNum)
            ? `${cfg.simboloMoneda}${precioNum.toLocaleString(cfg.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : '';

        const badges = [];
        if (tiene('codigo') && codigo) {
            badges.push(`<span class="bps-badge bps-badge-cod">Cód: ${resaltarTexto(codigo, termino)}</span>`);
        }
        if (tiene('sku') && sku) {
            badges.push(`<span class="bps-badge bps-badge-sku">SKU: ${resaltarTexto(sku, termino)}</span>`);
        }
        if (tiene('presentacion') && presentacion) {
            badges.push(`<span class="bps-badge bps-badge-pres">${escapar(presentacion)}</span>`);
        }
        if (tiene('marca') && marca) {
            badges.push(`<span class="bps-badge bps-badge-marca">${escapar(marca)}</span>`);
        }
        if (tiene('categoria') && categoria) {
            badges.push(`<span class="bps-badge bps-badge-cat">${escapar(categoria)}</span>`);
        }

        const html = `
            <div class="bps-item">
                ${tiene('imagen') ? `
                <div class="bps-thumb flex justify-center items-center">
                    <img src="${escapar(imgSrc)}" alt="${escapar(nombre)}" >
                </div>` : ''}
                <div class="bps-info">
                    ${tiene('nombre') ? `
                    <span class="bps-titulo">
                        ${resaltarTexto(nombre, termino)}
                    </span>` : ''}
                    ${badges.length ? `<div class="bps-badges">${badges.join('')}</div>` : ''}
                </div>
                ${tiene('precio') && precioTexto ? `
                <span class="bps-precio">${escapar(precioTexto)}</span>` : ''}
            </div>
        `;

        return {
            texto: html,
            onClick: () => {
                const $input = $(cfg.selector);
                const textoInput = cfg.campoInput === 'codigo'
                    ? codigo
                    : (cfg.campoInput === 'sku' ? sku : nombre);

                $input
                    .val(textoInput || nombre)
                    .attr('data-id', idProd)
                    .data('producto-seleccionado', prod)
                    .data('menu-opcion-seleccionado', true)
                    .trigger('change');

                if (typeof cfg.onSelect === 'function') {
                    cfg.onSelect(prod, $input);
                }

                if (cfg.limpiarAlSeleccionar) {
                    $input.val('').removeAttr('data-id').data('menu-opcion-seleccionado', false);
                }
            }
        };
    };

    const aplicarVisibilidadBuscador = (selector, ocultar) => {
        const $el = $(selector);
        if (!$el.length) return;
        const $wrapper = $el.closest('.bps-wrapper, .input-group, .form-group, .campo-buscador').length
            ? $el.closest('.bps-wrapper, .input-group, .form-group, .campo-buscador')
            : $el;
        $wrapper.toggleClass('bps-oculto', Boolean(ocultar));
        if (ocultar && window.MenuOpcionesController && typeof window.MenuOpcionesController.cerrar === 'function') {
            window.MenuOpcionesController.cerrar();
        }
    };

    const vincular = (opciones = {}) => {
        inyectarEstilos();

        const cfg = $.extend({
            selector: '',
            url: '',
            campos: [...CAMPOS_DEFECTO],
            campoInput: 'nombre',
            minChars: 2,
            debounceMs: 200,
            limite: 15,
            excluirIds: [],
            getExcluirIds: null,
            excluirProductos: [],
            getExcluirProductos: null,
            filtrarProducto: null,
            filtroResultados: null,
            ocultar: false,
            extraParams: null,
            simboloMoneda: '$',
            locale: 'es-MX',
            imagenPorDefecto: '../../icons/Pixel_Perfect/caja.png',
            mensajeSinResultados: 'No hay resultados',
            limpiarAlSeleccionar: false,
            onSelect: null,
            onResultados: null
        }, opciones);

        cfg.campos = normalizarCampos(cfg.campos);

        if (!cfg.selector || !cfg.url) {
            console.warn('BuscadorProductosService: se requiere "selector" y "url".');
            return null;
        }

        aplicarVisibilidadBuscador(cfg.selector, cfg.ocultar);

        const ns = '.buscadorProd_' + cfg.selector.replace(/[^a-zA-Z0-9_-]/g, '_');
        let timer = null;
        let ultimosResultados = [];

        $(document).off(ns);

        $(document).on(`input${ns}`, cfg.selector, function () {
            const $input = $(this);
            $input.removeAttr('data-id').removeData('producto-seleccionado').data('menu-opcion-seleccionado', false);
        });

        $(document).on(`keyup${ns}`, cfg.selector, function (e) {
            if (cfg.ocultar) return;
            if (['Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.key)) return;

            const $input = $(this);
            if ($input.data('bloquearReaperturaMenu') || $input.data('menu-opcion-seleccionado')) return;

            const texto = String($input.val() || '').trim();
            if (texto.length < cfg.minChars) {
                clearTimeout(timer);
                if (window.MenuOpcionesController && typeof window.MenuOpcionesController.cerrar === 'function') {
                    window.MenuOpcionesController.cerrar();
                }
                return;
            }

            clearTimeout(timer);
            const elInput = this;

            timer = setTimeout(async () => {
                if (cfg.ocultar) return;
                try {
                    const items = await consultar(cfg, texto, cfg.campos);
                    ultimosResultados = items;

                    if (typeof cfg.onResultados === 'function') {
                        cfg.onResultados(items, $input);
                    }

                    if (window.MenuOpcionesController && typeof window.MenuOpcionesController.abrir === 'function') {
                        const menuOpciones = items.length
                            ? items.map((prod) => construirOpcionMenu(prod, cfg, texto))
                            : [construirOpcionSinResultados(texto, cfg.mensajeSinResultados)];

                        window.MenuOpcionesController.abrir(elInput, menuOpciones);

                        if (!items.length) {
                            setTimeout(() => {
                                $('.buscador-sin-resultados')
                                    .closest('li, .menu-opcion, .opcion-menu, [role="option"]')
                                    .css({ 'pointer-events': 'none', 'background': '#fafbfc' });
                            }, 0);
                        }
                    }
                } catch (err) {
                    console.error('BuscadorProductosService error:', err);
                }
            }, cfg.debounceMs);
        });

        const instancia = {
            config: cfg,
            buscar: (q, camposOverride = null) => consultar(cfg, q, camposOverride),
            setCampos: (nuevosCampos) => {
                cfg.campos = normalizarCampos(nuevosCampos);
            },
            setExcluirIds: (ids = []) => {
                cfg.excluirIds = Array.isArray(ids) ? ids : [];
            },
            setExcluirProductos: (productos = []) => {
                cfg.excluirProductos = Array.isArray(productos) ? productos : [];
            },
            setFiltroProducto: (fn = null) => {
                cfg.filtrarProducto = typeof fn === 'function' ? fn : null;
            },
            setOcultar: (estado = true) => {
                cfg.ocultar = Boolean(estado);
                aplicarVisibilidadBuscador(cfg.selector, cfg.ocultar);
            },
            getUltimosResultados: () => ultimosResultados,
            destruir: () => {
                clearTimeout(timer);
                $(document).off(ns);
                instancias.delete(cfg.selector);
            }
        };

        instancias.set(cfg.selector, instancia);
        return instancia;
    };

    return {
        vincular,
        buscar: (url, termino, campos = null, extra = {}) => consultar({ url, campos: campos || CAMPOS_DEFECTO, ...extra }, termino, campos),
        obtener: (selector) => instancias.get(selector) || null
    };
})(jQuery);