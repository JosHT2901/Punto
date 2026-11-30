/* =============================================
    SERVICIO: CONTADOR DE CARACTERES (Independiente)
============================================= */
window.ContadorCaracteresService = (function ($) {
    const STYLE_ID = 'contador-caracteres-service-styles';

    const inyectarEstilos = () => {
        if (document.getElementById(STYLE_ID)) return;

        const css = `
            .ccs-host {
                position: relative;
                display: block;
                width: 100%;
            }
            .ccs-host > textarea,
            .ccs-host > input {
                width: 100%;
                box-sizing: border-box;
            }
            .ccs-host > textarea.ccs-has-counter,
            .ccs-host > input.ccs-has-counter {
                padding-bottom: 28px !important;
            }
            .ccs-badge {
                position: absolute;
                right: 10px;
                bottom: 8px;
                z-index: 2;
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 2px 8px;
                border-radius: 999px;
                font-family: inherit;
                font-size: 11px;
                font-weight: 600;
                line-height: 1.2;
                letter-spacing: 0.02em;
                font-variant-numeric: tabular-nums;
                background-color: rgba(241, 245, 249, 0.92);
                color: #475569;
                border: 1px solid rgba(203, 213, 225, 0.9);
                backdrop-filter: blur(4px);
                box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
                transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;
                pointer-events: none;
                user-select: none;
            }
            .ccs-badge::before {
                content: "";
                width: 5px;
                height: 5px;
                border-radius: 50%;
                background-color: #64748b;
                transition: background-color 0.18s ease;
            }
            .ccs-badge.is-warning {
                background-color: rgba(255, 251, 235, 0.95);
                color: #b45309;
                border-color: #fde68a;
            }
            .ccs-badge.is-warning::before {
                background-color: #f59e0b;
            }
            .ccs-badge.is-limit {
                background-color: rgba(254, 242, 242, 0.95);
                color: #b91c1c;
                border-color: #fecaca;
            }
            .ccs-badge.is-limit::before {
                background-color: #ef4444;
            }
            .ccs-campo-warning {
                border-color: #f59e0b !important;
            }
            .ccs-campo-limit {
                border-color: #ef4444 !important;
            }
        `;

        $('head').append($('<style>', { id: STYLE_ID, text: css }));
    };

    /**
     * Vincula un contador moderno `actual/limite` en la esquina inferior derecha
     * dentro del textarea o input.
     *
     * @param {string|jQuery|HTMLElement} selector
     * @param {number} limite
     * @param {Object} [opciones]
     * @param {string} [opciones.claseContador='js-contador-caracteres']
     * @param {boolean} [opciones.forzarLimite=true]
     * @param {boolean} [opciones.resaltarCampo=true]
     */
    const vincular = (selector, limite, opciones = {}) => {
        inyectarEstilos();

        const $campo = $(selector);
        const max = Math.max(1, Number(limite) || 100);

        if (!$campo.length) {
            console.warn('ContadorCaracteresService: no se encontró el campo:', selector);
            return;
        }

        const {
            claseContador = 'js-contador-caracteres',
            forzarLimite = true,
            resaltarCampo = true
        } = opciones;

        if (forzarLimite) {
            $campo.attr('maxlength', max);
        }

        $campo.addClass('ccs-has-counter');

        // Envuelve el campo si aún no está dentro de `.ccs-host`
        let $host = $campo.parent('.ccs-host');
        if (!$host.length) {
            $host = $('<div class="ccs-host"></div>');
            $campo.wrap($host);
            $host = $campo.parent('.ccs-host');
        }

        let $contador = $host.find(`.${claseContador}`).first();
        if (!$contador.length) {
            $contador = $(`<span class="${claseContador} ccs-badge"></span>`);
            $host.append($contador);
        } else {
            $contador.addClass('ccs-badge');
        }

        const actualizar = () => {
            let texto = String($campo.val() ?? '');

            if (forzarLimite && texto.length > max) {
                texto = texto.slice(0, max);
                $campo.val(texto);
            }

            const actual = texto.length;
            const cercaDelLimite = actual >= Math.floor(max * 0.9) && actual < max;
            const enLimite = actual >= max;

            $contador
                .text(`${actual}/${max}`)
                .toggleClass('is-warning', cercaDelLimite)
                .toggleClass('is-limit', enLimite);

            if (resaltarCampo) {
                $campo
                    .toggleClass('ccs-campo-warning', cercaDelLimite)
                    .toggleClass('ccs-campo-limit', enLimite);
            }
        };

        $campo
            .off('input.contadorCaracteres change.contadorCaracteres')
            .on('input.contadorCaracteres change.contadorCaracteres', actualizar);

        actualizar();
    };

    return {
        vincular
    };

})(jQuery);