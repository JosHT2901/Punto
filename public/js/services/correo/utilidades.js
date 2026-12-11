Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorUtilidades(delayMs = 400) {
        if (!this.state) this.state = {};

        const $asunto = this._q('#gcAsunto');
        if ($asunto.length) {
            this.state.asunto = String($asunto.val() || '');
        }

        const editorEl = typeof this._getEditorElement === 'function'
            ? this._getEditorElement()
            : (this.$editor && this.$editor[0]);
        if (editorEl) {
            this.state.cuerpoHtml = String(editorEl.innerHTML || '');
        }

        if (typeof this._notificarCambioBorrador === 'function') {
            this._notificarCambioBorrador(delayMs);
        } else if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(delayMs);
        }
    },

    _q(selector) {
        if (this.$aside && this.$aside.length) {
            const $scoped = this.$aside.find(selector);
            if ($scoped.length) return $scoped;
        }
        return $(selector);
    },

    _actualizarTituloDesdeAsunto() {
        const $title = this._q('#gcTitle');
        if (!$title.length) return;

        const asuntoActual = String(this._q('#gcAsunto').val() || '').trim();
        if (!this.state) this.state = {};
        this.state.asunto = asuntoActual;

        if (asuntoActual) {
            $title.text(asuntoActual);
            return;
        }

        $title.text(this.state && this.state.borradorId ? 'Editar borrador' : 'Nuevo mensaje');
    },

    _normalizarUrlEnlace(rawUrl) {
        const limpia = String(rawUrl || '').trim();
        if (!limpia) return '';
        if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(limpia)) {
            return limpia;
        }
        return `https://${limpia}`;
    },

    _insertarEnlaceEditor(url, textoEnlace = '') {
        const href = this._normalizarUrlEnlace(url);
        if (!href) return;

        if (typeof this._restaurarSeleccionEditor === 'function') {
            this._restaurarSeleccionEditor();
        }

        const sel = window.getSelection ? window.getSelection() : null;
        const textoSeleccionado = sel && !sel.isCollapsed ? sel.toString().trim() : '';
        const etiqueta = String(textoEnlace || textoSeleccionado || href).trim();

        const safeHref = this._escaparHtml ? this._escaparHtml(href) : href;
        const safeLabel = this._escaparHtml ? this._escaparHtml(etiqueta) : etiqueta;
        const linkHtml = `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;

        if (typeof this._insertarHtmlEnEditor === 'function') {
            this._insertarHtmlEnEditor(linkHtml);
        } else {
            document.execCommand('insertHTML', false, linkHtml);
        }

        if (typeof this._guardarSeleccionEditor === 'function') {
            this._guardarSeleccionEditor();
        }
        this._notificarCambioBorradorUtilidades(400);
    },

    _manejarSeleccionArchivos(files) {
        const lista = Array.from(files || []);
        if (!lista.length) return;

        if (typeof this._agregarAdjuntos === 'function') {
            this._agregarAdjuntos(lista);
        } else if (typeof this._procesarArchivosAdjuntos === 'function') {
            this._procesarArchivosAdjuntos(lista);
        } else {
            if (!this.state) this.state = {};
            if (!Array.isArray(this.state.adjuntos)) {
                this.state.adjuntos = [];
            }
            this.state.adjuntos.push(...lista);
            if (typeof this._renderAdjuntos === 'function') {
                this._renderAdjuntos();
            }
            this._notificarCambioBorradorUtilidades(400);
        }
    },

    _manejarSeleccionImagenes(files) {
        const lista = Array.from(files || []).filter((f) => {
            return Boolean(f && /^image\//i.test(f.type || ''));
        });
        if (!lista.length) return;

        if (typeof this._insertarImagenes === 'function') {
            this._insertarImagenes(lista);
            return;
        }

        if (typeof this._agregarImagenesInline === 'function') {
            this._agregarImagenesInline(lista);
            return;
        }

        lista.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const src = ev && ev.target ? ev.target.result : '';
                if (!src) return;

                if (typeof this._restaurarSeleccionEditor === 'function') {
                    this._restaurarSeleccionEditor();
                }

                const safeSrc = this._escaparHtml ? this._escaparHtml(src) : src;
                const safeAlt = this._escaparHtml ? this._escaparHtml(file.name || 'Imagen') : (file.name || 'Imagen');
                const imgHtml = `<span class="gc-inline-img-wrap is-align-left" contenteditable="false"><img src="${safeSrc}" alt="${safeAlt}" class="gc-img-medium"></span>`;

                if (typeof this._insertarHtmlEnEditor === 'function') {
                    this._insertarHtmlEnEditor(imgHtml);
                } else {
                    document.execCommand('insertHTML', false, imgHtml);
                }
                this._notificarCambioBorradorUtilidades(500);
            };
            reader.readAsDataURL(file);
        });
    },

    _imprimirCorreo() {
        const asunto = String(this._q('#gcAsunto').val() || '').trim();
        const editorEl = typeof this._getEditorElement === 'function'
            ? this._getEditorElement()
            : (this.$editor && this.$editor[0]);
        const cuerpoHtml = editorEl ? editorEl.innerHTML : '';

        const win = window.open('', '_blank', 'width=800,height=600');
        if (!win) {
            window.print();
            return;
        }

        win.document.open();
        win.document.write(`
            <!DOCTYPE html>
            <html lang="es">
            <head>
                <meta charset="utf-8">
                <title>${this._escaparHtml ? this._escaparHtml(asunto || 'Mensaje') : (asunto || 'Mensaje')}</title>
                <style>
                    body { font-family: sans-serif; padding: 24px; color: #0f172a; line-height: 1.5; }
                    h1 { font-size: 1.25rem; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
                    img { max-width: 100%; height: auto; }
                </style>
            </head>
            <body>
                ${asunto ? `<h1>${this._escaparHtml ? this._escaparHtml(asunto) : asunto}</h1>` : ''}
                <div>${cuerpoHtml}</div>
            </body>
            </html>
        `);
        win.document.close();
        win.focus();
        setTimeout(() => {
            win.print();
            win.close();
        }, 120);
    }
});