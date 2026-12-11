Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorToolbar(delayMs = 400) {
        if (typeof this._notificarCambioBorrador === 'function') {
            this._notificarCambioBorrador(delayMs);
        } else if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(delayMs);
        }
    },

    _toggleRecipientRow(fieldKey, stateProp, rowSelector) {
        this.state[stateProp] = !this.state[stateProp];
        const $row = this._q(rowSelector);
        this._setVisible($row, this.state[stateProp], 'flex');

        if (this.state[stateProp]) {
            const inputId = fieldKey === 'replyTo' ? '#gcInput_replyTo' : `#gcInput_${fieldKey}`;
            setTimeout(() => {
                this._q(inputId).trigger('focus');
            }, 30);
        }

        if (typeof this._acomodarComposers === 'function') {
            this._acomodarComposers();
        }

        this._notificarCambioBorradorToolbar(400);
    },

    _actualizarToolbarResponsive() {
        const $toolbar = this._q('.gc-format-toolbar').first();
        if (!$toolbar.length) return;

        const toolbarEl = $toolbar[0];
        const $moreBtn = $toolbar.find('#gcFmtMore, [data-panel="more"]').first();

        const collapseOrder = [
            { key: 'align', selector: '#gcFmtAlign, [data-panel="align"]' },
            { key: 'color', selector: '#gcFmtColor, [data-panel="color"]' },
            { key: 'underline', selector: '.gc-cmd[data-cmd="underline"]' },
            { key: 'italic', selector: '.gc-cmd[data-cmd="italic"]' },
            { key: 'bold', selector: '.gc-cmd[data-cmd="bold"]' },
            { key: 'size', selector: '#gcFmtSize, [data-panel="size"]' },
            { key: 'font', selector: '#gcFmtFont, [data-panel="font"]' }
        ];

        collapseOrder.forEach((item) => {
            $toolbar.find(item.selector).each((_, el) => {
                el.style.removeProperty('display');
            });
        });
        $toolbar.find('.span-separador').each((_, el) => {
            el.style.removeProperty('display');
        });

        const hiddenKeys = [];
        const hasOverflow = () => toolbarEl.scrollWidth > toolbarEl.clientWidth + 1;

        for (const item of collapseOrder) {
            if (!hasOverflow()) break;

            const $ctrl = $toolbar.find(item.selector);
            if ($ctrl.length) {
                $ctrl.each((_, el) => {
                    el.style.setProperty('display', 'none', 'important');
                });
                hiddenKeys.push(item.key);
            }
        }

        $toolbar.find('.span-separador').each((_, sep) => {
            const $sep = $(sep);
            const prevVisible = $sep.prevAll('a, button').filter((_, el) => {
                return window.getComputedStyle(el).display !== 'none';
            }).length > 0;

            const nextVisible = $sep.nextAll('a, button').filter((_, el) => {
                return window.getComputedStyle(el).display !== 'none';
            }).length > 0;

            if (!prevVisible || !nextVisible) {
                sep.style.setProperty('display', 'none', 'important');
            }
        });

        this.state.overflowToolbarKeys = hiddenKeys;

        if ($moreBtn.length) {
            $moreBtn.toggleClass('has-overflow-items', hiddenKeys.length > 0);
        }

        const $panel = (this.$panel && this.$panel.length) ? this.$panel : $('#gcDropdownPanel');
        if (
            $panel.length &&
            $panel.attr('data-active-panel') === 'more' &&
            window.getComputedStyle($panel[0]).display !== 'none'
        ) {
            $panel.html(this._obtenerHtmlPanel('more'));
        }
    },

    _obtenerHtmlPanel(panelType) {
        if (panelType === 'font') {
            return `
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="sans-serif" style="font-family: sans-serif;">Sans serif</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="serif" style="font-family: serif;">Serif</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="monospace" style="font-family: monospace;">Monospace</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Arial" style="font-family: Arial;">Arial</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Helvetica" style="font-family: Helvetica, Arial, sans-serif;">Helvetica</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Georgia" style="font-family: Georgia;">Georgia</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Times New Roman" style="font-family: 'Times New Roman', Times, serif;">Times New Roman</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Verdana" style="font-family: Verdana;">Verdana</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Tahoma" style="font-family: Tahoma, sans-serif;">Tahoma</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Trebuchet MS" style="font-family: 'Trebuchet MS', sans-serif;">Trebuchet MS</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Courier New" style="font-family: 'Courier New', Courier, monospace;">Courier New</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Lucida Sans Unicode" style="font-family: 'Lucida Sans Unicode', 'Lucida Grande', sans-serif;">Lucida Sans</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Palatino Linotype" style="font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, serif;">Palatino</button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-font="Impact" style="font-family: Impact, Charcoal, sans-serif;">Impact</button>
            `;
        }

        if (panelType === 'size') {
            return `
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-size="2"><span style="font-size:0.78rem;">Pequeño</span></button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-size="3"><span style="font-size:0.92rem;">Normal</span></button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-size="5"><span style="font-size:1.1rem;">Grande</span></button>
                <button type="button" class="btn btn-ghost flex justify-start items-center" data-exec-size="6"><span style="font-size:1.25rem;">Enorme</span></button>
            `;
        }

        if (panelType === 'align') {
            return `
                <div class="flex flex-column gap-1 items-center py-1">
                    <a data-cmd="justifyLeft" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Alinear a la izquierda">
                        <i class="vf-ic_fluent_text_align_left_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="justifyCenter" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Centrar">
                        <i class="vf-ic_fluent_text_align_center_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="justifyRight" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Alinear a la derecha">
                        <i class="vf-ic_fluent_text_align_right_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="justifyFull" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Justificar">
                        <i class="vf-ic_fluent_text_align_justify_24_filled fs-5"></i>
                    </a>
                </div>
            `;
        }

        if (panelType === 'more') {
            const hidden = Array.isArray(this.state.overflowToolbarKeys)
                ? [...this.state.overflowToolbarKeys].reverse()
                : [];

            const overflowItemsMap = {
                font: `<button type="button" class="btn btn-ghost flex justify-start items-center" data-panel="font" title="Fuente"><span class="fw-600 fs-3">Fuente</span></button>`,
                size: `<button type="button" class="btn btn-ghost flex justify-start items-center" data-panel="size" title="Tamaño"><i class="ph ph-text-aa fs-5"></i><span class="ms-1 fs-3">Tamaño</span></button>`,
                bold: `<a data-cmd="bold" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Negrita"><i class="vf-ic_fluent_text_bold_24_filled fs-5"></i></a>`,
                italic: `<a data-cmd="italic" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Cursiva"><i class="vf-ic_fluent_text_italic_24_filled fs-5"></i></a>`,
                underline: `<a data-cmd="underline" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Subrayado"><i class="vf-ic_fluent_text_underline_24_filled fs-5"></i></a>`,
                color: `<button type="button" class="btn btn-ghost flex justify-start items-center" data-panel="color" title="Color de texto"><i class="vf-ic_fluent_text_color_24_filled fs-5"></i><span class="ms-1 fs-3">Color</span></button>`,
                align: `<button type="button" class="btn btn-ghost flex justify-start items-center" data-panel="align" title="Alineación"><i class="vf-ic_fluent_text_align_left_24_filled fs-5"></i><span class="ms-1 fs-3">Alineación</span></button>`
            };

            const overflowHtml = hidden.length
                ? `<div class="flex flex-column gap-1 items-center py-1 border-bottom pb-1 mb-1">${hidden.map(k => overflowItemsMap[k] || '').join('')}</div>`
                : '';

            return `
                ${overflowHtml}
                <div class="flex flex-column gap-1 items-center py-1">
                    <a data-cmd="insertOrderedList" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Lista numerada">
                        <i class="vf-ic_fluent_text_number_list_ltr_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="insertUnorderedList" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Lista con viñetas">
                        <i class="vf-ic_fluent_text_bullet_list_ltr_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="outdent" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Reducir sangría">
                        <i class="vf-ic_fluent_text_indent_decrease_ltr_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="indent" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Aumentar sangría">
                        <i class="vf-ic_fluent_text_indent_increase_ltr_24_filled fs-5"></i>
                    </a>
                    <a data-block="blockquote" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Cita">
                        <i class="vf-ic_fluent_text_quote_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="strikeThrough" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Tachado">
                        <i class="vf-ic_fluent_text_strikethrough_24_filled fs-5"></i>
                    </a>
                    <a data-cmd="removeFormat" role="button" tabindex="0" class="gc-cmd btn btn-ghost rounded-md flex-center cursor-pointer" title="Quitar formato">
                        <i class="vf-ic_fluent_text_clear_formatting_24_filled fs-5"></i>
                    </a>
                </div>
            `;
        }

        if (panelType === 'color') {
            const primarios8 = [
                '#dc2626', '#ea580c', '#eab308', '#16a34a',
                '#06b6d4', '#2563eb', '#7c3aed', '#db2777'
            ];

            const escalaGrises8 = [
                '#000000', '#262626', '#434343', '#666666',
                '#888888', '#b7b7b7', '#e5e7eb', '#ffffff'
            ];

            const colores48 = [
                '#450a0a', '#7f1d1d', '#991b1b', '#b91c1c', '#ef4444', '#f87171', '#fca5a5', '#fee2e2',
                '#431407', '#7c2d12', '#9a3412', '#c2410c', '#f97316', '#fb923c', '#fdba74', '#ffedd5',
                '#422006', '#713f12', '#854d0e', '#a16207', '#facc15', '#fde047', '#fef08a', '#fef9c3',
                '#052e16', '#14532d', '#166534', '#15803d', '#22c55e', '#4ade80', '#86efac', '#dcfce7',
                '#082f49', '#0c4a6e', '#075985', '#0369a1', '#0ea5e9', '#38bdf8', '#7dd3fc', '#e0f2fe',
                '#172554', '#1e3a8a', '#5b21b6', '#6d28d9', '#8b5cf6', '#a78bfa', '#ec4899', '#f472b6'
            ];

            const renderFila8 = (lista, attrName, tituloBase, extraClass = '') => lista
                .map((hex) => {
                    const mb = extraClass ? ` ${extraClass}` : '';
                    return `<button type="button" class="gc-color-square${mb}" ${attrName}="${hex}" style="background-color:${hex};" title="${tituloBase}: ${hex}"></button>`;
                })
                .join('');

            const renderColumna = (attrName, tituloBase) => `
                <div class="gc-color-grid-48">
                    ${renderFila8(primarios8, attrName, tituloBase, 'gc-row-primarios')}
                    ${renderFila8(escalaGrises8, attrName, tituloBase, 'gc-row-grises')}
                    ${renderFila8(colores48, attrName, tituloBase, '')}
                </div>
            `;

            return `
                <div class="gc-color-dual">
                    <div class="gc-color-col">
                        <div class="gc-color-col-title">Color de fondo</div>
                        ${renderColumna('data-exec-bg', 'Fondo')}
                    </div>
                    <div class="gc-color-col">
                        <div class="gc-color-col-title">Color de texto</div>
                        ${renderColumna('data-exec-fg', 'Texto')}
                    </div>
                </div>
            `;
        }

        if (panelType === 'send') {
            return `
                <div class="gc-panel-title">Acciones de envío</div>
                <button type="button" class="gc-dropdown-item" data-panel-action="send-now">Enviar ahora</button>
                <button type="button" class="gc-dropdown-item" data-panel-action="save-draft">Guardar borrador</button>
            `;
        }

        return '';
    }
});