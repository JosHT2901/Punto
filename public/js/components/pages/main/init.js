async function ObtenerPermisosAPI() {
    try {
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/permisos.php', {
            accion: 'obtener_permisos'
        });

        // Validamos el estándar { ok: true, data: [...] } de tu backend
        if (respuesta && respuesta.ok) {
            const listaPermisos = respuesta.data || [];

            // Inicializamos el PermisosService global con la data obtenida
            if (window.PermisosService) {
                PermisosService.inicializar(listaPermisos);
            }
            return listaPermisos;
        } else {
            console.warn("Aviso al cargar permisos:", respuesta?.mensaje || "Respuesta inválida");
            return [];
        }
    } catch (error) {
        console.error("Error al obtener permisos:", error);
        return [];
    }
}

async function ObtenerPreferenciasAPI() {
    try {
        const respuesta = await window.AjaxService.enviar('../../../src/controllers/php/controllers/preferencias.php', {
            accion: 'obtener_preferencias'
        });

        // Validamos el estándar del backend (ok o success)
        if (respuesta && (respuesta.ok || respuesta.success === true)) {
            const datos = respuesta.data || respuesta.datos || {};

            // Normalizamos con respaldos seguros coincidiendo con las claves dinámicas de PHP
            const preferencias = {
                ...datos,
                sucursal_default_id: datos.sucursal_default_id !== null ? Number(datos.sucursal_default_id) : null,
                sucursal_comportamiento: datos.sucursal_comportamiento || 'sesion',
                formatosFecha: datos.formatosFecha,
                seguridad_inactiva_min: datos.seguridad_inactiva_min,
                seguridad_2fa: datos.seguridad_2fa,
                reloj_formato: datos.reloj_formato,
                paginacion_tabla: Number(datos.paginacion_tabla || 10)
            };

            // Exponemos globalmente las preferencias para uso en tablas, reloj y seguridad
            window.PreferenciasUsuario = preferencias;
            window.registrosPorPagina = preferencias.paginacion_tabla;
            window.usuario_actual = preferencias.usuario_id;

            // Notificamos a otros módulos (como el reloj del navbar o la vista de preferencias)
            document.dispatchEvent(new CustomEvent('preferencias:cargadas', {
                detail: preferencias
            }));

            return preferencias;
        } else {
            console.warn("Aviso al cargar preferencias:", respuesta?.mensaje || "Respuesta inválida");
            return null;
        }
    } catch (error) {
        console.error("Error al obtener preferencias:", error);
        return null;
    }
}

window.ObtenerContactosAPI = async function ObtenerContactosAPI() {
    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/contactos.php',
            { accion: 'obtener_contactos' }
        );

        // Validamos el estándar { ok: true, data: [...] } de tu backend
        if (respuesta && respuesta.ok) {
            const contactos = Array.isArray(respuesta.data) ? respuesta.data : [];
            window.ContactosCorreoCache = contactos;
            return contactos;
        }

        console.warn("Aviso al cargar contactos:", respuesta?.mensaje || "Respuesta inválida");
        return [];
    } catch (error) {
        console.error("Error al obtener contactos:", error);
        return [];
    }
};

window.ObtenerMensajesNoLeidosAPI = async function ObtenerMensajesNoLeidosAPI() {
    const carpeta = 'inbox';

    try {
        const respuesta = await window.AjaxService.enviar(
            '../../../src/controllers/php/controllers/correo.php',
            {
                accion: 'obtener_mensajes_no_leidos',
                carpeta
            }
        );
        console.log(respuesta);

        // Validamos el estándar { ok: true, mensaje: '...', data: { carpeta, mensajes, total } }
        if (respuesta && (respuesta.ok || respuesta.success === true)) {
            const payload = respuesta.data && typeof respuesta.data === 'object'
                ? respuesta.data
                : {};

            const fuenteDatos = Array.isArray(payload.mensajes)
                ? payload.mensajes
                : (Array.isArray(respuesta.data)
                    ? respuesta.data
                    : (Array.isArray(respuesta.mensajes) ? respuesta.mensajes : []));

            // Respaldo por si el backend devuelve mensajes mezclados con leídos o de otra carpeta
            const noLeidos = fuenteDatos.filter((m) => {
                const esNoLeido = !Boolean(Number(m?.leido));
                const carpetaMsg = String(m?.carpeta ?? payload.carpeta ?? carpeta).toLowerCase();
                return esNoLeido && carpetaMsg === carpeta;
            });

            const totalNoLeidos = typeof payload.total === 'number'
                ? Math.min(payload.total, noLeidos.length)
                : noLeidos.length;

            window.MensajesNoLeidosCache = noLeidos;
            document.dispatchEvent(new CustomEvent('correo:no_leidos_cargados', {
                detail: { carpeta, mensajes: noLeidos, total: totalNoLeidos }
            }));

            return noLeidos;
        }

        console.warn("Aviso al cargar mensajes no leídos:", respuesta?.mensaje || "Respuesta inválida");
        return [];
    } catch (error) {
        console.error("Error al obtener mensajes no leídos:", error);
        return [];
    }
};

window.RenderizarMensajesNoLeidosNavbar = function RenderizarMensajesNoLeidosNavbar(mensajes = window.MensajesNoLeidosCache) {
    const lista = Array.isArray(mensajes) ? mensajes : [];
    const total = lista.length;
    const $badge = $('#badge-mail-main');

    if ($badge.length) {
        if (total > 0) {
            const textoBadge = total > 99 ? '99+' : String(total);
            $badge.text(textoBadge).css('display', 'flex').show();
        } else {
            $badge.text('').hide();
        }
    }

    const $contenedorLista = $('#lista-mensajes-no-leidos-navbar');
    if ($contenedorLista.length) {
        if (!total) {
            $contenedorLista.html('<div class="p-3 text-center text-gray-500 fs-3">Sin mensajes no leídos</div>');
            return;
        }

        const escapar = (val) => String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        const itemsHtml = lista.slice(0, 8).map((m) => {
            const id = escapar(m?.id ?? '');
            const remitente = escapar(m?.de_texto || m?.de_email || '(Sin remitente)');
            const asunto = escapar(m?.asunto || '(Sin asunto)');
            const snippet = escapar(m?.snippet || '');

            return `
                <a href="javascript:void(0)"
                   class="gc-item-no-leido-nav d-flex flex-column gap-1 px-3 py-2 border-bottom text-decoration-none"
                   data-id="${id}">
                    <div class="d-flex justify-content-between align-items-center gap-2">
                        <span class="fw-600 text-truncate fs-3">${remitente}</span>
                        <span class="badge bg-primary-subtle text-primary rounded-pill fs-0">Nuevo</span>
                    </div>
                    <div class="fw-500 text-truncate fs-3">${asunto}</div>
                    ${snippet ? `<div class="text-muted text-truncate fs-2">${snippet}</div>` : ''}
                </a>
            `;
        }).join('');

        $contenedorLista.html(itemsHtml);
    }
};

document.addEventListener('correo:no_leidos_cargados', (e) => {
    window.RenderizarMensajesNoLeidosNavbar(e?.detail?.mensajes || []);
});

async function Obtener_Datos_Iniciales() {
    try {
        const promesasBase = [
            ObtenerPermisosAPI(),
            ObtenerPreferenciasAPI(),
            ObtenerContactosAPI(),
            ObtenerMensajesNoLeidosAPI()
        ];

        // Ejecución limpia y en paralelo mediante Promise.allSettled
        const resultados = await Promise.allSettled(promesasBase);

        // 1. Validar permisos (índice 0)
        if (resultados[0].status === 'fulfilled') {
            console.log("Permisos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de permisos:", resultados[0].reason);
        }

        // 2. Validar preferencias (índice 1)
        if (resultados[1].status === 'fulfilled') {
            console.log("Preferencias cargadas correctamente.");
        } else {
            console.error("Error crítico en la promesa de preferencias:", resultados[1].reason);
        }

        // 3. Validar contactos (índice 2)
        if (resultados[2].status === 'fulfilled') {
            console.log("Contactos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de contactos:", resultados[2].reason);
        }

        // 4. Validar mensajes no leídos de inbox (índice 3)
        if (resultados[3].status === 'fulfilled') {
            console.log("Mensajes no leídos cargados correctamente.");
        } else {
            console.error("Error crítico en la promesa de mensajes no leídos:", resultados[3].reason);
        }

        return {
            permisos: resultados[0].status === 'fulfilled' ? resultados[0].value : [],
            preferencias: resultados[1].status === 'fulfilled' ? resultados[1].value : null,
            contactos: resultados[2].status === 'fulfilled' ? resultados[2].value : [],
            mensajesNoLeidos: resultados[3].status === 'fulfilled' ? resultados[3].value : []
        };
    } catch (error) {
        console.error("Error general en Obtener_Datos_Iniciales:", error);
        return {
            permisos: [],
            preferencias: null,
            contactos: [],
            mensajesNoLeidos: []
        };
    }
}

$(document).ready(async function () {
    // Esperamos a que los datos iniciales (permisos, preferencias, contactos y no leídos de inbox) terminen de cargarse
    const datosIniciales = await Obtener_Datos_Iniciales();
    console.log(datosIniciales)
    window.RenderizarMensajesNoLeidosNavbar(datosIniciales?.mensajesNoLeidos || []);
    Iniciar_Reloj();

    // Una vez listos, disparamos el evento de inicialización de la app
    $(document).trigger('app:inicializada', [datosIniciales]);
});

function Iniciar_Reloj() {
    console.log("Preferencias de usuario actuales:", window.PreferenciasUsuario);

    // Obtener los formatos configurados en las preferencias del usuario (con valores por defecto seguros)
    const formatoHora = window.PreferenciasUsuario?.reloj_formato || 'g:i a';
    const formatoFecha = window.PreferenciasUsuario?.formato_fecha || window.PreferenciasUsuario?.formatosFecha || 'd/m/Y';

    const actualizarRelojYFecha = () => {
        const ahora = new Date();
        let horas = ahora.getHours();
        const minutos = ahora.getMinutes();
        const segundos = ahora.getSeconds();
        const dia = ahora.getDate();
        const mes = ahora.getMonth();
        const anio = ahora.getFullYear();

        const padZero = (num) => (num < 10 ? '0' + num : num);

        // 1. Formatear la Hora
        let textoHora = '';
        switch (formatoHora) {
            case 'g:i a': // 12 Horas sin segundos (ej: 03:45 pm)
                {
                    const ampm = horas >= 12 ? 'pm' : 'am';
                    horas = horas % 12;
                    horas = horas ? horas : 12;
                    textoHora = `${horas}:${padZero(minutos)} ${ampm}`;
                }
                break;

            case 'h:i:s A': // 12 Horas con segundos (ej: 03:45:10 PM)
                {
                    const ampm = horas >= 12 ? 'PM' : 'AM';
                    horas = horas % 12;
                    horas = horas ? horas : 12;
                    textoHora = `${horas}:${padZero(minutos)}:${padZero(segundos)} ${ampm}`;
                }
                break;

            case 'H:i': // 24 Horas sin segundos (ej: 15:45)
                textoHora = `${padZero(horas)}:${padZero(minutos)}`;
                break;

            case 'H:i:s': // 24 Horas con segundos (ej: 15:45:30)
            default:
                textoHora = `${padZero(horas)}:${padZero(minutos)}:${padZero(segundos)}`;
                break;
        }

        // 2. Formatear la Fecha según el esquema seleccionado en preferencias
        const nombresMesesCortos = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        let textoFecha = '';

        switch (formatoFecha) {
            case 'Y-m-d':
                textoFecha = `${anio}-${padZero(mes + 1)}-${padZero(dia)}`;
                break;
            case 'm/d/Y':
                textoFecha = `${padZero(mes + 1)}/${padZero(dia)}/${anio}`;
                break;
            case 'd-m-Y':
                textoFecha = `${padZero(dia)}-${padZero(mes + 1)}-${anio}`;
                break;
            case 'j M, Y':
                textoFecha = `${dia} ${nombresMesesCortos[mes]}, ${anio}`;
                break;
            case 'd/m/Y':
            default:
                textoFecha = `${padZero(dia)}/${padZero(mes + 1)}/${anio}`;
                break;
        }

        // 3. Inyectar en los elementos de tu contenedor HTML
        if ($('#navbar-reloj-hora').length > 0) {
            $('#navbar-reloj-hora').text(textoHora);
        }
        if ($('#navbar-reloj-fecha').length > 0) {
            $('#navbar-reloj-fecha').text(textoFecha);
        }
    };

    // Ejecutar de inmediato y actualizar cada segundo
    actualizarRelojYFecha();

    if (window._relojInterval) {
        clearInterval(window._relojInterval);
    }
    window._relojInterval = setInterval(actualizarRelojYFecha, 1000);
}