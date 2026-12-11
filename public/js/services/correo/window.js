/**
 * Estado visual de la ventana: abrir/cerrar, minimizar, maximizar y acomodo de varios compositores.
 */
Object.assign(CorreoComposerService.prototype, {
    _notificarCambioBorradorEstadoVisual(delayMs = 400) {
        if (typeof this._notificarCambioBorrador === 'function') {
            this._notificarCambioBorrador(delayMs);
        } else if (window.BorradoresCorreoService && typeof window.BorradoresCorreoService.programarAutoGuardado === 'function') {
            window.BorradoresCorreoService.programarAutoGuardado(delayMs);
        }
    },

    _configurarContenedorScrollCuerpo($aside, $form) {
        if (!$form || !$form.length) return;

        $form[0].style.setProperty('display', 'flex', 'important');
        $form[0].style.setProperty('flex-direction', 'column', 'important');
        $form[0].style.setProperty('flex', '1 1 auto', 'important');
        $form[0].style.setProperty('min-height', '0', 'important');
        $form[0].style.setProperty('overflow', 'hidden', 'important');

        const $fijos = $form.find('.gc-recipient-row, .gc-subject-row, [id^="gcRow"], .gc-toolbar-row, .gc-footer, #gcFooter, .gc-actions-bar');
        $fijos.each((_, el) => {
            el.style.setProperty('flex-shrink', '0', 'important');
        });

        const $scrollUnico = $aside.find('#gcDropZone, .gc-body-scroll-container').first();
        if ($scrollUnico.length) {
            $scrollUnico[0].style.setProperty('display', 'flex', 'important');
            $scrollUnico[0].style.setProperty('flex-direction', 'column', 'important');
            $scrollUnico[0].style.setProperty('flex', '1 1 auto', 'important');
            $scrollUnico[0].style.setProperty('min-height', '0', 'important');
            $scrollUnico[0].style.setProperty('overflow-y', 'auto', 'important');
            $scrollUnico[0].style.setProperty('overflow-x', 'hidden', 'important');
        }

        const $adjuntos = $aside.find('.gc-attachments-list, #gcAttachmentsList, #gcAttachmentsContainer');
        $adjuntos.each((_, el) => {
            el.style.setProperty('flex', '0 0 auto', 'important');
            el.style.setProperty('max-height', 'none', 'important');
            el.style.setProperty('overflow', 'visible', 'important');
        });

        const $editor = $aside.find('#gcCuerpo, .gc-rich-editor');
        $editor.each((_, el) => {
            el.style.setProperty('flex', '1 0 auto', 'important');
            el.style.setProperty('overflow-y', 'visible', 'important');
            el.style.setProperty('overflow-x', 'hidden', 'important');
        });
    },

    _aplicarGeometriaMaximizada($aside, node, $form, maxPad) {
        const maxDim = `calc(100vh - ${parseInt(maxPad, 10) * 2}px)`;

        node.style.setProperty('position', 'fixed', 'important');
        node.style.setProperty('top', maxPad, 'important');
        node.style.setProperty('left', maxPad, 'important');
        node.style.setProperty('right', maxPad, 'important');
        node.style.setProperty('bottom', maxPad, 'important');
        node.style.setProperty('width', 'auto', 'important');
        node.style.setProperty('height', maxDim, 'important');
        node.style.setProperty('max-width', 'none', 'important');
        node.style.setProperty('max-height', maxDim, 'important');
        node.style.setProperty('overflow', 'hidden', 'important');
        node.style.setProperty('display', 'flex', 'important');
        node.style.setProperty('flex-direction', 'column', 'important');
        node.style.setProperty('z-index', '1060', 'important');

        this._configurarContenedorScrollCuerpo($aside, $form);
    },

    _aplicarGeometriaNormal($aside, node, $form, { isMin, safeWidth, currentRight, bottomMargin, maxHeightPx, leftMargin, rightMargin }) {
        node.style.setProperty('position', 'fixed', 'important');
        node.style.setProperty('top', 'auto', 'important');
        node.style.setProperty('left', 'auto', 'important');
        node.style.setProperty('bottom', `${bottomMargin}px`, 'important');
        node.style.setProperty('right', `${currentRight}px`, 'important');
        node.style.setProperty('width', `${safeWidth}px`, 'important');
        node.style.setProperty('max-width', `calc(100vw - ${leftMargin + rightMargin}px)`, 'important');
        node.style.setProperty('z-index', '1050', 'important');

        if (isMin) {
            node.style.setProperty('height', 'auto', 'important');
            node.style.setProperty('max-height', 'none', 'important');
            node.style.setProperty('overflow', 'hidden', 'important');
            return;
        }

        node.style.setProperty('height', `${maxHeightPx}px`, 'important');
        node.style.setProperty('max-height', `${maxHeightPx}px`, 'important');
        node.style.setProperty('overflow', 'hidden', 'important');
        node.style.setProperty('display', 'flex', 'important');
        node.style.setProperty('flex-direction', 'column', 'important');

        this._configurarContenedorScrollCuerpo($aside, $form);
    },

    _acomodarComposers() {
        const $composers = $('aside.gc-composer.is-open').filter((_, el) => {
            return window.getComputedStyle(el).display !== 'none';
        });

        if (!$composers.length) return;

        const isMobile = window.innerWidth < 640;
        const gap = isMobile ? 6 : 12;
        const rightMargin = isMobile ? 8 : 24;
        const leftMargin = isMobile ? 8 : 12;
        const bottomMargin = isMobile ? 8 : 12;
        const count = $composers.length;
        const totalAvailable = Math.max(200, window.innerWidth - rightMargin - leftMargin);
        const perSlotWidth = Math.floor((totalAvailable - gap * Math.max(0, count - 1)) / count);
        const maxHeightVh = isMobile ? 84 : 80;
        const maxHeightPx = Math.max(240, Math.floor((window.innerHeight * maxHeightVh) / 100) - bottomMargin);
        let currentRight = rightMargin;

        $composers.each((_, el) => {
            const $aside = $(el);
            const node = $aside[0];
            const $form = $aside.find('#gcForm');

            node.style.setProperty('box-sizing', 'border-box', 'important');

            if ($aside.hasClass('gc-maximized')) {
                this._aplicarGeometriaMaximizada($aside, node, $form, isMobile ? '6px' : '12px');
                return;
            }

            const isMin = $aside.hasClass('gc-minimized');
            const maxAllowedAtSlot = Math.max(150, window.innerWidth - leftMargin - currentRight);
            const desiredWidth = isMobile
                ? (isMin ? Math.min(220, perSlotWidth) : totalAvailable)
                : (isMin ? Math.min(260, perSlotWidth) : Math.min(480, perSlotWidth));
            const safeWidth = Math.max(140, Math.min(desiredWidth, maxAllowedAtSlot));

            this._aplicarGeometriaNormal($aside, node, $form, {
                isMin,
                safeWidth,
                currentRight,
                bottomMargin,
                maxHeightPx,
                leftMargin,
                rightMargin
            });

            currentRight += safeWidth + gap;
        });
    },

    _cerrarOverlaysDeVentana() {
        if (typeof this._cerrarPanelOpciones === 'function') {
            this._cerrarPanelOpciones();
        }
        if (typeof this._cerrarPanelesContactos === 'function') {
            this._cerrarPanelesContactos();
        }
    },

    _aplicarEstadoVisual() {
        if (!this.$aside || !this.$aside.length) return;
        if (!this.state) this.state = {};

        const $btnMinIcon = this.$aside.find('#gcBtnMin i');
        const $btnMaxIcon = this.$aside.find('#gcBtnMax i');
        const $form = this.$aside.find('#gcForm');

        if (!this.state.abierto) {
            this._cerrarOverlaysDeVentana();
            $form.removeClass('gc-hidden-force');
            this.$aside.removeClass('is-open gc-minimized gc-maximized');
            this._setVisible(this.$aside, false);
            this._acomodarComposers();
            return;
        }

        this.$aside.addClass('is-open');
        this._setVisible(this.$aside, true, 'flex');

        if (this.state.minimizado) {
            this._cerrarOverlaysDeVentana();
            this.$aside.addClass('gc-minimized').removeClass('gc-maximized');
            $form.addClass('gc-hidden-force');
            this._setVisible($form, false);
            this.$aside.find('#gcHeader').css('cursor', 'pointer');
            this.$aside.find('#gcBtnMin').attr('title', 'Restaurar');
            $btnMinIcon.attr('class', 'fs-8 vf-ic_fluent_caret_up_24_filled');
            $btnMaxIcon.attr('class', 'fs-8 vf-ic_fluent_arrow_expand_24_filled');
            this._acomodarComposers();
            return;
        }

        this.$aside.removeClass('gc-minimized');
        $form.removeClass('gc-hidden-force');
        this._setVisible($form, true, 'flex');
        this.$aside.find('#gcHeader').css('cursor', 'default');
        this.$aside.find('#gcBtnMin').attr('title', 'Minimizar');
        $btnMinIcon.attr('class', 'fs-8 vf-ic_fluent_caret_down_24_filled');

        if (this.state.maximizado) {
            this.$aside.addClass('gc-maximized');
            this.$aside.find('#gcBtnMax').attr('title', 'Restaurar tamaño');
            $btnMaxIcon.attr('class', 'fs-8 vf-ic_fluent_arrow_minimize_24_filled');
        } else {
            this.$aside.removeClass('gc-maximized');
            this.$aside.find('#gcBtnMax').attr('title', 'Maximizar');
            $btnMaxIcon.attr('class', 'fs-8 vf-ic_fluent_arrow_expand_24_filled');
        }

        this._acomodarComposers();
    },

    toggleMinimizar() {
        if (!this.state || !this.state.abierto) return;
        this.state.minimizado = !this.state.minimizado;
        if (this.state.minimizado) {
            this.state.maximizado = false;
            this._notificarCambioBorradorEstadoVisual(200);
        }
        this._aplicarEstadoVisual();
    },

    restaurar() {
        if (!this.state || !this.state.abierto) return;
        this.state.minimizado = false;
        this._aplicarEstadoVisual();
    },

    toggleMaximizar() {
        if (!this.state || !this.state.abierto) return;
        this.state.minimizado = false;
        this.state.maximizado = !this.state.maximizado;
        this._aplicarEstadoVisual();
    }
});