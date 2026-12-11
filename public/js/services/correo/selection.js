/**
 * Guardar / restaurar la selección (cursor) dentro del editor.
 */
Object.assign(CorreoComposerService.prototype, {
    _sincronizarHtmlBorradorSeleccion(editorEl) {
        if (!editorEl) return;
        if (!this.state) this.state = {};
        this.state.cuerpoHtml = String(editorEl.innerHTML || '');
    },

    _guardarSeleccionEditor() {
        const editorEl = (this.$editor && this.$editor[0]) || document.getElementById('gcCuerpo');
        const sel = window.getSelection ? window.getSelection() : null;
        if (!editorEl) return;

        this._sincronizarHtmlBorradorSeleccion(editorEl);

        if (!sel || sel.rangeCount === 0) return;

        const range = sel.getRangeAt(0);
        if (editorEl.contains(range.commonAncestorContainer)) {
            this._savedRange = range.cloneRange();
        }
    },

    _restaurarSeleccionEditor() {
        const editorEl = (this.$editor && this.$editor[0]) || document.getElementById('gcCuerpo');
        if (!editorEl) return;

        editorEl.focus();
        this._sincronizarHtmlBorradorSeleccion(editorEl);

        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel) return;

        const saved = this._savedRange;
        const isRangeValid = saved &&
            saved.startContainer &&
            saved.startContainer.isConnected &&
            editorEl.contains(saved.startContainer);

        if (isRangeValid) {
            sel.removeAllRanges();
            sel.addRange(saved.cloneRange());
            return;
        }

        this._savedRange = null;
        const fallbackRange = document.createRange();
        fallbackRange.selectNodeContents(editorEl);
        fallbackRange.collapse(false);
        sel.removeAllRanges();
        sel.addRange(fallbackRange);
    }
});