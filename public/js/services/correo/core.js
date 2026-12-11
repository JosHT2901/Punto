/**
 * CorreoComposerService — NÚCLEO
 * Define la clase, su configuración/estado y utilidades básicas.
 * Los demás archivos agregan métodos con Object.assign(CorreoComposerService.prototype, {...}).
 * >>> Este archivo debe cargarse PRIMERO. <<<
 */
class CorreoComposerService {
    constructor(options = {}) {
        this.config = Object.assign({
            containerSelector: 'body',
            urlEnviar: 'api/correo_enviar.php',
            urlBorradores: 'controllers/borradores.php',
            urlGuardarBorrador: 'controllers/borradores.php',
            urlObtenerBorrador: 'controllers/borradores.php',
            maxFileSizeMb: 25,        // por archivo
            maxTotalSizeMb: 35,       // adjuntos + imágenes
            autoSaveDelayMs: 2500,
            contactos: [],
            onEnviado: null,
            onBorradorGuardado: null,
            onAbrirContactos: null
        }, options);

        this.state = {
            borradorId: null,
            asunto: '',
            cuerpoHtml: '',
            minimizado: false,
            maximizado: false,
            abierto: false,
            mostrarCc: false,
            mostrarCco: false,
            mostrarResponderA: false,
            enviando: false,
            guardando: false,
            recipients: {
                para: [],
                cc: [],
                cco: [],
                replyTo: []
            },
            adjuntos: [],
            adjuntosGuardados: [],
            // Copia para no mutar el arreglo que pasó el llamador.
            contactos: Array.isArray(this.config.contactos) ? this.config.contactos.slice() : [],
            contactoCampoActivo: 'para'
        };

        this._autoSaveTimer = null;
        this._savedRange = null;
        this._inicializado = false;
        this._eventosBorradorVinculados = false;
        // Namespace único por instancia para poder desenlazar solo sus eventos.
        this._nsCore = `.gcCore_${Math.random().toString(36).slice(2, 8)}`;

        this.init();
    }

    init() {
        if (this._inicializado) return;

        if (typeof this._renderShell === 'function') {
            this._renderShell();
        }
        if (typeof this._bindEvents === 'function') {
            this._bindEvents();
        }
        this._vincularEventosBorrador();

        this._inicializado = true;
    }

    /** Libera eventos y temporizadores de esta instancia. */
    destroy() {
        clearTimeout(this._autoSaveTimer);
        clearTimeout(this._tSyncImg);
        if (typeof window.jQuery !== 'undefined') {
            window.jQuery(document).off(this._nsCore);
        }
        this._eventosBorradorVinculados = false;
        this._inicializado = false;
    }

    /* ---------- Integración con BorradoresCorreoService ---------- */

    _vincularEventosBorrador() {
        if (this._eventosBorradorVinculados || typeof window.jQuery === 'undefined') return;
        this._eventosBorradorVinculados = true;

        const $doc = window.jQuery(document);
        const ns = this._nsCore;
        const self = this;

        $doc.on('gc:borrador:guardando' + ns, function () {
            self.state.guardando = true;
        });

        $doc.on('gc:borrador:guardado' + ns, function (e, resp, payload) {
            self.state.guardando = false;

            const nuevoId = resp && (
                resp.borrador_id ||
                resp.id ||
                (resp.data && (resp.data.borrador_id || resp.data.id))
            );
            if (nuevoId) {
                self.state.borradorId = String(nuevoId);
            }

            if (typeof self.config.onBorradorGuardado === 'function') {
                self.config.onBorradorGuardado(resp, payload);
            }
        });

        $doc.on('gc:borrador:error' + ns, function () {
            self.state.guardando = false;
        });
    }

    /**
     * Toma el HTML actual del editor, sincroniza el registro de imágenes
     * (si el módulo de medios está cargado) y programa el autoguardado.
     */
    _notificarCambioBorrador(delayMs = null) {
        const espera = typeof delayMs === 'number'
            ? delayMs
            : (typeof this.config.autoSaveDelayMs === 'number' ? this.config.autoSaveDelayMs : 1200);

        const editorEl = typeof this._getEditorElement === 'function'
            ? this._getEditorElement()
            : (this.$editor && this.$editor[0]);
        if (editorEl) {
            this.state.cuerpoHtml = String(editorEl.innerHTML || '');
        }

        if (typeof this._sincronizarImagenes === 'function') {
            this._sincronizarImagenes();
        }

        const borr = window.BorradoresCorreoService;
        if (borr && typeof borr.programarAutoGuardado === 'function') {
            borr.programarAutoGuardado(espera);
        }
    }

    _guardarBorradorAhora(forzar = false) {
        const borr = window.BorradoresCorreoService;
        if (borr && typeof borr.guardar === 'function') {
            return borr.guardar({ forzar: Boolean(forzar) });
        }
        return Promise.resolve({ ok: false, omitido: true, motivo: 'servicio_no_disponible' });
    }

    /* ---------- Límites de archivos (usados por el módulo de adjuntos) ---------- */

    _maxArchivoBytes() {
        return Math.max(1, Number(this.config.maxFileSizeMb) || 25) * 1024 * 1024;
    }

    _maxTotalBytes() {
        return Math.max(1, Number(this.config.maxTotalSizeMb) || 35) * 1024 * 1024;
    }

    /* ---------- Utilidades ---------- */

    _setVisible($el, visible, displayType = 'flex') {
        if (!$el || !$el.length) return;

        $el.removeClass('gc-hidden-force');

        if (visible) {
            if (displayType === 'flex') {
                $el.addClass('flex');
            }
            $el[0].style.setProperty('display', displayType, 'important');
        } else {
            $el.removeClass('flex is-open');
            $el[0].style.setProperty('display', 'none', 'important');
        }
    }

    _formatearTamano(bytes) {
        const b = Number(bytes || 0);
        if (!Number.isFinite(b) || b <= 0) return '0 B';
        if (b < 1024) return `${b} B`;
        if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
        if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
        return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    /** Escapa texto para usarlo en HTML y en atributos (incluye comillas). */
    _escaparHtml(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}