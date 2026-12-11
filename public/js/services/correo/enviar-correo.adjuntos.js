(function (window, $) {
    'use strict';

    const jq = $ || window.jQuery;
    const Svc = window.EnviarCorreoService = window.EnviarCorreoService || {};

    const esFileOBlob = (obj) =>
        Boolean(obj) && (
            (typeof File !== 'undefined' && obj instanceof File) ||
            (typeof Blob !== 'undefined' && obj instanceof Blob && typeof obj.size === 'number')
        );

    Object.assign(Svc, {
        _limpiarVariablesAdjuntos() {
            if (!this.config.limpiarVariablesAlEnviar) return;

            ['__gcArchivosAdjuntos', '__gcImagenesAdjuntas'].forEach((k) => {
                if (Array.isArray(window[k])) window[k].length = 0;
                else window[k] = [];
            });

            this._log('Variables de adjuntos e imágenes limpiadas', {
                archivosAdjuntos: window.__gcArchivosAdjuntos.length,
                imagenesAdjuntas: window.__gcImagenesAdjuntas.length
            });
        },

        _extraerArchivosBinarios(adjuntosEntrada = [], incluirComposer = false) {
            
            const archivos = [];
            const vistos = new Set();

            const agregar = (cand) => {
                if (cand && cand.enLinea) return;
                const file = [cand, cand && cand.file, cand && cand.archivo, cand && cand.rawFile].find(esFileOBlob);
                if (!file) return;
                const nombre = file.name || (cand && cand.nombre) || 'archivo';
                const clave = `${nombre}|${file.size || 0}|${file.lastModified || 0}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);
                archivos.push(file);
            };

            if (Array.isArray(adjuntosEntrada)) adjuntosEntrada.forEach(agregar);

            if (incluirComposer) {
                if (Array.isArray(window.__gcArchivosAdjuntos)) window.__gcArchivosAdjuntos.forEach(agregar);
                if (Array.isArray(window.__gcImagenesAdjuntas)) window.__gcImagenesAdjuntas.forEach(agregar);

                const borr = window.BorradoresCorreoService;
                if (borr && typeof borr.obtenerArchivosBinarios === 'function') {
                    (borr.obtenerArchivosBinarios() || []).forEach(agregar);
                }

                const composer = this.obtenerComposer();
                if (composer && composer.state) {
                    [
                        composer.state.adjuntos, composer.state.adjuntosPendientes,
                        composer.state.archivos, composer.state.archivosAdjuntos, composer.state.files
                    ].forEach((lista) => { if (Array.isArray(lista)) lista.forEach(agregar); });
                }

                const $fileInput = jq('#gcFileInput');
                if ($fileInput.length && $fileInput[0] && $fileInput[0].files) {
                    Array.from($fileInput[0].files).forEach(agregar);
                }
            }

            return archivos;
        },

        _extraerAdjuntosGuardados(adjuntosEntrada = [], incluirComposer = false) {
            const guardados = [];
            const vistos = new Set();

            const agregarGuardado = (item) => {
                if (!item || typeof item !== 'object') return;
                const tieneBinario = esFileOBlob(item) || esFileOBlob(item.file);

                if (tieneBinario && !item.guardado && !item.esGuardado && !item.ruta && !item.ruta_relativa && !item.path && !item.url) {
                    return;
                }

                const ruta = String(item.ruta_relativa || item.ruta || item.path || item.url || '').trim();
                const nombre = String(item.nombre || item.name || item.nombre_original || item.archivo || '').trim();
                const tamano = Number(item.tamano ?? item.size ?? item.tamano_bytes ?? 0);

                if (!ruta && !nombre) return;
                if (item.guardado === false && !ruta) return;

                const clave = `${ruta.toLowerCase()}|${nombre.toLowerCase()}|${tamano}`;
                if (vistos.has(clave)) return;
                vistos.add(clave);

                guardados.push(Object.assign({}, item, {
                    nombre: nombre || (ruta ? ruta.split('/').pop() : 'archivo'),
                    ruta_relativa: ruta,
                    tamano_bytes: tamano
                }));
            };

            if (Array.isArray(adjuntosEntrada)) adjuntosEntrada.forEach(agregarGuardado);

            if (incluirComposer) {
                const composer = this.obtenerComposer();
                if (composer && composer.state && Array.isArray(composer.state.adjuntosGuardados)) {
                    composer.state.adjuntosGuardados.forEach(agregarGuardado);
                }
            }

            return guardados;
        },

        _construirFormData(postObj, archivosBinarios) {
            const fd = new FormData();
            Object.keys(postObj).forEach((key) => {
                const val = postObj[key];
                fd.append(key, val === null || val === undefined ? '' : String(val));
            });
            archivosBinarios.forEach((file) => {
                fd.append('adjuntos[]', file, file.name || 'adjunto');
            });
            return fd;
        }
    });
})(window, window.jQuery);
