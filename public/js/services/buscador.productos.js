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

    const resaltarTexto = (texto, busqueda) => {
        const str = escapar(texto);
        const q = String(busqueda || '').trim();
        if (!q) return str;
        return str.replace(
            new RegExp(`(${escaparRegex(q)})`, 'gi'),
            '<span style="background-color: #fef08a; font-weight: 700; border-radius: 2px; padding: 0 1px;">$1</span>'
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
        return [...new Set(base.map(Number).filter((n) => Number.isFinite(n) && n > 0))];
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

        if (typeof window.AjaxService !== 'undefined' && typeof window.AjaxService.enviar === 'function') {
            const res = await window.AjaxService.enviar(cfg.url, payload, false);
            return Array.isArray(res?.items) ? res.items : (Array.isArray(res?.data) ? res.data : []);
        }

        const resp = await $.ajax({
            url: cfg.url,
            method: 'POST',
            data: payload,
            dataType: 'json'
        });
        return Array.isArray(resp?.items) ? resp.items : (Array.isArray(resp?.data) ? resp.data : []);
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
            badges.push(`<span style="font-size:11px;background:#eff6ff;color:#1d4ed8;padding:1px 7px;border-radius:6px;font-weight:600;">Cód: ${resaltarTexto(codigo, termino)}</span>`);
        }
        if (tiene('sku') && sku) {
            badges.push(`<span style="font-size:11px;background:#f1f5f9;color:#475569;padding:1px 7px;border-radius:6px;font-weight:600;">SKU: ${resaltarTexto(sku, termino)}</span>`);
        }
        if (tiene('presentacion') && presentacion) {
            badges.push(`<span style="font-size:11px;background:#f0fdf4;color:#15803d;padding:1px 7px;border-radius:6px;font-weight:600;">${escapar(presentacion)}</span>`);
        }
        if (tiene('marca') && marca) {
            badges.push(`<span style="font-size:11px;background:#fef3c7;color:#92400e;padding:1px 7px;border-radius:6px;font-weight:600;">${escapar(marca)}</span>`);
        }
        if (tiene('categoria') && categoria) {
            badges.push(`<span style="font-size:11px;background:#f3e8ff;color:#6b21a8;padding:1px 7px;border-radius:6px;font-weight:600;">${escapar(categoria)}</span>`);
        }

        const html = `
            <div style="display:flex;align-items:center;padding:8px 10px;gap:12px;border-bottom:1px solid #f1f5f9;">
                ${tiene('imagen') ? `
                <div style="width:42px;height:42px;flex-shrink:0;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;background:#f8fafc;">
                    <img src="${escapar(imgSrc)}" alt="" style="width:100%;height:100%;object-fit:cover;">
                </div>` : ''}
                <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;">
                    ${tiene('nombre') ? `
                    <span style="font-weight:700;font-size:13px;color:#0f172a;line-height:1.25;">
                        ${resaltarTexto(nombre, termino)}
                    </span>` : ''}
                    ${badges.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">${badges.join('')}</div>` : ''}
                </div>
                ${tiene('precio') && precioTexto ? `
                <span style="font-size:12px;font-weight:700;color:#0f172a;white-space:nowrap;">${escapar(precioTexto)}</span>` : ''}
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

    const vincular = (opciones = {}) => {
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
            extraParams: null,
            simboloMoneda: '$',
            locale: 'es-MX',
            imagenPorDefecto: 'assets/images/ui/caja.png',
            limpiarAlSeleccionar: false,
            onSelect: null,
            onResultados: null
        }, opciones);

        cfg.campos = normalizarCampos(cfg.campos);

        if (!cfg.selector || !cfg.url) {
            console.warn('BuscadorProductosService: se requiere "selector" y "url".');
            return null;
        }

        const ns = '.buscadorProd_' + cfg.selector.replace(/[^a-zA-Z0-9_-]/g, '_');
        let timer = null;
        let ultimosResultados = [];

        $(document).off(ns);

        $(document).on(`input${ns}`, cfg.selector, function () {
            const $input = $(this);
            $input.removeAttr('data-id').removeData('producto-seleccionado').data('menu-opcion-seleccionado', false);
        });

        $(document).on(`keyup${ns}`, cfg.selector, function (e) {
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
                try {
                    const items = await consultar(cfg, texto, cfg.campos);
                    ultimosResultados = items;

                    if (typeof cfg.onResultados === 'function') {
                        cfg.onResultados(items, $input);
                    }

                    if (!items.length) {
                        if (window.MenuOpcionesController && typeof window.MenuOpcionesController.cerrar === 'function') {
                            window.MenuOpcionesController.cerrar();
                        }
                        return;
                    }

                    if (window.MenuOpcionesController && typeof window.MenuOpcionesController.abrir === 'function') {
                        const menuOpciones = items.map((prod) => construirOpcionMenu(prod, cfg, texto));
                        window.MenuOpcionesController.abrir(elInput, menuOpciones);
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