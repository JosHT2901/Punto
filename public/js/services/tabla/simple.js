class TableService {
    /**
     * Renderiza una tabla minimalista, moderna, responsiva y con soporte completo para inputs y fila activa.
     */
    static render(contenedorId, headers, data, options = {}) {
        const $container = $(`#${contenedorId}`);
        if (!$container.length) {
            console.error(`TableService: Contenedor #${contenedorId} no encontrado.`);
            return;
        }

        if (!$('#table-service-custom-styles').length) {
            $('head').append(`
                <style id="table-service-custom-styles">
                    .ts-wrapper {
                        border-radius: 12px;
                        border: 1px solid #e2e8f0;
                        background: #ffffff;
                        overflow-x: auto;
                        -webkit-overflow-scrolling: touch;
                        margin-bottom: 1rem;
                        width: 100%;
                        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02);
                    }
                    .ts-table {
                        width: 100%;
                        min-width: 600px;
                        margin-bottom: 0;
                        border-collapse: separate;
                        border-spacing: 0;
                        font-variant-numeric: tabular-nums;
                    }
                    .ts-table th {
                        background: #f8fafc !important;
                        color: #475569 !important;
                        font-weight: 600;
                        font-size: 0.6875rem;
                        letter-spacing: 0.06em;
                        text-transform: uppercase;
                        padding: 11px 16px;
                        border-bottom: 1px solid #e2e8f0;
                        white-space: nowrap;
                    }
                    .ts-table td {
                        padding: 13px 16px;
                        color: #1e293b;
                        font-size: 0.875rem;
                        border-bottom: 1px solid #f1f5f9;
                        vertical-align: middle;
                        transition: background-color 0.16s ease, color 0.16s ease;
                    }
                    .ts-table tbody tr:last-child td {
                        border-bottom: none;
                    }
                    .ts-table tbody tr {
                        transition: background-color 0.16s ease;
                    }
                    .ts-table tbody tr.ts-row-selectable {
                        cursor: pointer;
                    }
                    .ts-table tbody tr:hover {
                        background-color: #f8fafc;
                    }
                    .ts-table tbody tr.ts-row-active {
                        background: linear-gradient(90deg, rgba(37, 99, 235, 0.07) 0%, rgba(59, 130, 246, 0.025) 100%) !important;
                    }
                    .ts-table tbody tr.ts-row-active td {
                        color: #0f172a;
                    }
                    .ts-table tbody tr.ts-row-active td:first-child {
                        box-shadow: inset 3px 0 0 #2563eb;
                    }
                    .ts-table tbody tr.ts-row-active:hover {
                        background: linear-gradient(90deg, rgba(37, 99, 235, 0.11) 0%, rgba(59, 130, 246, 0.04) 100%) !important;
                    }
                    .ts-table .form-control, .ts-table .form-select {
                        font-size: 0.875rem;
                        border-color: #cbd5e1;
                        border-radius: 8px;
                        padding: 6px 10px;
                        background-color: #ffffff;
                        transition: border-color 0.15s ease, box-shadow 0.15s ease;
                    }
                    .ts-table .form-control:focus, .ts-table .form-select:focus {
                        border-color: #2563eb;
                        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
                        background-color: #ffffff;
                        outline: none;
                    }
                    .ts-badge-compra {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        padding: 3px 10px;
                        margin-left: 10px;
                        border-radius: 9999px;
                        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
                        border: 1px solid #93c5fd;
                        color: #1e40af;
                        font-size: 0.6875rem;
                        font-weight: 700;
                        letter-spacing: 0.05em;
                        text-transform: uppercase;
                        line-height: 1.25;
                        vertical-align: middle;
                        box-shadow: 0 1px 2px rgba(30, 64, 175, 0.08);
                        transition: transform 0.15s ease, box-shadow 0.15s ease;
                    }
                    .ts-badge-compra::before {
                        content: "";
                        width: 6px;
                        height: 6px;
                        border-radius: 9999px;
                        background: #2563eb;
                        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.22);
                    }
                </style>
            `);
        }

        const config = $.extend({
            emptyMessage: 'No se encontraron registros disponibles.',
            tableClass: 'ts-table',
            responsiveClass: 'table-responsive ts-wrapper custom-scroll',
            activeIndex: null,
            activeId: null,
            idField: 'id',
            selectable: true,
            onRowSelect: null
        }, options);

        if (!Array.isArray(data) || data.length === 0) {
            $container.html(`
                <div class="p-4 text-center bg-white border border-slate-100 rounded-8" style="color: #94a3b8;">
                    <i class="ph ph-info fs-5 mb-1 d-block text-slate-400"></i>
                    <span class="fw-medium fs-3">${config.emptyMessage}</span>
                </div>
            `);
            return;
        }

        const esFilaActiva = (row, rowIndex) => {
            if (!row || typeof row !== 'object') return false;
            if (row.active === true || row.activa === true) return true;
            if (config.activeIndex !== null && config.activeIndex !== undefined && Number(config.activeIndex) === rowIndex) {
                return true;
            }
            if (config.activeId !== null && config.activeId !== undefined && config.activeId !== '') {
                const rowId = row[config.idField];
                if (rowId !== undefined && rowId !== null && String(rowId) === String(config.activeId)) {
                    return true;
                }
            }
            return false;
        };

        const thHtml = headers.map(h => {
            const alignClass = h.align ? `text-${h.align}` : 'text-start';
            const widthStyle = h.width ? `style="width: ${h.width};"` : '';
            return `<th class="${alignClass}" ${widthStyle}>${h.label}</th>`;
        }).join('');

        const trHtml = data.map((row, rowIndex) => {
            const activa = esFilaActiva(row, rowIndex);
            const clasesFila = [
                config.selectable ? 'ts-row-selectable' : '',
                activa ? 'ts-row-active' : ''
            ].filter(Boolean).join(' ');

            const tdHtml = headers.map(h => {
                const alignClass = h.align ? `text-${h.align}` : 'text-start';
                const cellValue = typeof h.render === 'function'
                    ? h.render(row[h.field], row, rowIndex)
                    : (row[h.field] !== undefined && row[h.field] !== null ? row[h.field] : '');

                return `<td class="${alignClass}">${cellValue}</td>`;
            }).join('');

            return `<tr data-index="${rowIndex}" data-active="${activa ? 'true' : 'false'}" class="${clasesFila}">${tdHtml}</tr>`;
        }).join('');

        const tableHtml = `
            <div class="${config.responsiveClass}">
                <table class="table ${config.tableClass}">
                    <thead>
                        <tr>${thHtml}</tr>
                    </thead>
                    <tbody>
                        ${trHtml}
                    </tbody>
                </table>
            </div>
        `;

        $container.html(tableHtml);

        const $wrapper = $container.find('.ts-wrapper').first();
        const wrapperEl = $wrapper.get(0);
        if (wrapperEl) {
            wrapperEl.addEventListener(
                'wheel',
                function (e) {
                    if (!e.ctrlKey) return;
                    if (wrapperEl.scrollWidth <= wrapperEl.clientWidth) return;

                    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
                    if (!delta) return;

                    e.preventDefault();
                    e.stopPropagation();

                    const paso = e.deltaMode === 1 ? delta * 32 : delta;
                    wrapperEl.scrollLeft += paso;
                },
                { passive: false }
            );
        }

        $container
            .off('click.tableServiceRow')
            .on('click.tableServiceRow', 'tbody tr', function (e) {
                if (!config.selectable) return;
                if ($(e.target).closest('input, select, textarea, button, a, .no-row-select').length) {
                    return;
                }

                const $tr = $(this);
                const rowIndex = Number($tr.attr('data-index'));

                $container.find('tbody tr').removeClass('ts-row-active').attr('data-active', 'false');
                $tr.addClass('ts-row-active').attr('data-active', 'true');

                if (typeof config.onRowSelect === 'function') {
                    config.onRowSelect(data[rowIndex], rowIndex, $tr);
                }
            });
    }

    static setActiveRow(contenedorId, rowIndex) {
        const $container = $(`#${contenedorId}`);
        if (!$container.length) return;

        $container.find('tbody tr').removeClass('ts-row-active').attr('data-active', 'false');

        if (rowIndex === null || rowIndex === undefined || rowIndex < 0) {
            return;
        }

        const $target = $container.find(`tbody tr[data-index="${Number(rowIndex)}"]`);
        if ($target.length) {
            $target.addClass('ts-row-active').attr('data-active', 'true');
        }
    }
}