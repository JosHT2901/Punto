/**
 * Plantilla HTML del compositor (ventana, filas de destinatarios, barra de herramientas).
 */
Object.assign(CorreoComposerService.prototype, {
    _renderContactButton(fieldKey) {
        return `
            <a id="gcBtnContacts_${fieldKey}" data-contact-field="${fieldKey}" role="button" tabindex="0" class="gc-contact-trigger btn-option btn p-1 flex justify-center items-center cursor-pointer shrink-0" title="Contactos">
                <i class="vf-ic_fluent_book_contacts_24_filled fs-7"></i>
            </a>
        `;
    },

    _renderRecipientRow(key, label, placeholder, extraHtml = '', hidden = false) {
        const rowId = key === 'para' ? '' : `id="gcRow${key.charAt(0).toUpperCase() + key.slice(1)}"`;
        const flexClass = hidden ? '' : 'flex';
        const displayStyle = hidden ? 'display: none;' : '';

        return `
            <div ${rowId} class="${flexClass} items-center gap-2 p-2 border-b-1 border-default gc-recipient-row position-relative" data-field="${key}" style="${displayStyle}; min-width: 0; max-width: 100%;">
                <label class="fw-600 fs-3 min-w-70" for="gcInput_${key}">${label}</label>
                <div class="position-relative flex flex-wrap items-center gap-1 flex-1 gc-chips-box" id="gcChipsBox_${key}" style="min-height: 26px; min-width: 0; cursor: text;">
                    <div class="flex flex-wrap items-center gap-1 gc-chips-list" id="gcChipsList_${key}"></div>
                    <input type="text" id="gcInput_${key}" data-field="${key}" autocomplete="off" class="h-30 border-0 flex-1 gc-chip-input" placeholder="${placeholder}" style="outline: none; min-width: 120px; background: transparent;">
                    <div id="gcContactsPanel_${key}" class="gc-contacts-dropdown" data-field="${key}" style="display: none;"></div>
                </div>
                ${extraHtml}
            </div>
        `;
    },

    _vincularEventosPlantillaBorrador() {
        const self = this;
        const $doc = $(document);

        $doc.off('.gcPlantillaBorrador');

        $doc.on('gc:borrador:guardando.gcPlantillaBorrador', function () {
            if (self.$status && self.$status.length) {
                self.$status.text('Guardando borrador...');
            }
        });

        $doc.on('gc:borrador:guardado.gcPlantillaBorrador', function (e, resp) {
            if (!resp || resp.omitido) return;
            const id = resp.borrador_id || resp.id || (resp.data && (resp.data.borrador_id || resp.data.id));
            if (self.$status && self.$status.length) {
                self.$status.text(id ? `Borrador guardado` : 'Borrador guardado');
            }
        });

        $doc.on('gc:borrador:error.gcPlantillaBorrador', function () {
            if (self.$status && self.$status.length) {
                self.$status.text('Error al guardar borrador');
            }
        });

        if (this.$aside && this.$aside.length) {
            this.$aside.on('click.gcPlantillaBorrador', '#gcBtnDiscard', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const limpiarYcerrar = () => {
                    if (typeof self._limpiarCampos === 'function') {
                        self._limpiarCampos({});
                    }
                    if (typeof self._sincronizarVisibilidadAside === 'function') {
                        self.state.abierto = false;
                        self.state.minimizado = false;
                        self.state.maximizado = false;
                        self._sincronizarVisibilidadAside();
                    }
                };

                if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.eliminar === 'function') {
                    Promise.resolve(window.BorradoresCorreoService.eliminar()).finally(limpiarYcerrar);
                } else {
                    limpiarYcerrar();
                }
            });
        }
    },

    _renderShell() {
        const togglesHtml = `
            <div class="flex gap-1 fs-3 fw-600 shrink-0">
                <a id="gcToggleCc" role="button" tabindex="0" class="btn-option btn p-1 flex justify-center items-center cursor-pointer">
                    <span>CC</span>
                </a>
                <a id="gcToggleCco" role="button" tabindex="0" class="btn-option btn p-1 flex justify-center items-center cursor-pointer">
                    <span>CCo</span>
                </a>
                <a id="gcToggleReplyTo" role="button" tabindex="0" class="btn-option btn p-1 flex justify-center items-center cursor-pointer">
                    <span>Resp.</span>
                </a>
                <a id="gcBtnContacts" data-contact-field="para" role="button" tabindex="0" class="gc-contact-trigger btn-option btn p-1 flex justify-center items-center cursor-pointer" title="Contactos">
                    <i class="vf-ic_fluent_book_contacts_24_filled fs-7"></i>
                </a>
            </div>
        `;

        const html = `
            <aside id="gcComposerAside" class="position-fixed bg-white gc-composer" style="z-index: 1050; box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22); border-radius: 8px 8px 0 0;">
                <div id="gcHeader" class="w-p-100 gap-2 p-3 flex justify-between items-center bg-gray-800 rounded-t-8 shrink-0" style="user-select: none;">
                    <div class="flex items-center gap-1 fw-600 text-white">
                        <span id="gcTitle">Nuevo mensaje</span>
                    </div>
                    <div class="flex gap-1 items-center">
                        <a id="gcBtnMin" data-header-action="min" role="button" tabindex="0" class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white" title="Minimizar">
                            <i class="fs-8 vf-ic_fluent_caret_down_24_filled"></i>
                        </a>
                        <a id="gcBtnMax" data-header-action="max" role="button" tabindex="0" class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white" title="Maximizar">
                            <i class="fs-8 vf-ic_fluent_arrow_expand_24_filled"></i>
                        </a>
                        <a id="gcBtnClose" data-header-action="close" role="button" tabindex="0" class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white" title="Cerrar y guardar borrador">
                            <i class="fs-8 ph ph-x"></i>
                        </a>
                    </div>
                </div>

                <form id="gcForm" class="flex flex-column min-h-0 bg-white p-2" style="flex: 1 1 auto; min-width: 0; max-width: 100%; overflow: hidden;" enctype="multipart/form-data">
                    <input type="hidden" id="gcBorradorId" name="borrador_id" value="">

                    <div class="shrink-0" style="min-width: 0; max-width: 100%;">
                        ${this._renderRecipientRow('para', 'Para', 'destinatario@ejemplo.com', togglesHtml, false)}
                        ${this._renderRecipientRow('cc', 'CC', 'Copia para...', this._renderContactButton('cc'), true)}
                        ${this._renderRecipientRow('cco', 'CCo', 'Copia oculta para...', this._renderContactButton('cco'), true)}
                        ${this._renderRecipientRow('replyTo', 'Resp.', 'responder-a@ejemplo.com', this._renderContactButton('replyTo'), true)}

                        <div class="flex items-center gap-2 p-2 border-b-1 border-default" style="min-width: 0; max-width: 100%;">
                            <label class="fw-600 fs-3 min-w-70" for="gcAsunto">Asunto</label>
                            <input type="text" id="gcAsunto" name="asunto" class="h-30 border-0 flex-1" placeholder="Asunto" style="outline:none; min-width:0;">
                        </div>
                    </div>

                    <div id="gcDropZone" class="position-relative p-3 gc-body-scroll-container" style="display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; min-height: 0; max-width: 100%; overflow-y: auto; overflow-x: hidden;">
                        <div id="gcCuerpo" class="gc-rich-editor" style="outline: none; width: 100%; min-width: 0; max-width: 100%; min-height: 105px; flex: 1 0 auto; overflow-x: hidden; overflow-y: visible;" contenteditable="true" data-placeholder="Redactar correo..."></div>
                        <div id="gcAttachmentsArea" class="w-p-100 p-2 flex-column gap-2" style="display: none; flex: 0 0 auto; min-width: 0; max-width: 100%; overflow: visible;"></div>
                    </div>

                    <input type="file" id="gcFileInput" name="adjuntos[]" multiple style="display: none;">
                    <input type="file" id="gcImageInput" accept="image/*" multiple style="display: none;">

                    <div class="shrink-0" style="min-width: 0; max-width: 100%;">
                        <div class="flex gap-2 flex-wrap justify-between items-center mt-1" style="min-width: 0; max-width: 100%;">
                            <div class="flex gap-2px bg-gray-200 rounded-16 px-2 py-1 gc-format-toolbar" style="min-width: 0; max-width: 100%;">
                                <a id="gcFmtFont" data-panel="font" role="button" tabindex="0" class="gc-caret-btn btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1 cursor-pointer" title="Fuente">
                                    <span class="fw-600 fs-3 w-100">Sans serif</span>
                                    <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                                </a>
                                <span class="span-separador"></span>
                                <a id="gcFmtSize" data-panel="size" role="button" tabindex="0" class="gc-caret-btn btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1 cursor-pointer" title="Tamaño">
                                    <i class="ph ph-text-aa fs-5"></i>
                                    <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                                </a>
                                <span class="span-separador"></span>
                                <a data-cmd="bold" role="button" tabindex="0" class="gc-cmd btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Negrita">
                                    <i class="vf-ic_fluent_text_bold_24_filled fs-5"></i>
                                </a>
                                <a data-cmd="italic" role="button" tabindex="0" class="gc-cmd btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Cursiva">
                                    <i class="vf-ic_fluent_text_italic_24_filled fs-5"></i>
                                </a>
                                <a data-cmd="underline" role="button" tabindex="0" class="gc-cmd btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Subrayado">
                                    <i class="vf-ic_fluent_text_underline_24_filled fs-5"></i>
                                </a>
                                <a id="gcFmtColor" data-panel="color" role="button" tabindex="0" class="gc-caret-btn btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1 cursor-pointer" title="Color de texto">
                                    <i class="vf-ic_fluent_text_color_24_filled fs-5"></i>
                                    <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                                </a>
                                <span class="span-separador"></span>
                                <a id="gcFmtAlign" data-panel="align" role="button" tabindex="0" class="gc-caret-btn btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1 cursor-pointer" title="Alineación">
                                    <i class="vf-ic_fluent_text_align_left_24_filled fs-5"></i>
                                    <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                                </a>
                                <span class="span-separador"></span>
                                <a id="gcFmtMore" data-panel="more" role="button" tabindex="0" class="gc-caret-btn btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1 cursor-pointer" title="Más opciones">
                                    <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                                </a>
                            </div>

                            <div class="flex gap-1px bg-gray-200 rounded-16 px-2 py-1 gc-history-toolbar">
                                <a data-cmd="undo" role="button" tabindex="0" class="gc-cmd btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Deshacer">
                                    <i class="vf-ic_fluent_arrow_reply_24_filled fs-5"></i>
                                </a>
                                <a data-cmd="redo" role="button" tabindex="0" class="gc-cmd btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Rehacer">
                                    <i class="vf-ic_fluent_arrow_forward_24_filled fs-5"></i>
                                </a>
                                <a id="gcBtnPrint" data-action="print" role="button" tabindex="0" class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3 cursor-pointer" title="Imprimir">
                                    <i class="vf-ic_fluent_print_24_filled fs-5"></i>
                                </a>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 p-3" style="min-width: 0; max-width: 100%;">
                            <div class="flex flex-wrap items-center gap-1">
                                <div class="flex">
                                    <a id="gcBtnSend" role="button" tabindex="0" class="btn btn-primary fw-600 flex shrink-0 cursor-pointer" style="border-radius: 8px 0px 0px 8px">
                                        <span>Enviar</span>
                                    </a>
                                    <a id="gcBtnSendMenu" data-panel="send" role="button" tabindex="0" class="gc-caret-btn btn btn-primary p-1 fw-600 flex shrink-0 cursor-pointer" style="border-radius: 0px 8px 8px 0px" title="Opciones de envío">
                                        <i class="vf-ic_fluent_caret_down_24_filled"></i>
                                    </a>
                                </div>
                                <a id="gcBtnAttach" role="button" tabindex="0" class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer" title="Adjuntar archivos">
                                    <i class="ph ph-paperclip fs-8"></i>
                                </a>
                                <a id="gcBtnLink" role="button" tabindex="0" class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer" title="Insertar enlace">
                                    <i class="vf-ic_fluent_link_24_filled fs-8"></i>
                                </a>
                                <a id="gcBtnImage" role="button" tabindex="0" class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer" title="Insertar imagen">
                                    <i class="ph ph-image fs-8"></i>
                                </a>
                            </div>

                            <div class="flex gap-2 items-center">
                                <div class="fw-600 fs-1 flex justify-end items-center">
                                    <span id="gcStatus">Listo</span>
                                </div>
                                <a id="gcBtnDiscard" role="button" tabindex="0" class="btn w-40 h-40 btn-danger rounded-md flex-center mx-auto cursor-pointer" title="Descartar">
                                    <i class="vf-ic_fluent_delete_24_filled fs-7"></i>
                                </a>
                            </div>
                        </div>
                    </div>
                </form>
            </aside>
        `;

        const $container = $(this.config.containerSelector);
        $container.append(html);

        if (!$('#gcDropdownPanel').length) {
            $container.append('<div id="gcDropdownPanel" class="gc-dropdown-panel custom-scroll" role="menu"></div>');
        }

        this.$aside = $('#gcComposerAside');
        this.$editor = $('#gcCuerpo');
        this.$fileInput = $('#gcFileInput');
        this.$imageInput = $('#gcImageInput');
        this.$panel = $('#gcDropdownPanel');
        this.$status = $('#gcStatus');

        this._vincularEventosPlantillaBorrador();
    }
});