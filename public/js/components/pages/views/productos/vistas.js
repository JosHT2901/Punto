function ObtenerPermisoOpcionesProducto() {
    return Boolean(window.permiso_editar || window.permiso_eliminar);
}

function AsegurarEstilosTarjetasCompletas() {
    if ($('#pts-detalle-fullwidth-styles').length) return;

    $('head').append(`
        <style id="pts-detalle-fullwidth-styles">
            #contenedor-tarjetas .card-universal {
                width: 100% !important;
                max-width: 100% !important;
                background: #ffffff !important;
                border: 1px solid #e6e6e6 !important;
                border-radius: 6px !important;
                box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06) !important;
                transition: box-shadow 0.2s ease, border-color 0.2s ease !important;
            }
            #contenedor-tarjetas .card-universal:hover {
                box-shadow: 0 8px 16px rgba(0, 0, 0, 0.1) !important;
                border-color: #d9d9d9 !important;
            }
            #contenedor-tarjetas .js-panel-toggle {
                width: 100% !important;
            }
            .pts-ml-detalle-wrap {
                margin-top: 10px;
                padding-top: 12px;
                border-top: 1px solid #ededed;
                display: flex;
                flex-direction: column;
                gap: 14px;
            }
            .pts-ml-main-row {
                display: flex;
                align-items: center;
                gap: 16px;
                flex-wrap: wrap;
            }
            .pts-ml-thumb-box {
                width: 104px;
                height: 104px;
                flex-shrink: 0;
                background: #ffffff;
                border: 1px solid #e6e6e6;
                border-radius: 6px;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 6px;
                cursor: zoom-in;
                transition: border-color 0.15s ease;
            }
            .pts-ml-thumb-box:hover {
                border-color: #3483fa;
            }
            .pts-ml-thumb-img {
                width: 100%;
                height: 100%;
                object-fit: contain;
                border-radius: 4px;
            }
            .pts-ml-thumb-empty {
                flex-direction: column;
                gap: 4px;
                background: #f5f5f5;
                color: #999999;
                font-size: 11px;
                cursor: default;
            }
            .pts-ml-thumb-empty:hover {
                border-color: #e6e6e6;
            }
            .pts-ml-price-box {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            .pts-ml-price {
                font-size: 22px;
                font-weight: 500;
                color: #333333;
                line-height: 1.1;
            }
            .pts-ml-stock {
                font-size: 12px;
                font-weight: 600;
                color: #00a650;
            }
            .pts-ml-attr-section {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .pts-ml-attr-heading {
                font-size: 14px;
                font-weight: 600;
                color: #333333;
            }
            .pts-ml-attr-table {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
                border: 1px solid #ededed;
                border-radius: 6px;
                overflow: hidden;
                background: #ffffff;
            }
            .pts-ml-attr-row {
                display: grid;
                grid-template-columns: 45% 55%;
                align-items: center;
                border-bottom: 1px solid #ededed;
                border-right: 1px solid #ededed;
                font-size: 12.5px;
            }
            .pts-ml-attr-key {
                background: #f5f5f5;
                color: #666666;
                font-weight: 500;
                padding: 8px 12px;
                height: 100%;
                display: flex;
                align-items: center;
            }
            .pts-ml-attr-val {
                background: #ffffff;
                color: #333333;
                font-weight: 500;
                padding: 8px 12px;
                height: 100%;
                display: flex;
                align-items: center;
                word-break: break-word;
            }
            .pts-ml-attr-fallback > div {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            .pts-ml-attr-fallback > div > div {
                background: #f5f5f5 !important;
                border: 1px solid #e6e6e6 !important;
                border-radius: 6px !important;
                color: #333333 !important;
            }
        </style>
    `);
}

function PrepararContenedorTarjetas(contenedorId = 'contenedor-tarjetas') {
    if (typeof InyectarEstilosVistaDetalle === 'function') {
        InyectarEstilosVistaDetalle();
    }
    AsegurarEstilosTarjetasCompletas();

    if ($('#contenedor-tabla-productos').length) {
        $('#contenedor-tabla-productos').empty();
    }

    const $contenedor = contenedorId ? $(`#${contenedorId}`) : $('#contenedor-tarjetas');
    if (!$contenedor.length) return '#contenedor-tarjetas';

    $contenedor.attr('class', 'flex-1 min-h-0 overflow-auto custom-scroll my-2');
    return `#${$contenedor.attr('id')}`;
}

function ResolverSrcImagenProducto(rawSrc, mimeHint = '') {
    const val = String(rawSrc ?? '').trim();
    if (!val) return '';

    if (
        val.startsWith('data:image/') ||
        val.startsWith('http://') ||
        val.startsWith('https://') ||
        val.startsWith('//') ||
        val.startsWith('blob:')
    ) {
        return val;
    }

    const limpio = val.replace(/\s+/g, '');
    const esBase64 = /^[A-Za-z0-9+/=]+$/.test(limpio) && limpio.length > 40 && limpio.length % 4 === 0;

    if (esBase64) {
        let mime = String(mimeHint || '').trim();
        if (!mime.startsWith('image/')) {
            if (limpio.startsWith('/9j/')) mime = 'image/jpeg';
            else if (limpio.startsWith('iVBOR')) mime = 'image/png';
            else if (limpio.startsWith('R0lGOD')) mime = 'image/gif';
            else if (limpio.startsWith('UklGR')) mime = 'image/webp';
            else if (limpio.startsWith('PHN2Zy')) mime = 'image/svg+xml';
            else mime = 'image/jpeg';
        }
        return `data:${mime};base64,${limpio}`;
    }

    return val;
}

function ExtraerImagenFilaProducto(row) {
    const raw =
        row?.Imagen_Base64 ??
        row?.imagen_base64 ??
        row?.Imagen ??
        row?.imagen ??
        row?.Ruta_Archivo ??
        row?.ruta_archivo ??
        row?.Imagen_Portada ??
        row?.imagen_portada ??
        (Array.isArray(row?.Imagenes) && row.Imagenes.length > 0
            ? (row.Imagenes[0]?.Ruta_Archivo ?? row.Imagenes[0]?.ruta_archivo ?? row.Imagenes[0]?.imagen ?? row.Imagenes[0])
            : '');

    const mime = String(row?.Tipo_Mime ?? row?.tipo_mime ?? '');
    return ResolverSrcImagenProducto(raw, mime);
}

function RenderizarTablaEnContenedor(contenedorId, headers, data, optionsExtra = {}) {
    if (typeof ProductosTableService === 'undefined') return;

    $('#contenedor-tarjetas')
        .attr('class', 'flex-1 min-h-0 overflow-auto custom-scroll my-2')
        .empty();

    const tienePermisoOpciones = ObtenerPermisoOpcionesProducto();

    ProductosTableService.render(contenedorId, headers, data, $.extend({
        idField: 'ID',
        selectable: true,
        emptyMessage: 'No se encontraron productos',
        permisoOpciones: tienePermisoOpciones,
        rowActionHandler: (e, rowId, rowData, rowIndex, btnEl) => {
            if (typeof window.AbrirMenuOpcionesProducto === 'function') {
                window.AbrirMenuOpcionesProducto(e, rowId, btnEl);
            }
        },
        onRowSelect: (row) => {
            window.productoSeleccionadoFila = row;
        }
    }, optionsExtra));

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}

function RenderizarVistaPrecios(contenedorId, listaDatos) {
    const headers = [
        ObtenerColumnaSeleccionProducto(),
        ObtenerColumnaProductoBase(),
        { label: 'Presentación', field: 'Presentacion_Fmt' },
        {
            label: 'Precio',
            field: 'Precio_Fmt',
            align: 'end',
            render: (val) => val ?? '$0.00'
        },
        { label: 'Margen', field: 'Margen_Fmt', align: 'end' },
        { label: 'Ganancia', field: 'Ganancia_Fmt', align: 'end' }
    ];

    if (window.ver_costo) {
        headers.push({ label: 'Costo', field: 'Costo_Fmt', align: 'end' });
    }

    headers.push({
        label: 'Precio final',
        field: 'Precio_Final_Fmt',
        align: 'end',
        render: (val, row) => {
            const precioFinal = val ?? row?.Precio_Fmt ?? '$0.00';
            return `<span class="pts-price" style="color:#0369a1; font-weight:700;">${precioFinal}</span>`;
        }
    });

    RenderizarTablaEnContenedor(contenedorId, FinalizarHeadersTabla(headers), listaDatos, {
        stickyLastColumn: true
    });
}

function RenderizarVistaExistencias(contenedorId, listaDatos) {
    const headers = [
        ObtenerColumnaSeleccionProducto(),
        ObtenerColumnaProductoBase(),
        {
            label: 'Existencia',
            field: 'Existencia_Resumen_Fmt',
            align: 'end',
            render: (v, r) => `<span class="pts-pill">${v ?? r?.Existencia_Actual_Fmt ?? 'Sin existencias'}</span>`
        },
        {
            label: 'Equivalencia base',
            field: 'Equivalencia_Base_Fmt',
            align: 'end',
            render: (v, r) => v ?? r?.Existencia_Base_Fmt ?? '0'
        },
        {
            label: 'Estado',
            field: 'Estado_Stock',
            render: (v) => `<span class="pts-pill">${v ?? 'Disponible'}</span>`
        }
    ];

    RenderizarTablaEnContenedor(contenedorId, FinalizarHeadersTabla(headers), listaDatos);
}

function RenderizarVistaUbicacion(contenedorId, listaDatos) {
    const headers = [
        ObtenerColumnaSeleccionProducto(),
        ObtenerColumnaProductoBase(),
        {
            label: 'Ubicación',
            field: 'Ubicacion_Sucursal',
            render: (val) => val ? `<span class="pts-pill">${val}</span>` : '<span class="text-muted">—</span>'
        }
    ];

    RenderizarTablaEnContenedor(contenedorId, FinalizarHeadersTabla(headers), listaDatos);
}

function FormatearPiezasPresentacion(piezas, unidadBase) {
    const cant = Number(piezas);
    if (!Number.isFinite(cant) || cant <= 0) return '';

    const baseLimpia = String(unidadBase || 'pieza').trim().toLowerCase() || 'pieza';
    const tienePlural = cant === 1 || baseLimpia.endsWith('s');
    const etiqueta = tienePlural ? baseLimpia : `${baseLimpia}s`;
    return `${cant} ${etiqueta}`;
}

function ConstruirDetalleEmpaqueHtml(row) {
    const presentaciones = Array.isArray(row?.Presentaciones_Codigos) ? row.Presentaciones_Codigos : [];
    const resumen = row?.Empaque_Resumen_Fmt || row?.Nivel_Empaque_Nombre || 'Sin nivel';
    const detalle = row?.Empaque_Detalle_Fmt || '';
    const claveSatPrincipal = row?.Clave_Unidad_SAT || 'H87';
    const unidadBaseFila = String(row?.Unidad_Base_Empaque || 'pieza').toLowerCase();

    const tarjetaStyle = [
        'position:relative',
        'overflow:hidden',
        'border:1px solid #e5e7eb',
        'border-radius:10px',
        'padding:10px 12px',
        'background:#ffffff',
        'min-width:195px',
        'max-width:270px',
        'flex:1 1 205px'
    ].join(';');

    const badgeSatStyle = [
        'display:inline-flex',
        'align-items:center',
        'gap:3px',
        'padding:2px 7px',
        'border-radius:999px',
        'background:#f3f4f6',
        'color:#374151',
        'border:1px solid #e5e7eb',
        'font-size:10px',
        'font-weight:600',
        'letter-spacing:0.03em',
        'white-space:nowrap'
    ].join(';');

    const codigoCajaStyle = [
        'display:flex',
        'align-items:center',
        'gap:6px',
        'margin-top:6px',
        'padding:6px 8px',
        'border-radius:7px',
        'background:#fafafa',
        'border:1px dashed #d1d5db',
        'font-size:14px',
        'font-weight:700',
        'letter-spacing:0.02em',
        'color:#111827',
        'overflow:hidden',
        'text-overflow:ellipsis',
        'white-space:nowrap'
    ].join(';');

    let tarjetasPresentaciones = '';
    if (presentaciones.length > 0) {
        tarjetasPresentaciones = presentaciones.map((p) => {
            const nom = String(p?.nombre || p?.clave || 'Presentación');
            const cod = String(p?.codigo || p?.codigo_personalizado || p?.codigo_base || '—');
            const sat = String(p?.clave_unidad_sat || claveSatPrincipal);
            const infoPiezas = FormatearPiezasPresentacion(p?.piezas, p?.unidad_base || unidadBaseFila);
            const tituloFull = `${nom} · Cód: ${cod}${infoPiezas ? ` · ${infoPiezas}` : ''} · SAT: ${sat}`;

            return `
                <div class="pts-pres-card" style="${tarjetaStyle}" title="${tituloFull.replace(/"/g, '&quot;')}">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                        <span style="font-size:10.5px; font-weight:700; color:#374151; text-transform:uppercase; letter-spacing:0.04em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                            ${nom}
                        </span>
                        <span style="${badgeSatStyle}">SAT ${sat}</span>
                    </div>
                    <div style="${codigoCajaStyle}">
                        <i class="ph ph-barcode" style="font-size:16px; color:#4b5563; flex-shrink:0;"></i>
                        <span style="overflow:hidden; text-overflow:ellipsis;">${cod}</span>
                    </div>
                    ${infoPiezas ? `
                        <div style="display:flex; align-items:center; gap:4px; font-size:11px; font-weight:500; color:#6b7280; margin-top:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                            <i class="ph ph-package" style="font-size:12px; color:#6b7280; flex-shrink:0;"></i>
                            <span>${infoPiezas}</span>
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');
    } else {
        const codSimple = row?.Codigo_Presentacion && row.Codigo_Presentacion !== '—'
            ? row.Codigo_Presentacion
            : 'Sin código';
        tarjetasPresentaciones = `
            <div class="pts-pres-card" style="${tarjetaStyle}">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                    <span style="font-size:10.5px; font-weight:700; color:#374151; text-transform:uppercase; letter-spacing:0.04em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                        ${resumen}
                    </span>
                    <span style="${badgeSatStyle}">SAT ${claveSatPrincipal}</span>
                </div>
                <div style="${codigoCajaStyle}">
                    <i class="ph ph-barcode" style="font-size:16px; color:#4b5563; flex-shrink:0;"></i>
                    <span style="overflow:hidden; text-overflow:ellipsis;">${codSimple}</span>
                </div>
            </div>
        `;
    }

    return `
        <div class="pts-empaque-detalle" style="margin-top:10px; padding-top:12px; border-top:1px solid #e5e7eb; display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:#f9fafb; padding:6px 10px; border-radius:8px; border:1px solid #f3f4f6;">
                <div style="display:flex; align-items:center; gap:6px;">
                    <i class="ph ph-layers" style="font-size:14px; color:#4b5563;"></i>
                    <span style="font-size:11px; font-weight:700; color:#374151; text-transform:uppercase; letter-spacing:0.05em;">
                        Presentaciones y Códigos SAT
                    </span>
                </div>
                ${detalle ? `
                    <span style="font-size:11px; font-weight:600; color:#374151; background:#f3f4f6; border:1px solid #e5e7eb; padding:2px 8px; border-radius:999px;">
                        ${detalle}
                    </span>
                ` : ''}
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:10px; max-height:210px; overflow-y:auto; padding-bottom:2px;">
                ${tarjetasPresentaciones}
            </div>
        </div>
    `;
}

function RenderizarVistaEmpaque(contenedorId, listaDatos) {
    if (!window.CardTemplateService) return;
    const selectorTarjetas = PrepararContenedorTarjetas(contenedorId || 'contenedor-tarjetas');

    const campos = [
        { label: 'Código', columna: 'Codigo' },
        { label: 'SKU', columna: 'SKU' },
        { label: 'Unidad Base', columna: 'Unidad_Base_Empaque' },
        { label: 'Nivel', columna: 'Empaque_Resumen_Fmt' },
        { label: 'Piezas Nivel 1', columna: 'Piezas_Nivel_1_Fmt' },
        { label: 'Piezas Total', columna: 'Piezas_Total_Fmt' },
        { label: 'Clave SAT', columna: 'Clave_Unidad_SAT' }
    ];

    CardTemplateService.render(selectorTarjetas, listaDatos, {
        idKey: 'ID',
        tituloKey: 'Nombre',
        badgeKey: 'Codigo_Presentacion',
        permisoOpciones: ObtenerPermisoOpcionesProducto(),
        callbackOpciones: 'AbrirMenuOpcionesProducto(event, ${ID}, this)',
        configuracionCampos: campos,
        renderHtmlExtra: (row) => ConstruirDetalleEmpaqueHtml(row)
    });

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}

function ConstruirTarjetasFiscalesHtml(row) {
    const fiscal = row?.Fiscal_Detalle || {};
    const claveSat = row?.Clave_SAT ?? fiscal.Clave_SAT ?? '60105914';
    const objImp = row?.Clave_Objeto_Impuesto ?? fiscal.Clave_Objeto_Impuesto ?? '02';
    const esquema = row?.Esquema_Impuesto || fiscal.Esquema_Impuesto || 'Sin esquema';
    const impuestos = row?.Impuestos_Resumen_Fmt || fiscal.Impuestos_Resumen_Fmt || 'Sin impuestos';
    const estado = row?.Estado_Fiscal || fiscal.Estado_Fiscal || 'Activo';

    const tasaIvaFmt = row?.Tasa_IVA_Fmt ?? fiscal.Tasa_IVA_Fmt ?? '0%';
    const tasaIepsFmt = row?.Tasa_IEPS_Fmt ?? fiscal.Tasa_IEPS_Fmt ?? '0%';
    const cuotaLitroFmt = row?.IEPS_Cuota_Litro_Fmt ?? fiscal.IEPS_Cuota_Litro_Fmt ?? '$0.00/L';
    const cuotaUnidadFmt = row?.IEPS_Cuota_Unidad_Fmt ?? fiscal.IEPS_Cuota_Unidad_Fmt ?? '$0.00/u';
    const retIsrFmt = row?.Retencion_ISR_Fmt ?? fiscal.Retencion_ISR_Fmt ?? '0%';
    const retIvaFmt = row?.Retencion_IVA_Fmt ?? fiscal.Retencion_IVA_Fmt ?? '0%';

    const fechaRegistro = row?.Fecha_Registro || fiscal.Fecha_Registro || '—';
    const ultimaAct = row?.Ultima_Actualizacion || fiscal.Ultima_Actualizacion || '—';

    const tarjetaFiscalStyle = 'border: 1px solid var(--gray-200, #e5e7eb); border-radius: 0.5rem; padding: 0.65rem 0.75rem; background: #fff;';
    const labelStyle = 'font-size: 0.72rem; color: #6b7280;';
    const valStyle = 'font-size: 0.85rem; font-weight: 600; color: #111827;';

    return `
        <div class="pts-fiscal-cards mt-2 pt-2 border-t flex flex-col gap-2" style="display:flex; flex-direction:column; gap:0.5rem;">
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:0.5rem;">
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Clave SAT</div>
                    <div style="${valStyle}">${claveSat}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Obj. Impuesto</div>
                    <div style="${valStyle}">${objImp}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Esquema</div>
                    <div style="${valStyle}">${esquema}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Resumen</div>
                    <div style="${valStyle}">${impuestos}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Estado</div>
                    <div style="${valStyle}">${estado}</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:0.5rem;">
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">IVA</div>
                    <div style="${valStyle}">${tasaIvaFmt}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">IEPS</div>
                    <div style="${valStyle}">${tasaIepsFmt}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">IEPS Litro</div>
                    <div style="${valStyle}">${cuotaLitroFmt}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">IEPS Unidad</div>
                    <div style="${valStyle}">${cuotaUnidadFmt}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Ret. ISR</div>
                    <div style="${valStyle}">${retIsrFmt}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Ret. IVA</div>
                    <div style="${valStyle}">${retIvaFmt}</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:0.5rem;">
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Alta</div>
                    <div style="${valStyle}">${fechaRegistro}</div>
                </div>
                <div style="${tarjetaFiscalStyle}">
                    <div style="${labelStyle}">Actualizado</div>
                    <div style="${valStyle}">${ultimaAct}</div>
                </div>
            </div>
        </div>
    `;
}

function RenderizarVistaFiscal(listaDatos) {
    if (!window.CardTemplateService) return;
    const selectorTarjetas = PrepararContenedorTarjetas('contenedor-tarjetas');

    const campos = [
        { label: 'Código', columna: 'Codigo' },
        { label: 'SKU', columna: 'SKU' }
    ];

    CardTemplateService.render(selectorTarjetas, listaDatos, {
        idKey: 'ID',
        tituloKey: 'Nombre',
        badgeKey: 'Codigo',
        permisoOpciones: ObtenerPermisoOpcionesProducto(),
        callbackOpciones: 'AbrirMenuOpcionesProducto(event, ${ID}, this)',
        configuracionCampos: campos,
        renderHtmlExtra: (row) => ConstruirTarjetasFiscalesHtml(row)
    });

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}

function NormalizarAtributosProductoDetalle(row) {
    const ignorarClaves = new Set([
        'id', 'nombre', 'codigo', 'sku',
        'categoria_nombre', 'marca_nombre', 'costo_fmt',
        'precio_fmt', 'precio_final_fmt', 'precio_final', 'precio',
        'imagen', 'imagen_base64', 'ruta_archivo', 'imagen_portada', 'imagenes', 'tipo_mime'
    ]);

    const items = [];

    const fuenteArray = Array.isArray(row?.Atributos)
        ? row.Atributos
        : (Array.isArray(row?.atributos) ? row.atributos : (Array.isArray(row?.Fichas_Atributos) ? row.Fichas_Atributos : null));

    if (fuenteArray) {
        fuenteArray.forEach((attr) => {
            if (!attr || typeof attr !== 'object') return;
            const label = String(attr.label ?? attr.nombre ?? attr.Nombre ?? attr.atributo ?? attr.Atributo ?? attr.clave ?? '').trim();
            const valor = attr.valor ?? attr.Valor ?? attr.value ?? attr.texto ?? attr.Texto ?? '';
            if (!label || valor === null || valor === undefined || String(valor).trim() === '' || String(valor).trim() === '—') return;
            if (ignorarClaves.has(label.toLowerCase())) return;
            items.push({ label, valor: String(valor).trim() });
        });
        return items;
    }

    const fuenteObjeto = row?.Atributos_Map || row?.atributos_detalle || null;
    if (fuenteObjeto && typeof fuenteObjeto === 'object') {
        Object.entries(fuenteObjeto).forEach(([clave, valor]) => {
            const label = String(clave || '').trim();
            if (!label || valor === null || valor === undefined || String(valor).trim() === '' || String(valor).trim() === '—') return;
            if (ignorarClaves.has(label.toLowerCase())) return;
            items.push({ label, valor: String(valor).trim() });
        });
    }

    return items;
}

function ConstruirAtributosMercadoLibreHtml(row) {
    const atributos = NormalizarAtributosProductoDetalle(row);

    if (atributos.length > 0) {
        const filasHtml = atributos.map((attr) => `
            <div class="pts-ml-attr-row">
                <div class="pts-ml-attr-key">${attr.label}</div>
                <div class="pts-ml-attr-val">${attr.valor}</div>
            </div>
        `).join('');

        return `
            <div class="pts-ml-attr-section">
                <div class="pts-ml-attr-heading">Características principales</div>
                <div class="pts-ml-attr-table">
                    ${filasHtml}
                </div>
            </div>
        `;
    }

    if (typeof ConstruirFichasAtributosHtml === 'function') {
        const htmlBase = ConstruirFichasAtributosHtml(row);
        if (htmlBase && String(htmlBase).trim() !== '') {
            return `<div class="pts-ml-attr-section pts-ml-attr-fallback">${htmlBase}</div>`;
        }
    }

    return '';
}

function ConstruirBloqueMercadoLibreDetalle(row) {
    const srcImg = ExtraerImagenFilaProducto(row);
    const nombre = String(row?.Nombre ?? row?.nombre ?? 'Producto');
    const subtituloModal = [row?.Codigo, row?.SKU].filter(Boolean).join(' · ');

    const precioRaw =
        row?.Precio_Final_Fmt ??
        row?.Precio_Fmt ??
        row?.Precio_Final ??
        row?.Precio ??
        '';

    const precioTexto = precioRaw !== '' && precioRaw !== null && precioRaw !== undefined
        ? (String(precioRaw).trim().startsWith('$') ? String(precioRaw).trim() : `$${String(precioRaw).trim()}`)
        : '';

    const atributosHtml = ConstruirAtributosMercadoLibreHtml(row);

    const imagenHtml = srcImg
        ? `
            <div class="pts-ml-thumb-box" onclick="event.stopPropagation(); if (window.ProductosTableService?.openImageModal) { ProductosTableService.openImageModal('${srcImg.replace(/'/g, "\\'")}', '${nombre.replace(/'/g, "\\'")}', '${subtituloModal.replace(/'/g, "\\'")}'); }">
                <img src="${srcImg.replace(/"/g, '&quot;')}" alt="${nombre.replace(/"/g, '&quot;')}" class="pts-ml-thumb-img" />
            </div>
        `
        : `
            <div class="pts-ml-thumb-box pts-ml-thumb-empty">
                <i class="ph ph-image" style="font-size:26px; color:#999999;"></i>
                <span>Sin imagen</span>
            </div>
        `;

    return `
        <div class="pts-ml-detalle-wrap">
            <div class="pts-ml-main-row">
                ${imagenHtml}
                ${precioTexto ? `
                    <div class="pts-ml-price-box">
                        <span class="pts-ml-price">${precioTexto}</span>
                        <span class="pts-ml-stock">Disponible</span>
                    </div>
                ` : ''}
            </div>
            ${atributosHtml}
        </div>
    `;
}

function RenderizarVistaDetalle(listaDatos) {
    if (!window.CardTemplateService) return;
    const selectorTarjetas = PrepararContenedorTarjetas('contenedor-tarjetas');

    const campos = [
        { label: 'Código', columna: 'Codigo' },
        { label: 'SKU', columna: 'SKU' },
        { label: 'Categoría', columna: 'Categoria_Nombre' },
        { label: 'Marca', columna: 'Marca_Nombre' }
    ];

    if (window.ver_costo) {
        campos.push({ label: 'Costo', columna: 'Costo_Fmt' });
    }

    CardTemplateService.render(selectorTarjetas, listaDatos, {
        idKey: 'ID',
        tituloKey: 'Nombre',
        badgeKey: 'Codigo',
        permisoOpciones: ObtenerPermisoOpcionesProducto(),
        callbackOpciones: 'AbrirMenuOpcionesProducto(event, ${ID}, this)',
        configuracionCampos: campos,
        renderHtmlExtra: (row) => ConstruirBloqueMercadoLibreDetalle(row)
    });

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}

function ConstruirFichasRelacionadosHtml(row) {
    const relacionados = Array.isArray(row?.Productos_Relacionados)
        ? row.Productos_Relacionados
        : (Array.isArray(row?.Relacionados) ? row.Relacionados : []);

    const resumen = row?.Relacionados_Resumen_Fmt || '';

    if (relacionados.length === 0) {
        if (resumen && String(resumen).trim() !== '' && resumen !== 'Sin relacionados' && resumen !== '—') {
            return `<span class="pts-pill" style="margin-top:8px;">${resumen}</span>`;
        }
        return '';
    }

    const fichaStyle = [
        'border:1px solid #e5e7eb',
        'border-radius:10px',
        'padding:10px 12px',
        'background:#ffffff',
        'box-shadow:0 1px 2px rgba(0, 0, 0, 0.03)',
        'min-width:195px',
        'max-width:270px',
        'flex:1 1 205px',
        'display:flex',
        'flex-direction:column',
        'gap:6px',
        'transition:border-color 0.15s ease, box-shadow 0.15s ease'
    ].join(';');

    const badgeTipoStyle = [
        'display:inline-flex',
        'align-items:center',
        'padding:2px 7px',
        'border-radius:999px',
        'background:#f3f4f6',
        'color:#374151',
        'border:1px solid #e5e7eb',
        'font-size:10px',
        'font-weight:600',
        'white-space:nowrap',
        'flex-shrink:0'
    ].join(';');

    const codigoBoxStyle = [
        'display:flex',
        'align-items:center',
        'gap:6px',
        'padding:5px 8px',
        'border-radius:7px',
        'background:#fafafa',
        'border:1px dashed #d1d5db',
        'font-size:12px',
        'font-weight:600',
        'color:#111827',
        'overflow:hidden',
        'text-overflow:ellipsis',
        'white-space:nowrap'
    ].join(';');

    const fichasHtml = relacionados.map((rel) => {
        const nom = String(rel?.nombre ?? rel?.Nombre ?? 'Producto relacionado');
        const cod = String(rel?.codigo ?? rel?.Codigo ?? '');
        const tipo = String(rel?.tipo ?? rel?.Tipo_Relacion ?? 'Relacionado');
        const mime = String(rel?.tipo_mime ?? rel?.Tipo_Mime ?? '');
        const rawImg = rel?.imagen ?? rel?.Imagen ?? rel?.imagen_base64 ?? rel?.Imagen_Base64 ?? rel?.Ruta_Archivo ?? '';
        const srcImg = ResolverSrcImagenProducto(rawImg, mime);
        const tituloFull = `${nom}${cod ? ` · Cód: ${cod}` : ''} · ${tipo}`;

        const thumbHtml = srcImg
            ? `<img src="${srcImg.replace(/"/g, '&quot;')}" alt="${nom.replace(/"/g, '&quot;')}" style="width:36px; height:36px; border-radius:8px; object-fit:cover; border:1px solid #e5e7eb; flex-shrink:0;">`
            : '';

        return `
            <div class="pts-rel-ficha" style="${fichaStyle}" title="${tituloFull.replace(/"/g, '&quot;')}">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                    <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">
                        ${thumbHtml}
                        <span style="font-size:12px; font-weight:700; color:#111827; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                            ${nom}
                        </span>
                    </div>
                    <span style="${badgeTipoStyle}">${tipo}</span>
                </div>
                ${cod ? `
                    <div style="${codigoBoxStyle}">
                        <i class="ph ph-barcode" style="font-size:14px; color:#4b5563; flex-shrink:0;"></i>
                        <span style="overflow:hidden; text-overflow:ellipsis;">${cod}</span>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');

    return `
        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:10px; max-height:210px; overflow-y:auto; padding-bottom:2px;">
            ${fichasHtml}
        </div>
    `;
}

function RenderizarVistaRelacionados(contenedorId, listaDatos) {
    if (!window.CardTemplateService) return;
    const selectorTarjetas = PrepararContenedorTarjetas(contenedorId || 'contenedor-tarjetas');

    const campos = [
        { label: 'Código', columna: 'Codigo' },
        { label: 'SKU', columna: 'SKU' },
        { label: 'Categoría', columna: 'Categoria_Nombre' },
        { label: 'Marca', columna: 'Marca_Nombre' }
    ];

    CardTemplateService.render(selectorTarjetas, listaDatos, {
        idKey: 'ID',
        tituloKey: 'Nombre',
        badgeKey: 'Codigo',
        permisoOpciones: ObtenerPermisoOpcionesProducto(),
        callbackOpciones: 'AbrirMenuOpcionesProducto(event, ${ID}, this)',
        configuracionCampos: campos,
        renderHtmlExtra: (row) => ConstruirFichasRelacionadosHtml(row)
    });

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}

function RenderizarProductosPorVista(vistaActiva, contenedorId, listaDatos) {
    switch (vistaActiva) {
        case 'existencias':
            RenderizarVistaExistencias(contenedorId, listaDatos);
            break;
        case 'ubicacion':
            RenderizarVistaUbicacion(contenedorId, listaDatos);
            break;
        case 'empaque':
            RenderizarVistaEmpaque(contenedorId, listaDatos);
            break;
        case 'fiscal':
            RenderizarVistaFiscal(listaDatos);
            break;
        case 'detalle':
            RenderizarVistaDetalle(listaDatos);
            break;
        case 'relacionados':
            RenderizarVistaRelacionados(contenedorId, listaDatos);
            break;
        case 'precios':
        default:
            RenderizarVistaPrecios(contenedorId, listaDatos);
            break;
    }

    if (typeof SincronizarSeleccionProductos === 'function') {
        SincronizarSeleccionProductos();
    }
}