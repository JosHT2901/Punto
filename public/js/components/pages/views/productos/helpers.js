/* =========================================================
   COLUMNAS BASE COMPARTIDAS PARA TABLA
========================================================= */
function ObtenerColumnaSeleccionProducto() {
    return {
        label: '',
        field: 'ID',
        width: '40px',
        align: 'center',
        render: (_val, row) => `
            <input type="checkbox" class="check-item no-row-select checkbox-round" value="${row.ID}" data-id="${row.ID}">
        `
    };
}

function ObtenerColumnaProductoBase() {
    return {
        label: 'Producto',
        field: 'Nombre',
        render: (val, row) => {
            const imgSrc = row.Imagen_Portada ? String(row.Imagen_Portada) : '';
            const imgHtml = imgSrc
                ? `<img src="${imgSrc}" alt="${val || ''}" style="width:36px;height:36px;object-fit:cover;border-radius:6px;flex-shrink:0;">`
                : `<div style="width:36px;height:36px;border-radius:6px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#64748b;"><i class="ph ph-package"></i></div>`;

            return `
                <div class="flex items-center gap-2">
                    ${imgHtml}
                    <div>
                        <div class="fw-semibold">${val || ''}</div>
                        <div class="text-muted" style="font-size:0.75rem;">${row.Codigo || ''}${row.SKU ? ` · ${row.SKU}` : ''}</div>
                    </div>
                </div>
            `;
        }
    };
}

function ObtenerColumnaAccionesProducto() {
    if (!(window.permiso_editar || window.permiso_eliminar)) return null;

    return {
        label: 'Acciones',
        field: 'ID',
        width: '80px',
        align: 'center',
        render: (_val, row) => `
            <button type="button" class="btn btn-sm btn-ghost no-row-select" onclick="AbrirMenuOpcionesProducto(event, ${row.ID}, this)" title="Opciones">
                <i class="ph ph-dots-three-vertical"></i>
            </button>
        `
    };
}

function FinalizarHeadersTabla(headers = []) {
    const colAcciones = ObtenerColumnaAccionesProducto();
    return colAcciones ? [...headers, colAcciones] : headers;
}

/* =========================================================
   ESTILOS Y HELPERS DE VISTA DETALLE
========================================================= */
function InyectarEstilosVistaDetalle() {
    if ($('#pts-detalle-styles').length) return;

    $('head').append(`
        <style id="pts-detalle-styles">
            #contenedor-tarjetas.pts-detalle-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
                gap: 16px;
                padding: 4px 2px 16px;
                align-items: start;
            }

            #contenedor-tarjetas.pts-detalle-grid .card-universal {
                background: #ffffff;
                border: 1px solid #dbe4ee;
                border-radius: 14px;
                padding: 16px;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
                transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }

            #contenedor-tarjetas.pts-detalle-grid .card-universal:hover {
                transform: translateY(-2px);
                border-color: #93c5fd;
                box-shadow: 0 10px 22px rgba(37, 99, 235, 0.08);
            }

            #contenedor-tarjetas.pts-detalle-grid .card-universal.seleccionada {
                border-color: #2563eb;
                background: linear-gradient(180deg, rgba(37, 99, 235, 0.04) 0%, #ffffff 100%);
                box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
            }

            .pts-attr-section {
                margin-top: 6px;
                padding-top: 12px;
                border-top: 1px dashed #e2e8f0;
                display: flex;
                flex-direction: column;
                gap: 8px;
            }

            .pts-attr-section-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-size: 0.6875rem;
                font-weight: 700;
                letter-spacing: 0.06em;
                color: #64748b;
            }

            .pts-attr-count {
                background: #eff6ff;
                color: #2563eb;
                border: 1px solid #bfdbfe;
                border-radius: 999px;
                padding: 1px 8px;
                font-size: 0.6875rem;
                font-weight: 700;
            }

            .pts-attr-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(135px, 1fr));
                gap: 8px;
            }

            .pts-attr-card {
                position: relative;
                display: flex;
                flex-direction: column;
                justify-content: center;
                gap: 3px;
                padding: 8px 10px 8px 12px;
                border-radius: 10px;
                background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%);
                border: 1px solid #e2e8f0;
                overflow: hidden;
                transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
            }

            .pts-attr-card::before {
                content: '';
                position: absolute;
                left: 0;
                top: 0;
                bottom: 0;
                width: 3px;
                background: linear-gradient(180deg, #3b82f6 0%, #2563eb 100%);
                border-radius: 3px 0 0 3px;
            }

            .pts-attr-card:hover {
                background: #ffffff;
                border-color: #93c5fd;
                transform: translateY(-1px);
            }

            .pts-attr-label {
                font-size: 0.65rem;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.04em;
                color: #64748b;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .pts-attr-value {
                font-size: 0.8125rem;
                font-weight: 700;
                color: #0f172a;
                line-height: 1.25;
                word-break: break-word;
            }

            .pts-attr-empty {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 9px 12px;
                border-radius: 10px;
                background: #f8fafc;
                border: 1px dashed #cbd5e1;
                font-size: 0.75rem;
                font-weight: 500;
                color: #64748b;
            }
        </style>
    `);
}

function ExtraerListaAtributosProducto(row) {
    if (!row || typeof row !== 'object') return [];

    if (Array.isArray(row.Atributos_Detalle) && row.Atributos_Detalle.length > 0) {
        return row.Atributos_Detalle.map((attr) => {
            if (typeof attr === 'string') {
                const partes = attr.split(':');
                if (partes.length > 1) {
                    return {
                        label: partes.shift().trim(),
                        value: partes.join(':').trim()
                    };
                }
                return { label: 'Atributo', value: attr.trim() };
            }

            if (attr && typeof attr === 'object') {
                const label = String(attr.nombre ?? attr.Nombre_Atributo ?? 'Atributo').trim();
                const value = String(
                    attr.valor ?? attr.Valor_Fmt ?? attr.Valor_Texto ?? attr.Valor_Numerico ?? ''
                ).trim();
                return { label, value };
            }

            return null;
        }).filter((item) => item && (item.label || item.value));
    }

    if (typeof row.Atributos_Fmt === 'string' && row.Atributos_Fmt.trim() !== '' && row.Atributos_Fmt.trim() !== 'Sin atributos') {
        return row.Atributos_Fmt
            .split('|')
            .map((texto) => {
                const limpio = texto.trim();
                if (!limpio) return null;
                const partes = limpio.split(':');
                if (partes.length > 1) {
                    return {
                        label: partes.shift().trim(),
                        value: partes.join(':').trim()
                    };
                }
                return { label: 'Atributo', value: limpio };
            })
            .filter(Boolean);
    }

    return [];
}

function ConstruirFichasAtributosHtml(row) {
    const atributos = ExtraerListaAtributosProducto(row);

    if (atributos.length === 0) {
        return `
            <div class="pts-attr-section">
                <div class="pts-attr-section-header">
                    <span>Especificaciones y atributos</span>
                    <span class="pts-attr-count">0</span>
                </div>
                <div class="pts-attr-empty">
                    <i class="ph ph-tag" style="font-size:0.95rem;color:#94a3b8;"></i>
                    <span>Sin atributos configurados</span>
                </div>
            </div>
        `;
    }

    const fichasHtml = atributos.map((attr) => `
        <div class="pts-attr-card" title="${attr.label}: ${attr.value || '—'}">
            <span class="pts-attr-label">${attr.label}</span>
            <span class="pts-attr-value">${attr.value || '—'}</span>
        </div>
    `).join('');

    return `
        <div class="pts-attr-section">
            <div class="pts-attr-section-header">
                <span>Especificaciones y atributos</span>
                <span class="pts-attr-count">${atributos.length} atributo${atributos.length>1?'s':''}</span>
            </div>
            <div class="pts-attr-grid">
                ${fichasHtml}
            </div>
        </div>
    `;
}