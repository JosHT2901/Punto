/**
 * Bandeja de correo — UTILIDADES DE FORMATO, ADJUNTOS Y FILTROS.
 * Cargar después de correo-bandeja.state.js.
 */
(function (window) {
    'use strict';

    window.CorreoBandeja = window.CorreoBandeja || {};
    const ns = window.CorreoBandeja;

    ns.formatearContadorPestana = function formatearContadorPestana(valor) {
        const num = Number(valor);
        if (!Number.isFinite(num) || num <= 0) return '';
        return num > 999 ? '999+' : String(num);
    };

    ns.escaparHtml = function escaparHtml(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    ns.obtenerInicial = function obtenerInicial(remitente) {
        const limpio = String(remitente ?? '').trim();
        if (!limpio) return '?';
        const sinCorreo = limpio.replace(/<[^>]+>/g, '').trim();
        const base = sinCorreo || limpio;
        return base.charAt(0).toUpperCase();
    };

    ns.obtenerColorAvatar = function obtenerColorAvatar(clave) {
        const str = String(clave ?? 'correo');
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = str.charCodeAt(i) + ((hash << 5) - hash);
        }
        return ns.PALETA_AVATARES[Math.abs(hash) % ns.PALETA_AVATARES.length];
    };

    ns.formatearFecha = function formatearFecha(fechaStr) {
        if (!fechaStr) return '';
        const fecha = new Date(String(fechaStr).replace(' ', 'T'));
        if (Number.isNaN(fecha.getTime())) return String(fechaStr);

        const hoy = new Date();
        const mismoDia =
            fecha.getFullYear() === hoy.getFullYear() &&
            fecha.getMonth() === hoy.getMonth() &&
            fecha.getDate() === hoy.getDate();

        return mismoDia
            ? fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
            : fecha.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
    };

    ns.formatearTamano = function formatearTamano(bytes) {
        const n = Number(bytes);
        if (!Number.isFinite(n) || n <= 0) return '';
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    };

    ns.normalizarAdjuntos = function normalizarAdjuntos(m) {
        let raw = m?.adjuntos ?? m?.archivos ?? m?.attachments ?? null;
        if (typeof raw === 'string' && raw.trim() !== '') {
            try {
                raw = JSON.parse(raw);
            } catch (_) {
                raw = [raw.trim()];
            }
        }

        if (Array.isArray(raw) && raw.length) {
            return raw.map((adj, idx) => {
                if (typeof adj === 'string') {
                    return {
                        indice: idx,
                        id: null,
                        nombre: adj,
                        nombre_original: adj,
                        ruta_relativa: '',
                        url_publica: '',
                        url: '',
                        base64: '',
                        contenido_base64: '',
                        mime: 'application/octet-stream',
                        mime_type: 'application/octet-stream',
                        tamano_bytes: null,
                        tamano: '',
                        placeholder: false
                    };
                }

                const idReal = adj?.id ?? adj?.adjunto_id ?? adj?.archivo_id ?? null;
                const nombre = adj?.nombre_original || adj?.nombre || adj?.name || adj?.filename || adj?.archivo || `Adjunto ${idx + 1}`;
                const rutaRelativa = adj?.ruta_relativa || '';
                const urlPublica = adj?.url_publica || '';
                const url = adj?.url || adj?.descarga_url || adj?.download_url || urlPublica || adj?.ruta || adj?.path || adj?.enlace || '';
                const base64 = adj?.contenido_base64 || adj?.base64 || adj?.content || adj?.data || '';
                const mime = adj?.mime_type || adj?.mime || adj?.tipo || adj?.type || 'application/octet-stream';
                const tamanoBytes = adj?.tamano_bytes ?? adj?.tamano ?? adj?.size ?? adj?.bytes ?? null;
                const tamano = ns.formatearTamano(tamanoBytes);

                return {
                    ...adj,
                    indice: adj?.indice ?? adj?.index ?? idx,
                    id: idReal,
                    nombre,
                    nombre_original: nombre,
                    ruta_relativa: rutaRelativa,
                    url_publica: urlPublica,
                    url,
                    base64,
                    contenido_base64: base64,
                    mime,
                    mime_type: mime,
                    tamano_bytes: tamanoBytes,
                    tamano,
                    placeholder: false
                };
            });
        }

        if (Boolean(Number(m?.tiene_adjuntos))) {
            return [{
                indice: 0,
                id: null,
                nombre: 'Adjunto',
                nombre_original: 'Adjunto',
                ruta_relativa: '',
                url_publica: '',
                url: '',
                base64: '',
                contenido_base64: '',
                mime: 'application/octet-stream',
                mime_type: 'application/octet-stream',
                tamano_bytes: null,
                tamano: '',
                placeholder: true
            }];
        }

        return [];
    };

    ns.obtenerListaAdjuntos = function obtenerListaAdjuntos(m) {
        return ns.normalizarAdjuntos(m).map((a) => a.nombre);
    };

    ns.aplicarFiltroLocal = function aplicarFiltroLocal(lista) {
        const arr = Array.isArray(lista) ? lista : [];
        switch (ns.estadoUI.filtro) {
            case 'no_leidos':
                return arr.filter((m) => !Boolean(Number(m?.leido)));
            case 'destacados':
                return arr.filter((m) => Boolean(Number(m?.destacado)));
            case 'adjuntos':
                return arr.filter((m) => ns.normalizarAdjuntos(m).length > 0);
            default:
                return arr;
        }
    };
})(window);