class ImageGalleryManager {
    constructor(contenedorId, config = {}) {
        this.$wrapper = $(`#${contenedorId}`);
        if (!this.$wrapper.length) {
            console.error(`ImageGalleryManager: Contenedor #${contenedorId} no encontrado.`);
            return;
        }

        this.$wrapper.css({ 'width': '100%', 'flex': '1 1 100%' });

        this.size = config.size || '120px';
        this.maxFiles = Number(config.maxFiles) || 12;
        this.allowUrlDownload = config.allowUrlDownload !== false;
        this.proxyUrl = config.proxyUrl || '../../../src/controllers/php/controllers/imagenes.php';
        this.proxyAccion = config.proxyAccion || 'descargar_imagen_desde_url';
        this.imagenesSubidas = [];
        this.namespace = `.gallery_${Math.random().toString(36).slice(2, 8)}`;
        this.idInput = `input-${Math.random().toString(36).slice(2, 10)}`;
        this.idModal = `modal-origen-${Math.random().toString(36).slice(2, 10)}`;

        this.$fileInput = $(`<input type="file" id="${this.idInput}" multiple accept="image/*" class="d-none hidden">`).appendTo('body');
        this.$modal = $(`
            <div id="${this.idModal}"
                 style="display:none; position:fixed; inset:0; z-index:9999; background:rgba(15,23,42,0.55); align-items:center; justify-content:center; padding:16px;">
                <div style="width:100%; max-width:440px; background:#fff; border-radius:16px; box-shadow:0 20px 45px rgba(0,0,0,0.2); overflow:hidden;">
                    <div style="display:flex; align-items:center; justify-content:space-between; padding:14px 18px; border-bottom:1px solid #e5e7eb;">
                        <h6 style="margin:0; font-weight:700; color:#0f172a;">Agregar imagen</h6>
                        <button type="button" class="js-modal-cerrar"
                                style="border:none; background:transparent; font-size:20px; line-height:1; cursor:pointer; color:#64748b;">&times;</button>
                    </div>
                    <div style="padding:18px; display:flex; flex-direction:column; gap:14px;">
                        <button type="button" class="btn btn-primary js-elegir-local w-p-100"
                                style="padding:10px 14px; border-radius:10px; font-weight:600;">
                            Cargar desde dispositivo (Local)
                        </button>

                        ${this.allowUrlDownload ? `
                            <div style="border-top:1px solid #e5e7eb; padding-top:14px; display:flex; flex-direction:column; gap:8px;">
                                <label style="font-size:13px; font-weight:600; color:#334155; margin:0;">
                                    O descargar desde internet (URL)
                                </label>
                                <input type="url"
                                       class="form-control form-control-sm js-modal-url-input"
                                       placeholder="https://ejemplo.com/imagen.jpg"
                                       autocomplete="off">
                                <button type="button" class="btn btn-secondary btn-sm js-modal-descargar-url"
                                        style="padding:8px 12px; border-radius:10px; font-weight:600;">
                                    Descargar y agregar
                                </button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `).appendTo('body');

        this.init();
    }

    init() {
        this.$wrapper.html(`
            <div class="w-p-100 h-20 flex justify-end items-center mb-2">
                <span class="fw-600 fs-2 text-blue-03618d js-contador-info">0 de ${this.maxFiles} imágenes subidas</span>
            </div>
            <div class="uploader-body" style="width: 100%; overflow-x: auto;">
                <div class="flex flex-wrap p-3 box-sizing js-galeria-fotos" style="gap: 15px;"></div>
            </div>
        `);

        this.InitEvents();
        this.RenderizarGaleria();
    }

    notificar(mensaje, esExito = false, cerrarModalEnError = true) {
        if (!esExito && cerrarModalEnError) {
            this.cerrarModalOrigen();
        }

        if (typeof MostrarAlerta === 'function') {
            MostrarAlerta(mensaje, 300, Boolean(esExito));
        } else if (typeof MostrarMensaje === 'function') {
            MostrarMensaje(mensaje, Boolean(esExito), false, false);
        } else {
            console.log(mensaje);
        }
    }

    generarId() {
        return `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    }

    normalizarMetaGaleria() {
        this.imagenesSubidas = this.imagenesSubidas.map((item, idx) => ({
            ...item,
            orden: idx,
            esPortada: idx === 0
        }));
    }

    abrirModalOrigen() {
        if (this.imagenesSubidas.length >= this.maxFiles) {
            this.notificar(`Máximo ${this.maxFiles} fotos permitidas.`, false);
            return;
        }
        this.$modal.find('.js-modal-url-input').val('');
        this.$modal.css('display', 'flex');
        setTimeout(() => {
            this.$modal.find('.js-modal-url-input').trigger('focus');
        }, 50);
    }

    cerrarModalOrigen() {
        if (this.$modal && this.$modal.length) {
            this.$modal.css('display', 'none');
        }
    }

    InitEvents() {
        this.$wrapper.off(this.namespace);
        this.$modal.off(this.namespace);
        $(document).off(this.namespace);

        this.$wrapper.on(`click${this.namespace}`, '.btn-subir', (e) => {
            e.preventDefault();
            if (!this.allowUrlDownload) {
                if (this.imagenesSubidas.length < this.maxFiles) {
                    this.$fileInput.trigger('click');
                } else {
                    this.notificar(`Máximo ${this.maxFiles} fotos permitidas.`, false);
                }
                return;
            }
            this.abrirModalOrigen();
        });

        this.$wrapper.on(`click${this.namespace}`, '.btn-del', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = String($(e.currentTarget).attr('data-id') || '');
            this.EliminarImagen(id);
        });

        this.$modal.on(`click${this.namespace}`, '.js-modal-cerrar', () => {
            this.cerrarModalOrigen();
        });

        this.$modal.on(`click${this.namespace}`, (e) => {
            if (e.target === this.$modal[0]) {
                this.cerrarModalOrigen();
            }
        });

        $(document).on(`keydown${this.namespace}`, (e) => {
            if (e.key === 'Escape' && this.$modal.css('display') !== 'none') {
                this.cerrarModalOrigen();
            }
        });

        this.$modal.on(`click${this.namespace}`, '.js-elegir-local', () => {
            this.cerrarModalOrigen();
            this.$fileInput.trigger('click');
        });

        this.$modal.on(`click${this.namespace}`, '.js-modal-descargar-url', async () => {
            const $input = this.$modal.find('.js-modal-url-input');
            const urlTexto = String($input.val() || '').trim();
            if (!urlTexto) {
                this.notificar('Ingresa la URL de una imagen.', false);
                return;
            }

            const $btn = this.$modal.find('.js-modal-descargar-url');
            $btn.prop('disabled', true).text('Descargando...');

            try {
                const agregada = await this.agregarDesdeUrl(urlTexto);
                if (agregada) {
                    this.cerrarModalOrigen();
                }
            } finally {
                $btn.prop('disabled', false).text('Descargar y agregar');
            }
        });

        this.$modal.on(`keydown${this.namespace}`, '.js-modal-url-input', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.$modal.find('.js-modal-descargar-url').trigger('click');
            }
        });

        this.$fileInput.off('change').on('change', (e) => {
            this.ManejarArchivos(e.target.files);
            $(e.target).val('');
        });
    }

    leerArchivoComoDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev.target?.result || '');
            reader.onerror = () => reject(new Error(`No se pudo leer el archivo ${file.name}`));
            reader.readAsDataURL(file);
        });
    }

    async ManejarArchivos(files) {
        if (!files || files.length === 0) return;

        const espacioDisponible = this.maxFiles - this.imagenesSubidas.length;
        if (espacioDisponible <= 0) {
            this.notificar(`Máximo ${this.maxFiles} fotos permitidas.`, false);
            return;
        }

        const candidatos = Array.from(files).filter((file) => {
            if (!file || !(file instanceof File)) return false;
            if (file.type && !file.type.startsWith('image/')) return false;

            const esDuplicado = this.imagenesSubidas.some(
                (img) => img.file && img.file.name === file.name && img.file.size === file.size
            );
            return !esDuplicado;
        }).slice(0, espacioDisponible);

        if (candidatos.length === 0) return;

        for (const file of candidatos) {
            try {
                const preview = await this.leerArchivoComoDataUrl(file);
                this.imagenesSubidas.push({
                    id: this.generarId(),
                    file,
                    preview,
                    nombreArchivo: file.name,
                    esExistente: false,
                    nuevo: true
                });
            } catch (err) {
                console.error(err);
                this.notificar(`No se pudo cargar el archivo ${file.name}.`, false);
            }
        }

        this.normalizarMetaGaleria();
        this.RenderizarGaleria();
    }

    validarUrlImagen(urlStr) {
        try {
            const parsed = new URL(String(urlStr).trim());
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                return null;
            }
            return parsed.toString();
        } catch (_err) {
            return null;
        }
    }

    inferirNombreDesdeUrl(urlStr, mimeType = '') {
        try {
            const parsed = new URL(urlStr);
            const base = decodeURIComponent(parsed.pathname.split('/').pop() || '').trim();
            const extPorMime = {
                'image/jpeg': 'jpg',
                'image/jpg': 'jpg',
                'image/png': 'png',
                'image/webp': 'webp',
                'image/gif': 'gif',
                'image/svg+xml': 'svg',
                'image/avif': 'avif'
            };
            const extFallback = extPorMime[mimeType.toLowerCase()] || 'jpg';

            if (!base || !/\.[a-zA-Z0-9]{2,5}$/.test(base)) {
                return `imagen_url_${Date.now()}.${extFallback}`;
            }
            return base.slice(0, 120);
        } catch (_err) {
            return `imagen_url_${Date.now()}.jpg`;
        }
    }

    base64ToFile(base64Str, nombreArchivo, mimeType = 'image/jpeg') {
        const limpio = String(base64Str).includes(',')
            ? String(base64Str).split(',').pop()
            : String(base64Str);
        const binStr = atob(limpio);
        const len = binStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binStr.charCodeAt(i);
        }
        return new File([bytes], nombreArchivo, {
            type: mimeType,
            lastModified: Date.now()
        });
    }

    async agregarDesdeUrl(urlImagen, opciones = {}) {
        const {
            proxyUrl = this.proxyUrl,
            accion = this.proxyAccion
        } = opciones;

        if (this.imagenesSubidas.length >= this.maxFiles) {
            this.notificar(`Máximo ${this.maxFiles} fotos permitidas.`, false);
            return false;
        }

        const urlLimpia = this.validarUrlImagen(urlImagen);
        if (!urlLimpia) {
            this.notificar('La URL no es válida. Debe iniciar con http:// o https://.', false);
            return false;
        }

        if (!window.AjaxService || typeof window.AjaxService.enviar !== 'function') {
            this.notificar('AjaxService no está disponible para descargar la imagen.', false);
            return false;
        }

        try {
            const resp = await window.AjaxService.enviar(
                proxyUrl,
                {
                    accion,
                    url: urlLimpia
                },
                false
            );

            const info = resp?.data || resp || {};
            if (!resp || resp.ok === false || !info.base64) {
                this.notificar(resp?.mensaje || 'No se pudo descargar la imagen desde la URL.', false);
                return false;
            }

            const mimeType = String(info.mime || 'image/jpeg').toLowerCase();
            if (!mimeType.startsWith('image/')) {
                this.notificar('El enlace no devolvió una imagen válida.', false);
                return false;
            }

            const nombreArchivo = info.nombre || this.inferirNombreDesdeUrl(urlLimpia, mimeType);
            const archivo = this.base64ToFile(info.base64, nombreArchivo, mimeType);
            const preview = await this.leerArchivoComoDataUrl(archivo);

            const yaExisteArchivo = this.imagenesSubidas.some(
                (img) => img.file && img.file.name === archivo.name && img.file.size === archivo.size
            );
            if (yaExisteArchivo) {
                this.notificar('Esa imagen ya está agregada en la galería.', false);
                return false;
            }

            this.imagenesSubidas.push({
                id: this.generarId(),
                file: archivo,
                preview,
                nombreArchivo,
                esExistente: false,
                nuevo: true
            });

            this.normalizarMetaGaleria();
            this.RenderizarGaleria();
            return true;
        } catch (err) {
            console.error('Error en agregarDesdeUrl vía AjaxService:', err);
            this.notificar(err?.mensaje || 'No se pudo descargar la imagen desde la URL.', false);
            return false;
        }
    }

    EliminarImagen(id) {
        this.imagenesSubidas = this.imagenesSubidas.filter((img) => String(img.id) !== String(id));
        this.normalizarMetaGaleria();
        this.RenderizarGaleria();
    }

    RenderizarGaleria() {
        const $galeria = this.$wrapper.find('.js-galeria-fotos');
        this.$wrapper.find('.js-contador-info').text(`${this.imagenesSubidas.length} de ${this.maxFiles} imágenes subidas`);
        $galeria.empty();

        if (this.imagenesSubidas.length < this.maxFiles) {
            $galeria.append(`
                <a class="btn btn-subir flex items-center cursor-pointer shadow-sm justify-center"
                   style="width:${this.size}; height:${this.size}; min-width:${this.size}; border: 2px dashed #3b82f6; border-radius: 16px; background: #eff6ff; transition: 0.3s; flex-shrink: 0;">
                    <i class="icon fs-4 vf-ic_fluent_add_24_filled flex justify-center items-center"></i>
                </a>
            `);
        }

        this.imagenesSubidas.forEach((img, index) => {
            $galeria.append(`
                <div class="thumb-container position-relative shadow-sm boton-con-div-oculto" data-id="${img.id}"
                     style="width:${this.size}; height:${this.size}; min-width:${this.size}; border-radius: 16px; overflow:hidden; cursor:grab; border: 2px solid #fff; flex-shrink: 0;">
                    <img src="${img.preview}" alt="${img.nombreArchivo || 'Imagen de producto'}" style="width:100%; height:100%; object-fit:cover;">

                    <a class="w-30 btn-del h-30 position-absolute text-white btn-option div-oculto rounded-full flex justify-center items-center"
                       style="right:5px; top:5px; background:rgba(239,68,68,0.9); cursor:pointer;" data-id="${img.id}">
                        <i class="icon fs-4 vf-ic_fluent_delete_24_filled flex justify-center items-center"></i>
                    </a>

                    ${index === 0 ? `<div class="position-absolute bottom-0 start-0 w-p-100 bg-black text-white text-center py-1 fw-bold" style="opacity:0.8; font-size: 10px; letter-spacing: 0.5px;">PORTADA</div>` : ''}
                </div>
            `);
        });

        this.InitSortable();
    }

    InitSortable() {
        const el = this.$wrapper.find('.js-galeria-fotos')[0];
        if (!el || typeof Sortable === 'undefined') return;

        if (el._sortable) {
            el._sortable.destroy();
        }

        el._sortable = Sortable.create(el, {
            animation: 300,
            filter: '.btn-subir',
            ghostClass: 'opacity-50',
            onEnd: () => {
                const nuevoOrden = [];
                this.$wrapper.find('.thumb-container').each((_, container) => {
                    const id = String($(container).attr('data-id') || '');
                    const img = this.imagenesSubidas.find((i) => String(i.id) === id);
                    if (img) nuevoOrden.push(img);
                });
                this.imagenesSubidas = nuevoOrden;
                this.normalizarMetaGaleria();
                this.RenderizarGaleria();
            }
        });
    }

    cargarImagenesExistentes(items) {
        if (!Array.isArray(items)) return;

        items.forEach((item) => {
            if (this.imagenesSubidas.length >= this.maxFiles) return;

            const esObjeto = item && typeof item === 'object';
            const urlPreview = esObjeto
                ? (item.preview || item.archivoGuardado || '')
                : String(item || '');

            if (!urlPreview) return;

            this.imagenesSubidas.push({
                id: esObjeto && item.id ? String(item.id) : this.generarId(),
                file: null,
                preview: urlPreview,
                nombreArchivo: esObjeto ? (item.nombreArchivo || null) : null,
                archivoGuardado: esObjeto ? (item.archivoGuardado || null) : null,
                esExistente: true,
                nuevo: false
            });
        });

        this.normalizarMetaGaleria();
        this.RenderizarGaleria();
    }

    getFiles() {
        return this.imagenesSubidas
            .map((i) => i.file)
            .filter((f) => f instanceof File);
    }

    getAllData() {
        return this.imagenesSubidas;
    }

    destroy() {
        this.$wrapper.off(this.namespace);
        this.$modal.off(this.namespace);
        $(document).off(this.namespace);
        this.$fileInput.remove();
        this.$modal.remove();
        this.$wrapper.empty();
    }
}