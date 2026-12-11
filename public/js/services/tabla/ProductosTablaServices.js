/**
 * ProductosTableService
 * Renderiza una tabla de alto completo (100% del contenedor padre) con encabezado fijo,
 * columna de producto fija a la izquierda, soporte opcional para fijar la última columna
 * a la derecha, botón de opciones estático en scroll horizontal, scroll interno limpio,
 * selección de fila activa / check activo, modal al dar clic sobre la imagen y renderizado personalizado.
 */
class ProductosTableService {
    static render(contenedorId, headers = [], data = [], options = {}) {
        const $container = $(`#${contenedorId}`);
        if (!$container.length) {
            console.error(`ProductosTableService: Contenedor #${contenedorId} no encontrado.`);
            return;
        }

        ProductosTableService._ensureImageModal();

        const config = $.extend({
            emptyMessage: 'No se encontraron registros disponibles.',
            emptyContainer: null,
            activeIndex: null,
            activeId: null,
            idField: 'ID',
            selectable: true,
            stickyProducto: true,
            stickyLastColumn: false,
            lastColumnOffsetRight: null,
            onRowSelect: null,
            onImageClick: null,
            rowActionHandler: null,
            rowActionIcon: 'vf-ic_fluent_more_vertical_24_filled',
            rowActionTitle: 'Opciones',
            permisoOpciones: null,
            canShowRowAction: null
        }, options);

        const headersFiltrados = (Array.isArray(headers) ? headers : []).filter(
            (h) => h && String(h.label || '').trim().toLowerCase() !== 'acciones'
        );

        if (!Array.isArray(data) || data.length === 0) {
            $container.empty();
            const destinoEmpty = config.emptyContainer || `#${contenedorId}`;
            if (typeof Contenedor_No_Resultados === 'function') {
                Contenedor_No_Resultados(config.emptyMessage, destinoEmpty);
            } else {
                $(destinoEmpty).html(`
                    <div class="pts-host">
                        <div class="d-flex flex-column align-items-center justify-content-center w-100 h-100 p-4 text-center" style="color: #55625f;">
                            <span class="fw-medium">${config.emptyMessage}</span>
                        </div>
                    </div>
                `);
            }
            return;
        }

        const destinoEmpty = config.emptyContainer || `#${contenedorId}`;
        $(destinoEmpty).find('#contenedor-no-resultados').addClass('d-none');

        const esColumnaSeleccion = (h, idx) =>
            idx === 0 && (String(h.label || '').trim() === '' || h.field === 'ID');

        const esColumnaProducto = (h) =>
            String(h.label || '').trim().toLowerCase() === 'producto' || h.field === 'Nombre';

        const anchoSelNum = 44;

        const resolverPermisoModulo = (row, rowIndex) => {
            if (typeof config.canShowRowAction === 'function') {
                return Boolean(config.canShowRowAction(row, rowIndex));
            }

            const permiso = config.permisoOpciones;
            if (permiso === undefined || permiso === null) {
                return Boolean(window.permiso_editar || window.permiso_eliminar);
            }

            if (typeof permiso === 'function') {
                return Boolean(permiso(row, rowIndex));
            }

            if (typeof permiso === 'string') {
                if (window.PermisosService && typeof window.PermisosService.tienePermiso === 'function') {
                    return Boolean(window.PermisosService.tienePermiso(permiso));
                }
                return Boolean(window[permiso]);
            }

            return Boolean(permiso);
        };

        const tieneHandlerGlobal =
            typeof config.rowActionHandler === 'function' ||
            typeof window.AbrirMenuOpcionesProducto === 'function' ||
            typeof window.AbrirOpcionesProducto === 'function' ||
            config.permisoOpciones === true;

        const mostrarFranjaBoton = tieneHandlerGlobal && data.some((row, idx) => resolverPermisoModulo(row, idx));
        const anchoFranjaBotonPx = 52;
        const rightOffsetLastCol = config.lastColumnOffsetRight !== null && config.lastColumnOffsetRight !== undefined
            ? Number(config.lastColumnOffsetRight)
            : (mostrarFranjaBoton ? anchoFranjaBotonPx : 0);

        const esUltimaColumnaDatos = (h, idx) => {
            if (!config.stickyLastColumn) return false;
            if (typeof h.stickyRight === 'boolean') return h.stickyRight;
            return idx === headersFiltrados.length - 1;
        };

        const obtenerEstiloSticky = (h, idx) => {
            if (esUltimaColumnaDatos(h, idx)) {
                return `right: ${rightOffsetLastCol}px;`;
            }
            if (!config.stickyProducto) return '';
            if (esColumnaSeleccion(h, idx)) {
                return `left: 0px; min-width: ${anchoSelNum}px; max-width: ${anchoSelNum}px; z-index: 6;`;
            }
            if (esColumnaProducto(h)) {
                const tieneSelAntes = idx === 1 && esColumnaSeleccion(headersFiltrados[0], 0);
                const leftPx = tieneSelAntes ? anchoSelNum : 0;
                return `left: ${leftPx}px; min-width: 320px; max-width: 380px; z-index: 6;`;
            }
            return '';
        };

        const obtenerClaseSticky = (h, idx) => {
            if (esUltimaColumnaDatos(h, idx)) {
                return 'pts-sticky-last';
            }
            if (!config.stickyProducto) return '';
            if (esColumnaSeleccion(h, idx)) return 'pts-sticky-col pts-sticky-sel';
            if (esColumnaProducto(h)) return 'pts-sticky-col pts-sticky-producto';
            return '';
        };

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

        const resolverBotonHover = (row, rowIndex) => {
            if (!resolverPermisoModulo(row, rowIndex)) return '';

            const rowId = row?.[config.idField] ?? '';
            return `
                <button type="button"
                        class="btn btn-option w-30 h-30 rounded-md flex-center position-relative pts-row-action-btn no-row-select"
                        data-row-index="${rowIndex}"
                        data-row-id="${rowId}"
                        onclick="event.stopPropagation(); AbrirMenuOpcionesProducto(event, ${rowId}, this)"
                        title="${config.rowActionTitle}"
                        aria-label="${config.rowActionTitle}">
                    <i class="icon fs-5 ${config.rowActionIcon}"></i>
                </button>
            `;
        };

        const thHtml = headersFiltrados.map((h, idx) => {
            const alignClass = h.align ? `text-${h.align}` : 'text-start';
            const stickyClass = obtenerClaseSticky(h, idx);
            const stickyStyle = obtenerEstiloSticky(h, idx);
            const widthStyle = h.width ? `width: ${h.width};` : '';
            const styleAttr = (stickyStyle || widthStyle) ? `style="${stickyStyle}${widthStyle}"` : '';
            return `<th class="${alignClass} ${stickyClass}" ${styleAttr}>${h.label}</th>`;
        }).join('') + (mostrarFranjaBoton ? '<th class="pts-action-pin" aria-hidden="true"></th>' : '');

        const trHtml = data.map((row, rowIndex) => {
            const activa = esFilaActiva(row, rowIndex);
            const clasesFila = [
                config.selectable ? 'pts-row-selectable' : '',
                activa ? 'pts-row-active' : ''
            ].filter(Boolean).join(' ');

            const tdHtml = headersFiltrados.map((h, colIndex) => {
                const alignClass = h.align ? `text-${h.align}` : 'text-start';
                const stickyClass = obtenerClaseSticky(h, colIndex);
                const stickyStyle = obtenerEstiloSticky(h, colIndex);
                const widthStyle = h.width ? `width: ${h.width};` : '';
                const styleAttr = (stickyStyle || widthStyle) ? `style="${stickyStyle}${widthStyle}"` : '';

                const cellValue = typeof h.render === 'function'
                    ? h.render(row[h.field], row, rowIndex)
                    : (row[h.field] !== undefined && row[h.field] !== null ? row[h.field] : '');

                return `<td class="${alignClass} ${stickyClass}" ${styleAttr}>${cellValue}</td>`;
            }).join('');

            const tdBoton = mostrarFranjaBoton
                ? `<td class="pts-action-pin">${resolverBotonHover(row, rowIndex)}</td>`
                : '';

            return `<tr data-index="${rowIndex}" data-id="${row[config.idField] ?? ''}" data-active="${activa ? 'true' : 'false'}" class="${clasesFila}">${tdHtml}${tdBoton}</tr>`;
        }).join('');

        $container.html(`
            <div class="pts-host">
                <div class="pts-shell custom-scroll">
                    <table class="table pts-table">
                        <thead>
                            <tr>${thHtml}</tr>
                        </thead>
                        <tbody>
                            ${trHtml}
                        </tbody>
                    </table>
                </div>
            </div>
        `);

        const sincronizarChecksFilaActiva = () => {
            $container.find('tbody tr').each(function () {
                const $tr = $(this);
                const $check = $tr.find('.check-item');
                if (!$check.length) return;

                const marcado = Boolean($check.prop('checked'));
                $tr.toggleClass('pts-row-active', marcado);
                $tr.attr('data-active', marcado ? 'true' : 'false');
            });
        };

        $container
            .off('change.ptsRowCheck')
            .on('change.ptsRowCheck', '.check-item', function () {
                const $check = $(this);
                const marcado = Boolean($check.prop('checked'));
                const $tr = $check.closest('tr');
                if ($tr.length) {
                    $tr.toggleClass('pts-row-active', marcado);
                    $tr.attr('data-active', marcado ? 'true' : 'false');
                }
            });

        $(document)
            .off(`change.ptsRowCheckAll.${contenedorId}`)
            .on(`change.ptsRowCheckAll.${contenedorId}`, '#check-item-all', function () {
                requestAnimationFrame(sincronizarChecksFilaActiva);
            });

        requestAnimationFrame(sincronizarChecksFilaActiva);

        const $shell = $container.find('.pts-shell').first();
        const shellEl = $shell.get(0);
        if (shellEl) {
            shellEl.addEventListener(
                'wheel',
                function (e) {
                    if (!e.ctrlKey) return;
                    if (shellEl.scrollWidth <= shellEl.clientWidth) return;

                    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
                    if (!delta) return;

                    e.preventDefault();
                    e.stopPropagation();

                    const paso = e.deltaMode === 1 ? delta * 32 : delta;
                    shellEl.scrollLeft += paso;
                },
                { passive: false }
            );
        }

        $container
            .off('click.ptsImgPreview')
            .on('click.ptsImgPreview', 'tbody td img', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const imgEl = this;
                const src = $(imgEl).attr('src') || '';
                if (!src) return;

                const $tr = $(imgEl).closest('tr');
                const rowIndex = Number($tr.attr('data-index'));
                const rowData = data[rowIndex] || {};
                const titulo = rowData.Nombre || $(imgEl).attr('alt') || 'Vista previa del producto';
                const subtitulo = [rowData.Codigo, rowData.SKU].filter(Boolean).join(' · ') || 'Imagen del producto';

                if (typeof config.onImageClick === 'function') {
                    config.onImageClick(src, rowData, rowIndex, imgEl, e);
                    return;
                }

                ProductosTableService.openImageModal(src, titulo, subtitulo);
            });

        $container
            .off('click.ptsRowAction')
            .on('click.ptsRowAction', '.pts-row-action-btn', function (e) {
                if (typeof config.rowActionHandler !== 'function') return;

                e.preventDefault();
                e.stopPropagation();

                const btnEl = this;
                const rowIndex = Number($(btnEl).attr('data-row-index'));
                const rowData = data[rowIndex];
                const rowId = rowData?.[config.idField] ?? $(btnEl).attr('data-row-id');

                config.rowActionHandler(e, rowId, rowData, rowIndex, btnEl);
            });

        $container
            .off('click.ptsRow')
            .on('click.ptsRow', 'tbody tr', function (e) {
                if (!config.selectable) return;
                if ($(e.target).closest('input, select, textarea, button, a, img, .no-row-select').length) {
                    return;
                }

                const $tr = $(this);
                const rowIndex = Number($tr.attr('data-index'));

                $container.find('tbody tr').each(function () {
                    const $fila = $(this);
                    const checkMarcado = Boolean($fila.find('.check-item').prop('checked'));
                    $fila.toggleClass('pts-row-active', checkMarcado).attr('data-active', checkMarcado ? 'true' : 'false');
                });

                $tr.addClass('pts-row-active').attr('data-active', 'true');

                if (typeof config.onRowSelect === 'function') {
                    config.onRowSelect(data[rowIndex], rowIndex, $tr);
                }
            });
    }

    static _ensureImageModal() {
        if ($('#pts-image-modal').length) return;

        $('body').append(`
            <div id="pts-image-modal" class="pts-img-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pts-img-modal-title">
                <div class="pts-img-modal-card">
                    <div class="pts-img-modal-header">
                        <h5 id="pts-img-modal-title" class="pts-img-modal-title">Vista previa</h5>
                        <button type="button" id="pts-img-modal-close" class="pts-img-modal-close" aria-label="Cerrar">&times;</button>
                    </div>
                    <div class="pts-img-modal-body">
                        <img id="pts-img-modal-preview" src="" alt="">
                    </div>
                    <div class="pts-img-modal-footer">
                        <span id="pts-img-modal-sub"></span>
                        <span>Clic fuera o Esc para cerrar</span>
                    </div>
                </div>
            </div>
        `);

        $('#pts-image-modal')
            .off('click.ptsModalBackdrop')
            .on('click.ptsModalBackdrop', function (e) {
                if (e.target === this) {
                    ProductosTableService.closeImageModal();
                }
            });

        $('#pts-img-modal-close')
            .off('click.ptsModalClose')
            .on('click.ptsModalClose', function () {
                ProductosTableService.closeImageModal();
            });

        $(document)
            .off('keydown.ptsModalEsc')
            .on('keydown.ptsModalEsc', function (e) {
                if (e.key === 'Escape' && $('#pts-image-modal').hasClass('is-open')) {
                    ProductosTableService.closeImageModal();
                }
            });
    }

    static openImageModal(src, title = 'Vista previa', subtitle = '') {
        if (!src) return;
        ProductosTableService._ensureImageModal();

        $('#pts-img-modal-title').text(title || 'Vista previa');
        $('#pts-img-modal-preview').attr('src', src).attr('alt', title || 'Vista previa');
        $('#pts-img-modal-sub').text(subtitle || '');
        $('#pts-image-modal').addClass('is-open');
    }

    static closeImageModal() {
        $('#pts-image-modal').removeClass('is-open');
        $('#pts-img-modal-preview').attr('src', '');
    }
}