/* =============================================
    CONTROLADOR DEL MÓDULO CLIENTES
============================================= */
window.carga_inicial = true;
window.ClientesSelectionController = window.ClientesSelectionController || CrearSeleccionController('Clientes');
window.filtrosAdicionales = window.filtrosAdicionales || {}; // Inicializamos como objeto global seguro

$.messenger.on('cliente_editado', function (data, sourceWindow, origin) {
   if(data.status=='success')
   {
        ModalAPI.cerrar()
        CargarClientes()
   }
});

// Usar .off().on() previene que el evento se duplique si el script se carga o evalúa más de una vez
$(document).off('datosListos.clientes')
  .on('datosListos.clientes', async (event) => {
    // Evitar ejecuciones simultáneas dobles
    if (window._moduloClientesInicializado) return;
    window._moduloClientesInicializado = true;

    // 0. Sincronizamos los parámetros de la URL, rellenamos inputs, variables globales y el estado del MenuSelectorCheck
    if (window.UrlStateSyncService) {
        window.carga_inicial = false;
        const parametrosUrl = UrlStateSyncService.sincronizarUrlAInputs((params) => {
            if (params.buscar !== undefined) {
                window.busqueda = params.buscar;
                $('#buscador-cliente').val(params.buscar);
            }
            if (params.pagina !== undefined) {
                window.pagina = parseInt(params.pagina);
            }
            if (params.registros !== undefined || params.registros_por_p !== undefined) {
                window.registrosPorPagina = parseInt(params.registros || params.registros_por_p);
            }
            if (params.habilitado !== undefined) {
                window.habilitado = params.habilitado;
            }
            if (params.tipo_rfc !== undefined) {
                window.filtrosAdicionales.tipo_rfc = Array.isArray(params.tipo_rfc) ? params.tipo_rfc : [params.tipo_rfc];
            }
            if (params.regimen_fiscal !== undefined) {
                window.filtrosAdicionales.regimen_fiscal = Array.isArray(params.regimen_fiscal) ? params.regimen_fiscal : [params.regimen_fiscal];
            }
        });

        if (parametrosUrl) {
            console.log("Parámetros decodificados de la URL:", parametrosUrl);

            // 💡 SINCRONIZACIÓN INICIAL DE CHECKS EN MenuSelectorCheck DESDE LA URL
            if (window.MenuSelectorCheck && typeof window.MenuSelectorCheck.setSeleccionesPorKey === 'function') {
                if (parametrosUrl.habilitado !== undefined && parametrosUrl.habilitado !== '') {
                    const estadoStr = parametrosUrl.habilitado == 1 ? 'activo' : 'inactivo';
                    MenuSelectorCheck.setSeleccionesPorKey('f-estado', [estadoStr]);
                }
                if (parametrosUrl.tipo_rfc) {
                    const tipoRfcArr = Array.isArray(parametrosUrl.tipo_rfc) ? parametrosUrl.tipo_rfc : [parametrosUrl.tipo_rfc];
                    MenuSelectorCheck.setSeleccionesPorKey('f-rfc', tipoRfcArr);
                }
                if (parametrosUrl.regimen_fiscal) {
                    const regimenArr = Array.isArray(parametrosUrl.regimen_fiscal) ? parametrosUrl.regimen_fiscal : [parametrosUrl.regimen_fiscal];
                    MenuSelectorCheck.setSeleccionesPorKey('f-regimen', regimenArr);
                }
            }
        }
        else {
            window.habilitado = 1;
        }
    }

    // 1. Inicializamos el acordeón universal y funciones base (que cargan JSON y renderizan carrusel)
    if (typeof InicializarAcordeonUniversal === 'function') {
        InicializarAcordeonUniversal();
    }
    
    await FuncionesIniciales();
    
    // Forzamos el refresco del carrusel para asegurar iluminación instantánea tras leer la URL
    if (window.FiltrosCarruselService) {
        FiltrosCarruselService.refrescar();
    }

    // 2. Inicializamos el Buscador Universal independiente con los IDs estandarizados
    if (window.BuscadorUniversal) {
        BuscadorUniversal.crear({
            inputId: '#buscador-cliente',
            btnResetId: '#btn-reset-buscador-cliente',
            onSearch: (termino) => {
                window.busqueda = termino !== undefined ? termino : $('#buscador-cliente').val();
                window.pagina = 1;
                CargarClientes();
            }
        });
    }

    // 3. Carga inicial de clientes usando variables window
    window.pagina = window.pagina || 1;
    window.registrosPorPagina = window.registrosPorPagina || 25;
    window.busqueda = $('#buscador-cliente').val() || window.busqueda || '';

    CargarClientes();
});

function CargarClientes() {
    try {
        MostrarCargando('Obteniendo información...', false);
        window.pagina = window.pagina || 1;
        window.registrosPorPagina = window.registrosPorPagina || 25;

        const valorInputBuscador = $('#buscador-cliente').val();
        if (valorInputBuscador !== undefined) {
            window.busqueda = valorInputBuscador;
        }

        const filtros = {
            ...(window.filtrosAdicionales || {}),
            habilitado: window.habilitado !== undefined ? window.habilitado : 1,
            buscar: window.busqueda || ''
        };

        console.log("Enviando filtros a API:", filtros);

        // 🌟 Recuperamos el orden actual desde el estado global (o por defecto ID DESC)
        const orden = window.ordenClientes || {
            columna: 'ID',
            direccion: 'DESC'
        };

        Obtener_Clientes_API(window.pagina, window.registrosPorPagina, filtros, orden)
            .then(response => {
                OcultarCargando();
                if (response && response.ok) {
                    console.log(response)
                    const listaDatos = response.data?.datos || [];
                    
                    // 🌟 GUARDAR EL UNIVERSO TOTAL DE IDS FILTRADOS CON NORMALIZACIÓN A STRING
                    const idsCrudos = response.data?.todos_los_ids || listaDatos.map(c => c.ID || c.id);
                    window.todosLosIdsFiltrados = idsCrudos.map(id => String(id));

                    if (response.sinDatos || listaDatos.length === 0) {
                        if (window.carga_inicial) {
                            if (typeof Contenedor_No_Resultados === 'function') {
                                Contenedor_No_Resultados('No se encontraron clientes', '#contenedor-principal');
                            }
                        } else {
                            if (typeof Contenedor_No_Resultados === 'function') {
                                Contenedor_No_Resultados('No se encontraron clientes', '#contenedor-tarjetas');
                            }
                            $('#contenedor-resultados > div:first-child > div.w-p-100.h-30.flex').addClass('d-none');
                            $('#contenedor-paginador').addClass('d-none');
                        }

                        $("#contador-total").text(`0 clientes`);
                    } else {
                        $('#contenedor-resultados > div:first-child > div.w-p-100.h-30.flex').removeClass('d-none');
                        $('#contenedor-paginador').removeClass('d-none');
                        $('#contenedor-tarjetas').find('#contenedor-no-resultados').addClass('d-none');

                        if (response.data?.paginacion && window.PaginadorNumerosService) {
                            PaginadorNumerosService.render({
                                contenedor: '#contenedor-paginador',
                                paginacion: response.data.paginacion,
                                callbackPagina: (nuevaPagina) => {
                                    console.log("Cambiando a la página:", nuevaPagina);
                                    window.pagina = nuevaPagina;
                                    CargarClientes();
                                },
                                callbackRegistros: (nuevoLimite) => {
                                    console.log("Cambiando registros por página a:", nuevoLimite);
                                    window.registrosPorPagina = parseInt(nuevoLimite, 10);
                                    window.pagina = 1;
                                    CargarClientes();
                                }
                            });
                        }

                        $("#contador-total").text(`${listaDatos.length} cliente${listaDatos.length > 1 ? 's' : ''}`);

                        if (window.CardTemplateService) {
                            CardTemplateService.render("#contenedor-tarjetas", listaDatos, {
                                idKey: 'ID',
                                tituloKey: 'nombre_completo',
                                badgeKey: 'RFC',
                                permisoOpciones: window.permiso_editar && window.permiso_eliminar,
                                callbackOpciones: 'AbrirMenuOpcionesCliente(event, ${ID}, this)',
                                configuracionCampos: [
                                    { label: 'Código', columna: 'Codigo_Cliente' },
                                    { label: 'RFC', columna: 'RFC' },
                                    { label: 'Correo', columna: 'Correo' },
                                    { label: 'Teléfono', columna: 'Telefono' },
                                    { label: 'Régimen', columna: 'Regimen_Fiscal' },
                                    { label: 'Registrado', columna: 'Fecha_Registro_Fmt' }
                                ]
                            });
                        }
                    }

                    // 🌟 SINCRONIZAR DOM: Marca automáticamente los checkboxes de la página actual si ya están en el Set global
                    if (window.ClientesSelectionController && typeof window.ClientesSelectionController.sincronizarDOM === 'function') {
                        window.ClientesSelectionController.sincronizarDOM();
                    }

                    window.carga_inicial = false;
                }
            })
            .catch(error => {
                console.error("Error al filtrar clientes:", error);
                OcultarCargando();
                MostrarMensaje('Ocurrió un error', false, false, false);
            });
    } catch (error) {
        console.log(error);
        OcultarCargando();
        MostrarMensaje('Ocurrió un error', false, false, false);
    }
}

// Función centralizada para cargar componentes y filtros iniciales
async function FuncionesIniciales() {
    const $toolbar = $('#viewer-toolbar');
    console.log(window.permiso_crear);
    if (window.permiso_crear) {
        $toolbar.removeClass('d-none');
        if (window.CarouselButtonsNav && typeof botonesToolbarConfig !== 'undefined') {
            CarouselButtonsNav.render('#viewer-toolbar', botonesToolbarConfig);
        }
    } else {
        $toolbar.addClass('d-none');
    }

    // CARGAR CATÁLOGO DE REGÍMENES FISCALES
    if (typeof Obtener_Regimenes_API === 'function') {
        try {
            const regimenesData = await Obtener_Regimenes_API();

            // 1. Procesar Regímenes
            window.regimenes = regimenesData;

            const filtroRegimen = window.filtrosConfiguracionClientes?.find(f => f.id === 'f-regimen');
            if (filtroRegimen && Array.isArray(regimenesData)) {
                filtroRegimen.opciones = regimenesData.map(reg => ({
                    id: reg.id,
                    texto: `${reg.id}\n${reg.descripcion}`
                }));
            }

            console.log("Catálogo de regímenes cargado exitosamente.");

        } catch (error) {
            console.error("Error al cargar los regímenes fiscales:", error);
        }
    }

    // 2. RENDERIZA EL CARRUSEL CON LAS OPCIONES YA CARGADAS
    if (window.FiltrosCarruselService && typeof filtrosConfiguracionClientes !== 'undefined') {
        FiltrosCarruselService.render(
            '#contenedor-filtros', 
            filtrosConfiguracionClientes, 
            (filtroSeleccionado, idBtn) => {
                if (!filtroSeleccionado || !filtroSeleccionado.opciones) return;

                if (window.MenuSelectorCheck && typeof window.MenuSelectorCheck.cerrar === 'function') {
                    window.MenuSelectorCheck.cerrar();
                }

                let seleccionesActuales = [];
                if (window.MenuSelectorCheck && typeof window.MenuSelectorCheck.getSeleccionadosPorKey === 'function') {
                    seleccionesActuales = window.MenuSelectorCheck.getSeleccionadosPorKey(idBtn);
                }

                if (seleccionesActuales.length === 0) {
                    if (idBtn === 'f-estado') {
                        if (window.habilitado !== undefined && window.habilitado !== '') {
                            seleccionesActuales = [window.habilitado == 1 ? 'activo' : 'inactivo'];
                        }
                    } else if (idBtn === 'f-rfc') {
                        seleccionesActuales = window.filtrosAdicionales?.tipo_rfc || [];
                    } else if (idBtn === 'f-regimen') {
                        seleccionesActuales = window.filtrosAdicionales?.regimen_fiscal || [];
                    }
                }

                MenuSelectorCheck.abrir(`#${idBtn}`, filtroSeleccionado.opciones, {
                    multiple: filtroSeleccionado.config?.multiple ?? true,
                    buscador: filtroSeleccionado.config?.buscador ?? false,
                    contenedorTags: '#contenedor-tags-filtros',
                    seleccionados: seleccionesActuales,
                    onChange: (seleccionados) => {
                        window.filtrosAdicionales = window.filtrosAdicionales || {};

                        if (idBtn === 'f-estado') {
                            if (seleccionados.includes('activo')) {
                                window.habilitado = 1;
                            } else if (seleccionados.includes('inactivo')) {
                                window.habilitado = 0;
                            } else {
                                window.habilitado = undefined;
                            }

                            if (window.ClientesSelectionController && typeof window.ClientesSelectionController.limpiar === 'function') {
                                window.ClientesSelectionController.limpiar();
                            }
                        } else if (idBtn === 'f-rfc') {
                            window.filtrosAdicionales.tipo_rfc = seleccionados;
                        } else if (idBtn === 'f-regimen') {
                            window.filtrosAdicionales.regimen_fiscal = seleccionados;
                        }

                        window.pagina = 1;
                        CargarClientes();

                        if (window.FiltrosCarruselService) {
                            FiltrosCarruselService.refrescar();
                        }
                    }
                });
            },
            (idBtn) => {
                if (idBtn === 'f-estado') {
                    return window.habilitado !== undefined && window.habilitado !== '';
                } else if (idBtn === 'f-rfc') {
                    return window.filtrosAdicionales?.tipo_rfc?.length > 0;
                } else if (idBtn === 'f-regimen') {
                    return window.filtrosAdicionales?.regimen_fiscal?.length > 0;
                }
                return false;
            }
        );
    }
 
 // Inicialización del controlador de selección en clientes.js
        if (window.ClientesSelectionController && window.SelectionBarService) {
                
            const refrescarBarra = SelectionBarService.conectar(window.ClientesSelectionController, {
                entidad: 'clientes',
                barra: '#barra-seleccion',
                contador: '#contador-container',
                contenedorBotones: '#acciones-masivas-container',
                // Pasamos una función para que determine los botones de forma dinámica por cada módulo
                botones: () => {
                    const estadoActual = window.habilitado !== undefined ? parseInt(window.habilitado) : 1;
                    return (estadoActual === 0) 
                        ? (window.botones_opciones_deshabilitado || []) 
                        : (window.botones_opciones_habilitado || []);
                }
            });

            window.ClientesSelectionController.init({
                scope: $("#contenedor-resultados"),
                checkItemClass: '.check-item',
                tarjetaClass: '.card-universal',
                claseActiva: 'seleccionada',
                checkAllId: 'check-item-all',
                onChange: refrescarBarra
            });
        }

    // 4. Configuración del menú desplegable de selección masiva (Página actual vs Todos)
    $(document).off('click.abrirMenuSel').on('click.abrirMenuSel', '#btn-menu-seleccion', function(e) {
        e.preventDefault();
        e.stopPropagation();
    
        const opcionesMenu = [
            { id: 'pagina', texto: 'Seleccionar página actual' },
            { id: 'todos', texto: `Seleccionar todos (${window.todosLosIdsFiltrados?.length || 0} registros)` },
            { id: 'ninguno', texto: 'Deseleccionar todos' }
        ];
    
        window.MenuSelectorCheck.abrir(this, opcionesMenu, {
            multiple: false,
            buscador: false,
            onChange: (seleccionadoArray) => {
                const accion = seleccionadoArray[0];
                if (!accion) return;
    
                const controlador = window.ClientesSelectionController;
    
                if (accion === 'pagina') {
                    if (typeof controlador.limpiar === 'function') {
                        controlador.limpiar();
                    }
                    controlador.seleccionarTodo(true);
                } 
                else if (accion === 'todos') {
                    if (window.todosLosIdsFiltrados && Array.isArray(window.todosLosIdsFiltrados)) {
                        window.todosLosIdsFiltrados.forEach(id => {
                            if (typeof controlador.agregar === 'function') {
                                controlador.agregar(String(id));
                            }
                        });
                    }
                    controlador.sincronizarDOM();
                } 
                else if (accion === 'ninguno') {
                    controlador.limpiar();
                }
            }
        });
    });

    $(document).off('click.abrirMenuOrden').on('click.abrirMenuOrden', '#btn-ordenar-registros', function(e) {
        Abrir_Menu_Opciones_Global(e, window.opcionesMenuOrdenar);
    });
}

function AbrirMenuOpcionesCliente(event, idCliente, elementoButton) {
    if (event && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
    }

    const parametrosUrl = (window.UrlStateSyncService && typeof window.UrlStateSyncService.obtenerParametros === 'function')
        ? window.UrlStateSyncService.obtenerParametros() || {}
        : {};

    const habilitado = window.habilitado !== undefined ? parseInt(window.habilitado) : (parametrosUrl.habilitado !== undefined ? parseInt(parametrosUrl.habilitado) : 1);

    const opcionesBase = (habilitado === 0) 
        ? (window.opcionesClienteDeshabilitado || []) 
        : (window.opcionesClienteHabilitado || []);

    const opcionesPermitidas = opcionesBase.filter(op => {
        if (!op.permiso) return true;
        return window.PermisosService && typeof window.PermisosService.tienePermiso === 'function' 
            ? PermisosService.tienePermiso(op.permiso) 
            : true;
    });

    if (opcionesPermitidas.length === 0) {
        console.warn("No hay opciones disponibles para este cliente con los permisos actuales.");
        return;
    }

    const opcionesConId = opcionesPermitidas.map(op => ({
        ...op,
        callback: () => {
            if (window.UrlStateSyncService && typeof window.UrlStateSyncService.generarUrlConEstado === 'function') {
                const paramsActuales = window.UrlStateSyncService.obtenerParametros() || {};
                window.UrlStateSyncService.generarUrlConEstado({
                    ...paramsActuales,
                    buscar: window.busqueda || paramsActuales.buscar || '',
                    pagina: window.pagina || paramsActuales.pagina || 1,
                    cliente_seleccionado: idCliente,
                    accion_actual: op.texto
                });
            }

            if (typeof op.callback === 'function') {
                op.callback(idCliente);
            }
        }
    }));

    if (typeof Abrir_Menu_Opciones_Global === 'function') {
        Abrir_Menu_Opciones_Global(elementoButton, opcionesConId);
    } else {
        console.warn("Abrir_Menu_Opciones_Global no está disponible.");
    }
}

function EditarCliente(id, seccion) {
    console.log(seccion);
    CrearVentanaIframe(
        'Editar cliente',
        '../components/editar.cliente.php',
        '620px',
        true,
        true,
        function (iframeElement) {
            let datos = {
                id: id,
                seccion: seccion
            };
            $.messenger.send(iframeElement, 'datos_iniciales', datos);
        }
    );
}
function ObtenerInformacionClientePorId(idCliente) {
    if (idCliente === undefined || idCliente === null || idCliente === '') {
        return null;
    }

    const idBuscado = String(idCliente);
    const fuentes = [
        window.clientesCache,
        window.cliente,
        window.datosClientes,
        window.listaClientes,
        window.clientesData
    ];

    let informacion = null;

    for (const fuente of fuentes) {
        if (Array.isArray(fuente)) {
            const encontrado = fuente.find((item) =>
                String(item?.id ?? item?.ID ?? item?.cliente_id ?? '') === idBuscado
            );
            if (encontrado) {
                informacion = encontrado;
                break;
            }
        } else if (fuente && typeof fuente === 'object') {
            if (fuente[idCliente] && typeof fuente[idCliente] === 'object') {
                informacion = fuente[idCliente];
                break;
            }
            if (fuente[idBuscado] && typeof fuente[idBuscado] === 'object') {
                informacion = fuente[idBuscado];
                break;
            }
        }
    }

    if (typeof EnviarMensajeCliente === 'function') {
        EnviarMensajeCliente(informacion, idCliente);
    }

    return informacion;
}

function ObtenerCorreoComposerInstancia() {
    if (window.correoComposer && typeof window.correoComposer === 'object') {
        return window.correoComposer;
    }
    if (window.composer && typeof window.composer === 'object') {
        window.correoComposer = window.composer;
        return window.composer;
    }
    if (typeof CorreoComposerService === 'function') {
        const usuarioActualId = Number(window.usuario_actual || window.PreferenciasUsuario?.usuario_id || 48);
        const instancia = new CorreoComposerService({
            usuarioId: usuarioActualId,
            urlEnviar: 'api/correo_enviar.php',
            urlBorradores: 'controllers/borradores.php',
            urlGuardarBorrador: 'controllers/borradores.php',
            urlObtenerBorrador: 'controllers/borradores.php'
        });
        window.correoComposer = instancia;
        window.composer = instancia;
        return instancia;
    }
    return null;
}

function AsignarDestinatarioYAsuntoComposer(composer, correoDestino, asuntoSugerido) {
    if (!composer || !composer.state) return;

    composer.state.abierto = true;
    composer.state.minimizado = false;

    if (typeof composer._setVisible === 'function' && composer.$modal) {
        composer._setVisible(composer.$modal, true, 'flex');
    }

    if (correoDestino) {
        const recipients = composer.state.recipients || (composer.state.recipients = {
            para: [],
            cc: [],
            cco: [],
            replyTo: []
        });

        if (!Array.isArray(recipients.para)) {
            recipients.para = [];
        }

        const existe = recipients.para.some((item) => {
            const addr = typeof item === 'string'
                ? item
                : String(item?.correo ?? item?.email ?? item?.direccion ?? '').trim();
            return addr.toLowerCase() === correoDestino.toLowerCase();
        });

        if (!existe) {
            recipients.para.push(correoDestino);
        }

        if (typeof composer._renderRecipients === 'function') {
            composer._renderRecipients('para');
        } else if (typeof window.jQuery !== 'undefined') {
            const $inputPara = window.jQuery('#gc-input-para, [name="para"], [data-campo="para"]').first();
            if ($inputPara.length) {
                $inputPara.val(recipients.para.join(', ')).trigger('change');
            }
        }
    }

    if (asuntoSugerido) {
        composer.state.asunto = asuntoSugerido;
        if (typeof window.jQuery !== 'undefined') {
            const $inputAsunto = window.jQuery('#gc-input-asunto, [name="asunto"], #asunto-correo').first();
            if ($inputAsunto.length && !$inputAsunto.val()) {
                $inputAsunto.val(asuntoSugerido).trigger('input');
            }
        }
    }

    if (typeof composer._notificarCambioBorrador === 'function') {
        composer._notificarCambioBorrador(300);
    }
}

function EnviarMensajeCliente(informacion, id) {
    console.log(informacion, id);

    if (!informacion) return;

    const correoDestino = String(
        informacion.Correo
        ?? informacion.email
        ?? informacion.correo_electronico
        ?? informacion.mail
        ?? ''
    ).trim();

    const nombreCliente = String(
        informacion.nombre
        ?? informacion.razon_social
        ?? informacion.nombre_completo
        ?? ''
    ).trim();

    if (!correoDestino) {
        console.warn('[Clientes] El cliente no tiene correo electrónico registrado:', informacion);
        if (typeof MostrarMensaje === 'function') {
            MostrarMensaje('Este cliente no cuenta con un correo electrónico registrado.', false, false, false);
        }
        return;
    }

    const composer = ObtenerCorreoComposerInstancia();
    const asuntoSugerido = nombreCliente ? `Contacto - ${nombreCliente}` : '';

    if (composer) {
        composer.state.abierto = true;
        composer.state.minimizado = false;

        if (typeof composer.nuevoCorreo === 'function') {
            composer.nuevoCorreo();
        } else if (typeof composer.abrir === 'function') {
            composer.abrir();
        }

        if (typeof composer._setVisible === 'function' && composer.$modal) {
            composer._setVisible(composer.$modal, true, 'flex');
        }

        const aplicarPara = () => {
            if (typeof composer._agregarChip === 'function') {
                composer._agregarChip('para', correoDestino, nombreCliente);
            } else if (typeof composer._setRecipients === 'function') {
                composer._setRecipients('para', [{ nombre: nombreCliente, email: correoDestino }]);
            }

            if (typeof composer._renderChips === 'function') {
                composer._renderChips('para');
            }
        };

        aplicarPara();
        setTimeout(aplicarPara, 60);

        if (asuntoSugerido) {
            composer.state.asunto = asuntoSugerido;
            const $asunto = window.jQuery('#gcInput_asunto, #gc-composer-asunto, #gc-input-asunto, input[name="asunto"]').first();
            if ($asunto.length && !$asunto.val()) {
                $asunto.val(asuntoSugerido).trigger('input');
            }
        }
    }

    if (typeof window.jQuery !== 'undefined') {
        window.jQuery(document).trigger('correo:enviar_cliente', [{
            id: id ?? informacion?.id ?? null,
            correo: correoDestino,
            nombre: nombreCliente,
            asunto: asuntoSugerido,
            cliente: informacion,
            composer
        }]);
    }
}