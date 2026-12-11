/**
 * Adjuntos, imágenes en línea (alineación, tamaño, eliminar + drag & drop) y modal de enlace.
 */
window.__gcArchivosAdjuntos = Array.isArray(window.__gcArchivosAdjuntos) ? window.__gcArchivosAdjuntos : [];
window.__gcImagenesAdjuntas = Array.isArray(window.__gcImagenesAdjuntas) ? window.__gcImagenesAdjuntas : [];

const GC_MAX_ARCHIVO = 25 * 1024 * 1024; // por archivo
const GC_MAX_TOTAL = 35 * 1024 * 1024;   // adjuntos + imágenes
const GC_REGEX_IMG = /\.(jpe?g|png|gif|webp|svg)$/i;

Object.assign(CorreoComposerService.prototype, {
    _escaparHtmlSeguro(texto = '') {
        if (typeof this._escaparHtml === 'function') {
            return this._escaparHtml(texto);
        }
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    _buscarEnComposer(selector) {
        if (typeof this._q === 'function') {
            const $res = this._q(selector);
            if ($res && $res.length) return $res;
        }
        if (this.$aside && this.$aside.length) {
            return this.$aside.find(selector);
        }
        return $(selector);
    },

    _editorEl() {
        if (typeof this._getEditorElement === 'function') {
            const el = this._getEditorElement();
            if (el) return el;
        }
        if (this.$editor && this.$editor.length) {
            return this.$editor[0];
        }
        const $found = this._buscarEnComposer('#gcCuerpo, .gc-rich-editor, [contenteditable="true"]').first();
        return $found.length ? $found[0] : null;
    },

    _maxArchivoBytes() {
        if (typeof this.maxArchivoBytes === 'number' && this.maxArchivoBytes > 0) return this.maxArchivoBytes;
        if (this.config && typeof this.config.maxArchivoBytes === 'number' && this.config.maxArchivoBytes > 0) {
            return this.config.maxArchivoBytes;
        }
        return GC_MAX_ARCHIVO;
    },

    _maxTotalBytes() {
        if (typeof this.maxTotalBytes === 'number' && this.maxTotalBytes > 0) return this.maxTotalBytes;
        if (this.config && typeof this.config.maxTotalBytes === 'number' && this.config.maxTotalBytes > 0) {
            return this.config.maxTotalBytes;
        }
        return GC_MAX_TOTAL;
    },

    _claveArchivo(f) {
        if (!f) return '|0|0';
        const src = f.file || f;
        const nombre = String(src.name || f.nombre || '');
        const tamano = Number(src.size ?? f.tamano ?? f.size ?? 0) || 0;
        const lastMod = Number(src.lastModified ?? f.lastModified ?? 0) || 0;
        return `${nombre}|${tamano}|${lastMod}`;
    },

    _totalBytesAdjuntos() {
        const suma = (lista) => (Array.isArray(lista) ? lista : []).reduce((acc, item) => {
            if (!item) return acc;
            const bytes = Number(
                item.tamano ??
                (item.file && item.file.size) ??
                item.size ??
                item.tamano_bytes ??
                0
            );
            return acc + (Number.isFinite(bytes) && bytes > 0 ? bytes : 0);
        }, 0);

        return suma(window.__gcArchivosAdjuntos) +
            suma(window.__gcImagenesAdjuntas) +
            suma(this.state && this.state.adjuntosGuardados);
    },

    _validarArchivo(file, bytesPendientes = 0) {
        const tamano = Number(file && file.size);
        if (!file || !Number.isFinite(tamano) || tamano <= 0) return 'vacío';

        const maxUnitario = this._maxArchivoBytes();
        if (tamano > maxUnitario) {
            return `supera ${this._formatearTamanoArchivo(maxUnitario)}`;
        }

        const maxTotal = this._maxTotalBytes();
        const pendiente = Number.isFinite(Number(bytesPendientes)) ? Number(bytesPendientes) : 0;
        if (this._totalBytesAdjuntos() + pendiente + tamano > maxTotal) {
            return `excede el total de ${this._formatearTamanoArchivo(maxTotal)}`;
        }
        return null;
    },

    _avisar(msg, tipo = 'warning') {
        if (!msg) return;
        if (window.EnviarCorreoService && typeof window.EnviarCorreoService._mostrarAlerta === 'function') {
            window.EnviarCorreoService._mostrarAlerta(msg, tipo);
        } else if (typeof window.mostrarAlerta === 'function') {
            window.mostrarAlerta(msg, tipo);
        } else {
            console.warn(msg);
        }
    },

    _notificarCambioBorrador(delayMs = 400) {
        const editorEl = this._editorEl();

        if (editorEl) {
            if (!this.state) this.state = {};
            this.state.cuerpoHtml = String(editorEl.innerHTML || '');
        }
        this._sincronizarImagenes();

        const borr = window.BorradoresCorreoService;
        if (borr && typeof borr.programarAutoGuardado === 'function') {
            borr.programarAutoGuardado(delayMs);
        }
    },

    _formatearTamanoArchivo(bytes = 0) {
        const num = Number(bytes);
        if (!Number.isFinite(num) || num <= 0) return '0 B';
        const unidades = ['B', 'KB', 'MB', 'GB', 'TB'];
        const idx = Math.min(unidades.length - 1, Math.floor(Math.log(num) / Math.log(1024)));
        const valor = num / Math.pow(1024, idx);
        return `${valor >= 10 || idx === 0 ? Math.round(valor) : valor.toFixed(1)} ${unidades[idx]}`;
    },

    // Dedupe por id si existe; si no, por nombre + tamaño + fecha.
    _registrarArchivoGlobal(listaGlobal, registro) {
        if (!Array.isArray(listaGlobal) || !registro) return false;
        const existe = listaGlobal.some((item) => {
            if (!item) return false;
            if (item === registro) return true;
            if (registro.id && item.id) return item.id === registro.id;
            return this._claveArchivo(item) === this._claveArchivo(registro);
        });
        if (existe) return false;
        listaGlobal.push(registro);
        return true;
    },

    _eliminarImagenGlobalPorId(imgId) {
        if (!imgId || !Array.isArray(window.__gcImagenesAdjuntas)) return;
        window.__gcImagenesAdjuntas = window.__gcImagenesAdjuntas.filter((it) => it && it.id !== imgId);
    },

    // Quita del registro las imágenes que ya no están en el editor y refleja alineación/tamaño reales.
    _sincronizarImagenes() {
        const editorEl = this._editorEl();
        if (!editorEl || !Array.isArray(window.__gcImagenesAdjuntas)) return;

        const enDom = new Map();
        editorEl.querySelectorAll('.gc-inline-img-wrap[data-img-id]').forEach((wrap) => {
            const id = wrap.getAttribute('data-img-id');
            if (id) enDom.set(id, wrap);
        });

        window.__gcImagenesAdjuntas = window.__gcImagenesAdjuntas.filter((it) => {
            if (!it || !it.id) return false;
            const wrap = enDom.get(it.id);
            if (!wrap) return false;
            const img = wrap.querySelector('img');
            it.alineacion = wrap.classList.contains('is-align-center') ? 'center'
                : (wrap.classList.contains('is-align-right') ? 'right' : 'left');
            it.tamanoPreset = img && img.classList.contains('gc-img-small') ? 'small'
                : (img && img.classList.contains('gc-img-original') ? 'original' : 'medium');
            return true;
        });
    },

    _agregarAdjuntos(files) {
        const lista = Array.from(files || []).filter(Boolean);
        if (!lista.length) return;

        if (!this.state) this.state = {};
        if (!Array.isArray(this.state.adjuntos)) this.state.adjuntos = [];
        if (!Array.isArray(window.__gcArchivosAdjuntos)) window.__gcArchivosAdjuntos = [];

        let agregado = false;
        let bytesPendientes = 0;
        const rechazados = [];

        lista.forEach((file) => {
            const clave = this._claveArchivo(file);
            const duplicado = this.state.adjuntos.some((it) => it && this._claveArchivo(it) === clave);
            if (duplicado) return;

            const motivo = this._validarArchivo(file, bytesPendientes);
            if (motivo) {
                rechazados.push(`${file.name || 'archivo'} (${motivo})`);
                return;
            }

            const tamano = Number(file.size || 0);
            const entry = {
                id: `gc_file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                file,
                nombre: file.name || 'archivo',
                tamano,
                lastModified: Number(file.lastModified || 0),
                tipo: file.type || '',
                esGuardado: false,
                guardado: false,
                enLinea: false
            };
            bytesPendientes += tamano;
            this.state.adjuntos.push(entry);
            this._registrarArchivoGlobal(window.__gcArchivosAdjuntos, entry);
            agregado = true;
        });

        if (rechazados.length) this._avisar(`No se adjuntó: ${rechazados.join(', ')}`);

        this._renderAdjuntos();
        if (typeof this._acomodarComposers === 'function') this._acomodarComposers();
        if (agregado) this._notificarCambioBorrador(400);
    },

    _eliminarAdjunto(index, esGuardado = false) {
        if (!Number.isInteger(index) || index < 0) return;
        if (!this.state) this.state = {};
        if (!Array.isArray(window.__gcArchivosAdjuntos)) window.__gcArchivosAdjuntos = [];
        let eliminado = false;

        if (esGuardado) {
            const l = this.state.adjuntosGuardados;
            if (Array.isArray(l) && index < l.length) {
                l.splice(index, 1);
                eliminado = true;
            }
        } else if (Array.isArray(this.state.adjuntos) && index < this.state.adjuntos.length) {
            const [removido] = this.state.adjuntos.splice(index, 1);
            if (removido) {
                const claveRemovido = this._claveArchivo(removido);
                window.__gcArchivosAdjuntos = window.__gcArchivosAdjuntos.filter((g) => {
                    if (!g || g === removido) return false;
                    if (g.id && removido.id && g.id === removido.id) return false;
                    if (g.file && removido.file && g.file === removido.file) return false;
                    return this._claveArchivo(g) !== claveRemovido;
                });
            }
            eliminado = true;
        }

        this._renderAdjuntos();
        if (typeof this._acomodarComposers === 'function') this._acomodarComposers();
        if (eliminado) this._notificarCambioBorrador(400);
    },

    _renderAdjuntos() {
        const $area = this._buscarEnComposer('#gcAttachmentsArea');
        if (!$area.length) return;
        if (!this.state) this.state = {};

        const guardados = (Array.isArray(this.state.adjuntosGuardados) ? this.state.adjuntosGuardados : [])
            .map((a, idx) => ({ a, idx }))
            .filter(({ a }) => a && !a.es_inline)
            .map(({ a, idx }) => {
                const bytes = a.tamano ?? a.size ?? a.tamano_bytes ?? 0;
                return {
                    nombre: a.nombre || a.name || a.nombre_original || a.archivo || `adjunto_${idx + 1}`,
                    tamano: bytes,
                    tamanoTexto: a.tamano_texto || this._formatearTamanoArchivo(bytes),
                    index: idx,
                    esGuardado: true
                };
            });

        const nuevos = (Array.isArray(this.state.adjuntos) ? this.state.adjuntos : [])
            .map((a, idx) => {
                if (!a || a.enLinea) return null;
                const f = a.file || null;
                const tam = a.tamano ?? (f && f.size) ?? a.size ?? 0;
                return {
                    nombre: a.nombre || (f && f.name) || a.name || `archivo_${idx + 1}`,
                    tamano: tam,
                    tamanoTexto: a.tamano_texto || this._formatearTamanoArchivo(tam),
                    index: idx,
                    esGuardado: false
                };
            })
            .filter(Boolean);

        const todos = [...guardados, ...nuevos];
        if (!todos.length) {
            $area.hide().empty();
            return;
        }

        const html = todos.map((item) => `
            <div class="rounded-8 bg-gray-200 p-2 flex gap-2 justify-between items-center gc-attachment-item" data-index="${item.index}" data-saved="${item.esGuardado ? '1' : '0'}">
                <div class="fw-600 fs-3 min-w-0 text-truncate">
                    <span>${this._escaparHtmlSeguro(item.nombre)}</span>
                </div>
                <div class="flex justify-center items-center gap-3 shrink-0">
                    <span class="fw-600 fs-3 text-brand">${this._escaparHtmlSeguro(item.tamanoTexto)}</span>
                    <a role="button" tabindex="0" class="btn w-20 h-20 btn-ghost p-1 rounded-md flex-center cursor-pointer gc-remove-attachment" data-index="${item.index}" data-saved="${item.esGuardado ? '1' : '0'}" title="Quitar archivo">
                        <i class="ph ph-x fs-3"></i>
                    </a>
                </div>
            </div>
        `).join('');

        $area.html(html).css('display', 'flex');
    },

    _crearWrapperImagen(src, alt = 'Imagen', align = 'left', size = 'medium', imgId = '') {
        const alignClass = ['left', 'center', 'right'].includes(align) ? `is-align-${align}` : 'is-align-left';
        const sizeClass = ['small', 'medium', 'original'].includes(size) ? `gc-img-${size}` : 'gc-img-medium';
        const safeSrc = this._escaparHtmlSeguro(src);
        const safeAlt = this._escaparHtmlSeguro(alt);
        const safeId = this._escaparHtmlSeguro(imgId);

        return `
            <span class="gc-inline-img-wrap ${alignClass}" contenteditable="false" draggable="true" data-img-id="${safeId}">
                <img src="${safeSrc}" alt="${safeAlt}" class="${sizeClass}" draggable="false">
                <div class="gc-img-toolbar" contenteditable="false">
                    <button type="button" class="gc-img-icon ${align === 'left' ? 'is-active' : ''}" data-img-align="left" title="Alinear izquierda"><i class="vf-ic_fluent_text_align_left_24_filled"></i></button>
                    <button type="button" class="gc-img-icon ${align === 'center' ? 'is-active' : ''}" data-img-align="center" title="Centrar"><i class="vf-ic_fluent_text_align_center_24_filled"></i></button>
                    <button type="button" class="gc-img-icon ${align === 'right' ? 'is-active' : ''}" data-img-align="right" title="Alinear derecha"><i class="vf-ic_fluent_text_align_right_24_filled"></i></button>
                    <span class="gc-img-sep"></span>
                    <button type="button" class="gc-img-pill ${size === 'small' ? 'is-active' : ''}" data-img-size="small" title="Pequeña">P</button>
                    <button type="button" class="gc-img-pill ${size === 'medium' ? 'is-active' : ''}" data-img-size="medium" title="Mediana">M</button>
                    <button type="button" class="gc-img-pill ${size === 'original' ? 'is-active' : ''}" data-img-size="original" title="Original">G</button>
                    <span class="gc-img-sep"></span>
                    <button type="button" class="gc-img-icon gc-img-del" data-img-action="delete" title="Eliminar imagen"><i class="ph ph-trash"></i></button>
                </div>
            </span>
        `;
    },

    _asegurarToolbarsImagenes() {
        const editorEl = this._editorEl();
        if (!editorEl) return;

        $(editorEl).find('.gc-inline-img-wrap').each((_, wrap) => {
            const $wrap = $(wrap);
            $wrap.attr({ contenteditable: 'false', draggable: 'true' });
            const $img = $wrap.find('img').first();
            if (!$img.length) return;
            $img.attr('draggable', 'false');

            if (!$wrap.find('.gc-img-toolbar').length) {
                const align = $wrap.hasClass('is-align-center')
                    ? 'center'
                    : ($wrap.hasClass('is-align-right') ? 'right' : 'left');
                const size = $img.hasClass('gc-img-small')
                    ? 'small'
                    : ($img.hasClass('gc-img-original') ? 'original' : 'medium');
                const src = $img.attr('src') || '';
                const alt = $img.attr('alt') || 'Imagen';
                const imgId = $wrap.attr('data-img-id') || '';
                $wrap.replaceWith(this._crearWrapperImagen(src, alt, align, size, imgId));
            }
        });
    },

    _leerComoDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev && ev.target ? String(ev.target.result || '') : '');
            reader.onerror = () => reject(reader.error || new Error('No se pudo leer la imagen'));
            reader.readAsDataURL(file);
        });
    },

    _insertarNodoEnCursor(editorEl, node) {
        const sel = window.getSelection ? window.getSelection() : null;
        let insertado = false;

        if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (editorEl.contains(range.commonAncestorContainer)) {
                range.deleteContents();
                range.insertNode(node);
                const after = document.createRange();
                after.setStartAfter(node);
                after.collapse(true);
                sel.removeAllRanges();
                sel.addRange(after);
                insertado = true;
            }
        }
        if (!insertado) {
            editorEl.appendChild(node);
            if (sel) {
                const after = document.createRange();
                after.setStartAfter(node);
                after.collapse(true);
                sel.removeAllRanges();
                sel.addRange(after);
            }
        }
    },

    async _insertarImagenes(files) {
        const lista = Array.from(files || []).filter((f) =>
            f && (/^image\//i.test(f.type || '') || GC_REGEX_IMG.test(f.name || '')));
        if (!lista.length) return;

        if (!Array.isArray(window.__gcImagenesAdjuntas)) window.__gcImagenesAdjuntas = [];

        const editorEl = this._editorEl();
        if (!editorEl) return;

        if (typeof this._restaurarSeleccionEditor === 'function') this._restaurarSeleccionEditor();

        let bytesPendientes = 0;
        let insertoAlguna = false;
        const rechazados = [];

        // Secuencial: conserva el orden en que el usuario eligió las imágenes.
        for (let i = 0; i < lista.length; i++) {
            const file = lista[i];
            const motivo = this._validarArchivo(file, bytesPendientes);
            if (motivo) {
                rechazados.push(`${file.name || 'imagen'} (${motivo})`);
                continue;
            }

            let src = '';
            try {
                src = await this._leerComoDataURL(file);
            } catch (err) {
                rechazados.push(`${file.name || 'imagen'} (no se pudo leer)`);
                continue;
            }
            if (!src) continue;

            const imgId = `gc_img_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`;
            const tamano = Number(file.size || 0);
            bytesPendientes += tamano;

            this._registrarArchivoGlobal(window.__gcImagenesAdjuntas, {
                id: imgId,
                file,
                nombre: file.name || 'imagen',
                tamano,
                lastModified: Number(file.lastModified || 0),
                tipo: file.type || 'image/*',
                src,
                alineacion: 'left',
                tamanoPreset: 'medium',
                esGuardado: false,
                guardado: false,
                enLinea: true
            });

            const $nuevoWrap = $('<div>')
                .html(this._crearWrapperImagen(src, file.name || 'Imagen', 'left', 'medium', imgId))
                .find('.gc-inline-img-wrap').first();
            if (!$nuevoWrap.length) continue;

            editorEl.focus();
            this._insertarNodoEnCursor(editorEl, $nuevoWrap[0]);
            this._asegurarToolbarsImagenes();
            if (typeof this._guardarSeleccionEditor === 'function') this._guardarSeleccionEditor();
            insertoAlguna = true;
        }

        if (rechazados.length) this._avisar(`No se insertó: ${rechazados.join(', ')}`);
        if (insertoAlguna) this._notificarCambioBorrador(500);
    },

    _normalizarUrlEnlace(rawUrl) {
        const limpio = String(rawUrl || '').trim();
        if (!limpio) return null;
        if (/^(javascript|data|vbscript):/i.test(limpio)) return null;
        if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(limpio)) return limpio;
        return `https://${limpio}`;
    },

    _insertarEnlaceEnCursor(href, etiqueta) {
        const editorEl = this._editorEl();
        if (!editorEl || !href) return;

        if (typeof this._restaurarSeleccionEditor === 'function') {
            this._restaurarSeleccionEditor();
        }
        editorEl.focus();

        const linkEl = document.createElement('a');
        linkEl.href = href;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.style.color = '#1a73e8';
        linkEl.style.textDecoration = 'underline';
        linkEl.textContent = etiqueta || href;

        this._insertarNodoEnCursor(editorEl, linkEl);

        if (typeof this._guardarSeleccionEditor === 'function') {
            this._guardarSeleccionEditor();
        }
        this._notificarCambioBorrador(400);
    },

    _abrirModalEnlace() {
        if (typeof this._guardarSeleccionEditor === 'function') {
            this._guardarSeleccionEditor();
        }

        $('#gcLinkModalBackdrop').remove();
        $(document).off('keydown.gcLinkModal');

        const sel = window.getSelection ? window.getSelection() : null;
        const textoSeleccionado = sel && !sel.isCollapsed ? sel.toString().trim() : '';

        const modalHtml = `
            <div id="gcLinkModalBackdrop" class="gc-link-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gcLinkModalTitle">
                <div class="gc-link-modal-card">
                    <div class="gc-link-modal-header">
                        <span id="gcLinkModalTitle" class="gc-link-modal-title">Insertar enlace</span>
                        <button type="button" id="gcLinkModalClose" class="gc-link-modal-close" aria-label="Cerrar">&times;</button>
                    </div>
                    <form id="gcLinkModalForm" class="gc-link-modal-body">
                        <label class="gc-link-label" for="gcLinkUrlInput">URL</label>
                        <input type="text" id="gcLinkUrlInput" class="gc-link-input" placeholder="https://ejemplo.com" required autocomplete="off">

                        <label class="gc-link-label" for="gcLinkTextInput">Texto a mostrar (opcional)</label>
                        <input type="text" id="gcLinkTextInput" class="gc-link-input" placeholder="Texto del enlace" value="${this._escaparHtmlSeguro(textoSeleccionado)}" autocomplete="off">

                        <div class="gc-link-modal-footer">
                            <button type="button" id="gcLinkModalCancel" class="gc-link-btn-secondary">Cancelar</button>
                            <button type="submit" id="gcLinkModalConfirm" class="gc-link-btn-primary">Insertar</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        $('body').append(modalHtml);

        const $backdrop = $('#gcLinkModalBackdrop');
        const $urlInput = $('#gcLinkUrlInput');
        setTimeout(() => $urlInput.trigger('focus'), 20);

        const cerrarModal = () => {
            $(document).off('keydown.gcLinkModal');
            $backdrop.remove();
            if (typeof this._restaurarSeleccionEditor === 'function') {
                this._restaurarSeleccionEditor();
            }
        };

        $backdrop.on('click', (e) => {
            if ($(e.target).is('#gcLinkModalBackdrop, #gcLinkModalClose, #gcLinkModalCancel')) {
                cerrarModal();
            }
        });

        $(document).on('keydown.gcLinkModal', (e) => {
            if (e.key === 'Escape') cerrarModal();
        });

        $('#gcLinkModalForm').on('submit', (e) => {
            e.preventDefault();
            $(document).off('keydown.gcLinkModal');

            const rawUrl = String($urlInput.val() || '').trim();
            const texto = String($('#gcLinkTextInput').val() || '').trim();
            $backdrop.remove();

            const href = this._normalizarUrlEnlace(rawUrl);
            if (!href) {
                this._avisar('La URL ingresada no es válida.');
                return;
            }
            this._insertarEnlaceEnCursor(href, texto || href);
        });
    },

    _bindMediaAndLinkEvents(ns = '.gcMedia') {
        const $fileInput = (this.$fileInput && this.$fileInput.length) ? this.$fileInput : this._buscarEnComposer('#gcFileInput');
        const $imageInput = (this.$imageInput && this.$imageInput.length) ? this.$imageInput : this._buscarEnComposer('#gcImageInput');
        const $editor = (this.$editor && this.$editor.length) ? this.$editor : this._buscarEnComposer('#gcCuerpo');
        const $dropZone = this._buscarEnComposer('#gcDropZone');
        const $scope = (this.$aside && this.$aside.length) ? this.$aside : $(document);

        // Evita handlers duplicados si se vuelve a enlazar.
        if ($fileInput.length) $fileInput.off('change' + ns);
        if ($imageInput.length) $imageInput.off('change' + ns);
        if ($dropZone.length) $dropZone.off(ns);
        if ($editor.length) {
            $editor.off('click' + ns + ' dragstart' + ns + ' dragend' + ns + ' input' + ns + ' cut' + ns + ' paste' + ns + ' keyup' + ns);
        }
        $scope
            .off('click' + ns, '#gcBtnAttach')
            .off('click' + ns, '.gc-remove-attachment')
            .off('click' + ns, '#gcBtnImage')
            .off('click' + ns, '#gcBtnLink')
            .off('mousedown' + ns, '.gc-img-toolbar button')
            .off('click' + ns, '.gc-img-toolbar button');

        // Adjuntar archivos
        $scope.on('click' + ns, '#gcBtnAttach', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if ($fileInput.length) $fileInput.val('').trigger('click');
        });

        $fileInput.on('change' + ns, (e) => {
            const files = e.target && e.target.files ? Array.from(e.target.files) : [];
            $(e.target).val('');
            if (files.length) this._agregarAdjuntos(files);
        });

        // Quitar adjunto
        $scope.on('click' + ns, '.gc-remove-attachment', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $btn = $(e.currentTarget);
            this._eliminarAdjunto(Number($btn.attr('data-index')), $btn.attr('data-saved') === '1');
        });

        // Insertar imágenes
        $scope.on('click' + ns, '#gcBtnImage', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof this._guardarSeleccionEditor === 'function') this._guardarSeleccionEditor();
            if ($imageInput.length) $imageInput.val('').trigger('click');
        });

        $imageInput.on('change' + ns, (e) => {
            const files = e.target && e.target.files ? Array.from(e.target.files) : [];
            $(e.target).val('');
            if (files.length) this._insertarImagenes(files);
        });

        // Modal de enlace
        $scope.on('click' + ns, '#gcBtnLink', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._abrirModalEnlace();
        });

        // Seleccionar imagen
        $editor.on('click' + ns, '.gc-inline-img-wrap', (e) => {
            const $wrap = $(e.currentTarget);
            $editor.find('.gc-inline-img-wrap').not($wrap).removeClass('is-selected');
            $wrap.addClass('is-selected');
        });

        // Mantiene el registro limpio si se borra/corta/pega una imagen con el teclado.
        $editor.on('input' + ns + ' cut' + ns + ' paste' + ns + ' keyup' + ns, () => {
            clearTimeout(this._tSyncImg);
            this._tSyncImg = setTimeout(() => this._sincronizarImagenes(), 250);
        });

        // No perder foco/selección al pulsar la barra de imagen
        $scope.on('mousedown' + ns, '.gc-img-toolbar button', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        // Acciones de la barra de imagen (alinear, tamaño, borrar)
        $scope.on('click' + ns, '.gc-img-toolbar button', (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            const $btn = $(e.currentTarget);
            const $wrap = $btn.closest('.gc-inline-img-wrap');
            if (!$wrap.length) return;
            const $img = $wrap.find('img').first();
            const imgId = $wrap.attr('data-img-id') || '';

            const align = $btn.attr('data-img-align');
            const size = $btn.attr('data-img-size');
            const action = $btn.attr('data-img-action');

            if (align && ['left', 'center', 'right'].includes(align)) {
                $wrap.removeClass('is-align-left is-align-center is-align-right').addClass(`is-align-${align}`);
                $btn.siblings('[data-img-align]').removeClass('is-active');
                $btn.addClass('is-active');
            }

            if (size && ['small', 'medium', 'original'].includes(size) && $img.length) {
                $img.removeClass('gc-img-small gc-img-medium gc-img-original').addClass(`gc-img-${size}`);
                $btn.siblings('[data-img-size]').removeClass('is-active');
                $btn.addClass('is-active');
            }

            if (action === 'delete') {
                this._eliminarImagenGlobalPorId(imgId);
                $wrap.remove();
            }

            if (typeof this._guardarSeleccionEditor === 'function') this._guardarSeleccionEditor();
            this._notificarCambioBorrador(400);
        });

        // Drag & drop: mover imagen dentro del editor + archivos desde el equipo
        let $draggedImgWrap = null;

        $editor.on('dragstart' + ns, '.gc-inline-img-wrap', (e) => {
            $draggedImgWrap = $(e.currentTarget).addClass('is-selected is-dragging');
            const dt = e.originalEvent && e.originalEvent.dataTransfer;
            if (dt) {
                dt.effectAllowed = 'move';
                dt.setData('text/plain', 'gc-inline-img');
            }
        });

        $editor.on('dragend' + ns, '.gc-inline-img-wrap', (e) => {
            $(e.currentTarget).removeClass('is-dragging');
            $draggedImgWrap = null;
        });

        if ($dropZone.length) {
            $dropZone.on('dragover' + ns + ' dragenter' + ns, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });

            $dropZone.on('drop' + ns, (e) => {
                e.preventDefault();
                e.stopPropagation();

                const dt = e.originalEvent && e.originalEvent.dataTransfer;
                const files = dt && dt.files ? Array.from(dt.files) : [];

                if (files.length) {
                    const esImg = (f) => /^image\//i.test(f.type || '') || GC_REGEX_IMG.test(f.name || '');
                    const imgFiles = files.filter(esImg);
                    const docFiles = files.filter((f) => !esImg(f));
                    if (imgFiles.length) this._insertarImagenes(imgFiles);
                    if (docFiles.length) this._agregarAdjuntos(docFiles);
                    return;
                }

                if ($draggedImgWrap && $draggedImgWrap.length) {
                    $draggedImgWrap.removeClass('is-dragging');
                    const targetImg = $(e.target).closest('.gc-inline-img-wrap')[0];
                    if (targetImg && targetImg !== $draggedImgWrap[0]) {
                        $draggedImgWrap.insertBefore(targetImg);
                    } else {
                        const targetBlock = $(e.target).closest('p, div, blockquote, li')[0];
                        if (targetBlock && $editor[0].contains(targetBlock) && targetBlock !== $editor[0]) {
                            $draggedImgWrap.appendTo(targetBlock);
                        } else {
                            $draggedImgWrap.appendTo($editor);
                        }
                    }
                    $draggedImgWrap = null;
                    if (typeof this._guardarSeleccionEditor === 'function') this._guardarSeleccionEditor();
                    this._notificarCambioBorrador(400);
                }
            });
        }
    }
});