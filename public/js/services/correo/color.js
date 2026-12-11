/**
 * Utilidades de color: conversión a hex y detección del color actual bajo el cursor.
 */
Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorColores(delayMs = 500) {
        const editorEl = (this.$editor && this.$editor[0])
            || (this.$aside && this.$aside.find('.gc-rich-editor')[0])
            || document.getElementById('gcCuerpo');

        if (editorEl) {
            if (!this.state) this.state = {};
            this.state.cuerpoHtml = String(editorEl.innerHTML || '');
        }

        if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(delayMs);
        }
    },

    _rgbAHex(colorStr) {
        if (!colorStr || typeof colorStr !== 'string') return '';

        const trimmed = colorStr.trim();
        if (
            trimmed === 'transparent' ||
            /^rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(trimmed)
        ) {
            return '';
        }

        const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hexMatch) {
            let hex = hexMatch[1].toLowerCase();
            if (hex.length === 3) {
                hex = hex.split('').map(ch => ch + ch).join('');
            }
            return `#${hex}`;
        }

        const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (!rgbMatch) return '';

        const toHex = n => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
        return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
    },

    _obtenerColoresActuales() {
        const editorEl = (this.$editor && this.$editor[0])
            || (this.$aside && this.$aside.find('.gc-rich-editor')[0])
            || document.getElementById('gcCuerpo')
            || document.activeElement;

        if (!editorEl) {
            return { fg: '', bg: '' };
        }

        let targetEl = editorEl;
        const sel = window.getSelection ? window.getSelection() : null;
        let activeRange = null;

        if (sel && sel.rangeCount > 0) {
            const r = sel.getRangeAt(0);
            if (editorEl.contains(r.commonAncestorContainer)) {
                activeRange = r;
            }
        }

        if (!activeRange && this._savedRange && this._savedRange.startContainer && this._savedRange.startContainer.isConnected) {
            if (editorEl.contains(this._savedRange.commonAncestorContainer)) {
                activeRange = this._savedRange;
            }
        }

        if (activeRange) {
            const container = activeRange.commonAncestorContainer;
            const baseNode = container.nodeType === Node.ELEMENT_NODE
                ? container
                : container.parentElement;

            if (baseNode && editorEl.contains(baseNode)) {
                targetEl = baseNode;
            }
        }

        if (!targetEl || targetEl.nodeType !== Node.ELEMENT_NODE) {
            return { fg: '', bg: '' };
        }

        const cs = window.getComputedStyle(targetEl);
        const fg = this._rgbAHex(cs.color);
        let bg = this._rgbAHex(cs.backgroundColor);

        let curr = targetEl.parentElement;
        while (!bg && curr && editorEl.contains(curr)) {
            bg = this._rgbAHex(window.getComputedStyle(curr).backgroundColor);
            curr = curr.parentElement;
        }

        return { fg, bg };
    },

    _marcarColoresActivos($panel) {
        const $targetPanel = ($panel && $panel.length) ? $panel : this.$panel;
        if (!$targetPanel || !$targetPanel.length) return;

        const { fg, bg } = this._obtenerColoresActuales();
        $targetPanel.find('.gc-color-square').removeClass('is-selected');

        if (bg) {
            $targetPanel.find('.gc-color-square[data-exec-bg]').filter((_, el) => {
                return this._rgbAHex($(el).attr('data-exec-bg')) === bg;
            }).addClass('is-selected');
        }

        if (fg) {
            $targetPanel.find('.gc-color-square[data-exec-fg]').filter((_, el) => {
                return this._rgbAHex($(el).attr('data-exec-fg')) === fg;
            }).addClass('is-selected');
        }
    }
});