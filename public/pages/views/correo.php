<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
?>
<!DOCTYPE html>
<html lang="es" class="h-vh-100">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Correo</title>
    <!-- Estilos y configuraciones globales -->
    <?php
    include_once __DIR__ . '/../include/include.php';
    include_once __DIR__ . '/../include/script.php';
    include_once __DIR__ . '/../include/modal/script.php';
    ?>
</head>

<body>
    <div class="w-p-100 h-vh-100 flex flex-column gc-gmail-shell">
        <!-- Menús del Sistema -->
        <div class="w-p-100">
            <?php
            include_once __DIR__ . "/../include/menu/menu.php";
            include_once __DIR__ . "/../include/menu/lateral.php";
            include_once __DIR__ . "/../include/menu/sesion.php";
            include_once __DIR__ . '/../include/menu/script.php';
            ?>
        </div>

        <!-- Contenedor Principal de la Página -->
        <div class="w-p-100 h-calc-100-60 flex flex-1 min-h-0 p-2 gap-2">

            <!-- Barra Lateral Izquierda Estilo Google (Redactar + Carpetas) -->
            <aside class="gc-sidebar-google flex flex-column gap-3 min-h-0 py-1">
                <div class="px-1 shrink-0 flex">
                    <button type="button" class="btn btn-primary fw-600 flex items-center gap-2 gc-compose-google"
                        id="<?php echo htmlspecialchars($idBotonNuevoCorreo ?? 'btn-nuevo-correo', ENT_QUOTES, 'UTF-8'); ?>"
                        aria-label="Redactar correo nuevo">
                        <i class="ph ph-pencil-simple fs-5"></i>
                        <span class="gc-compose-label">Redactar</span>
                    </button>
                </div>

                <nav class="flex-1 min-h-0 overflow-auto custom-scroll flex flex-column pr-1" id="contenedor-filtros-correo" aria-label="Carpetas de correo">
                    <button type="button" class="gc-nav-item is-active" data-carpeta="inbox" id="carpeta-inbox" title="Recibidos">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-tray fs-5"></i>
                            <span class="gc-nav-label text-truncate">Recibidos</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-inbox"></span>
                    </button>
                    <button type="button" class="gc-nav-item" data-carpeta="starred" id="carpeta-starred" title="Destacados">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-star fs-5"></i>
                            <span class="gc-nav-label text-truncate">Destacados</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-starred"></span>
                    </button>
                    <button type="button" class="gc-nav-item" data-carpeta="sent" id="carpeta-sent" title="Enviados">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-paper-plane-right fs-5"></i>
                            <span class="gc-nav-label text-truncate">Enviados</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-sent"></span>
                    </button>
                    <button type="button" class="gc-nav-item" data-carpeta="drafts" id="carpeta-drafts" title="Borradores">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-file-text fs-5"></i>
                            <span class="gc-nav-label text-truncate">Borradores</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-drafts"></span>
                    </button>
                    <button type="button" class="gc-nav-item" data-carpeta="spam" id="carpeta-spam" title="Spam">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-warning-octagon fs-5"></i>
                            <span class="gc-nav-label text-truncate">Spam</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-spam"></span>
                    </button>
                    <button type="button" class="gc-nav-item" data-carpeta="trash" id="carpeta-trash" title="Papelera">
                        <span class="flex items-center gap-3 min-w-0">
                            <i class="ph ph-trash fs-5"></i>
                            <span class="gc-nav-label text-truncate">Papelera</span>
                        </span>
                        <span class="gc-nav-contador" id="contador-trash"></span>
                    </button>

                    <div class="mt-auto pt-3 px-2 border-top text-muted fs-2 flex items-center gap-2" id="gc-sync-estado-carpeta" aria-live="polite">
                        <i class="ph ph-clock-counter-clockwise shrink-0"></i>
                        <span class="text-truncate" id="gc-sync-texto-carpeta">Sin actualizar</span>
                    </div>
                </nav>
            </aside>

            <!-- Columna Derecha: Buscador Superior + Bandeja + Visor de Mensaje -->
            <div class="flex-1 min-h-0 flex flex-column overflow-hidden gap-2" id="contenedor-principal">

                <!-- Barra de Búsqueda Redondeada Estilo Google -->
                <div class="w-p-100 flex items-center gap-2 px-3 gc-search-pill shrink-0 bg-white rounded-8" id="viewer-toolbar" role="search">
                    <i class="ph ph-magnifying-glass fs-5 text-gray-600 shrink-0"></i>
                    <input type="text" name="busqueda_correo" class="w-p-100 bg-transparent border-0"
                        placeholder="Buscar en el correo" autocomplete="off" maxlength="200" id="buscador-correo"
                        aria-label="Buscar en el correo" style="outline: none;">
                    <button type="button" class="btn btn-ghost rounded-full flex-center shrink-0 w-30 h-30"
                        id="btn-reset-buscador-correo" title="Borrar búsqueda" aria-label="Borrar búsqueda" style="display: none;">
                        <i class="ph ph-x fs-5"></i>
                    </button>
                    <button type="button" class="btn btn-ghost rounded-full flex-center shrink-0 w-30 h-30"
                        id="btn-sincronizar-correo" title="Sincronizar bandeja" aria-label="Sincronizar bandeja">
                        <i class="ph ph-arrows-clockwise fs-5"></i>
                    </button>
                </div>

                <!-- Bandeja Principal -->
                <div class="flex-1 flex flex-column min-h-0 gc-mail-surface p-2" id="contenedor-resultados">

                    <!-- Barra de progreso superior (el JS la muestra/oculta con la clase d-none) -->
                    <div class="gc-progreso d-none" id="contenedor-cargando" role="progressbar" aria-label="Cargando correos" aria-busy="true">
                        <div class="gc-progreso-barra"></div>
                    </div>

                    <div class="flex-1 min-h-0 flex flex-column gap-2">

                        <!-- Barra Superior de Bandeja: Selección Masiva, Contador, Filtros Rápidos y Vista -->
                        <div class="w-p-100 flex items-center justify-between flex-wrap gap-2 px-2 shrink-0" style="min-height: 30px;">

                            <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0" id="contenedor-contador">

                                <!-- Estado Normal: Contador + Chips de Filtros -->
                                <div class="col-gap-2 items-center flex flex-wrap row-gap-2" id="barra-filtros-normal">
                                    <span class="rounded-8 bg-brand-soft p-2 h-30 flex items-center justify-center text-brand-blue fw-600 lh-1 h-35" id="contador-total">
                                        0
                                    </span>

                                    <div class="gc-filtros-rapidos" id="gc-filtros-rapidos" role="group" aria-label="Filtros rápidos de correo">
                                        <button type="button" class="gc-filtro-chip is-active" data-filtro="todos">
                                            Todos
                                        </button>
                                        <button type="button" class="gc-filtro-chip" data-filtro="no_leidos">
                                            <i class="ph ph-envelope-simple"></i>
                                            <span>No leídos</span>
                                        </button>
                                        <button type="button" class="gc-filtro-chip" data-filtro="destacados">
                                            <i class="ph ph-star"></i>
                                            <span>Destacados</span>
                                        </button>
                                        <button type="button" class="gc-filtro-chip" data-filtro="adjuntos">
                                            <i class="ph ph-paperclip"></i>
                                            <span>Con adjuntos</span>
                                        </button>
                                    </div>
                                </div>

                                <!-- Estado Selección: Barra Flotante de Acciones Masivas -->
                                <div class="bg-gray-200 col-gap-2 w-p-100 h-30 rounded-md items-center px-2 flex z-index-10 d-none" id="barra-seleccion-correo">

                                    <div id="contador-container" class="flex items-center h-p-100">
                                        <span class="rounded-8 bg-brand-soft px-2 h-30 flex items-center justify-center text-brand-blue fw-600 lh-1" id="contador-seleccion">
                                            0
                                        </span>
                                    </div>

                                    <div id="acciones-masivas-container" class="flex items-center gap-2 h-p-100">
                                        <button type="button" class="btn w-30 h-30 btn-secondary rounded-3xl flex-center"
                                            title="Eliminar seleccionados" aria-label="Eliminar seleccionados" id="boton-eliminar-seleccionados">
                                            <i class="icon fs-5 vf-ic_fluent_delete_24_filled"></i>
                                        </button>
                                        <button type="button" class="btn w-30 h-30 btn-secondary rounded-3xl flex-center"
                                            title="Marcar como leídos" aria-label="Marcar como leídos" id="boton-marcar-leidos-seleccionados">
                                            <i class="icon fs-5 vf-ic_fluent_mail_read_24_filled"></i>
                                        </button>
                                    </div>
                                </div>

                            </div>

                            <!-- Selector de Vista (Lista / Tarjetas) -->
                            <div class="gc-vista-toggle shrink-0">
                                <button type="button" class="btn btn-option rounded-full flex-center shrink-0 w-30 h-30 text-brand"
                                    id="boton-vista-lista" title="Vista lista" aria-label="Vista lista">
                                    <i class="vf-ic_fluent_text_bullet_list_ltr_24_filled fs-6"></i>
                                </button>
                                <button type="button" class="btn btn-option rounded-full flex-center shrink-0 w-30 h-30 text-brand"
                                    id="boton-vista-tarjetas" title="Vista tarjetas" aria-label="Vista tarjetas">
                                    <i class="vf-ic_fluent_grid_24_filled fs-6"></i>
                                </button>
                            </div>
                        </div>

                        <!-- Contenedor Principal Dinámico (Filas o Tarjetas controladas por JS) -->
                        <div class="flex-1 min-h-0 flex flex-column overflow-auto custom-scroll p-1 position-relative" id="contenedor-tarjetas">
                        </div>

                        <!-- Paginador Inferior -->
                        <div class="gc-paginador shrink-0" id="gc-paginador" aria-label="Paginación de correos">
                            <div class="gc-paginador-izq">
                                <span class="gc-paginador-rango" id="gc-paginador-rango">0–0 de 0</span>
                                <div class="gc-paginador-tamano-wrap">
                                    <span>Mostrar</span>
                                    <div id="gc-select-limite-wrap"></div>
                                </div>
                            </div>

                            <div class="gc-paginador-der">
                                <div class="gc-paginador-nav">
                                    <button type="button" class="gc-paginador-btn btn btn-secondary" id="gc-pag-primera" title="Primera página" aria-label="Primera página" disabled>
                                        <i class="ph ph-caret-double-left"></i>
                                    </button>
                                    <button type="button" class="gc-paginador-btn btn btn-secondary" id="gc-pag-anterior" title="Página anterior" aria-label="Página anterior" disabled>
                                        <i class="ph ph-caret-left"></i>
                                    </button>
                                    <div id="gc-pag-numeros" class="flex items-center gap-1"></div>
                                    <button type="button" class="gc-paginador-btn btn btn-secondary" id="gc-pag-siguiente" title="Página siguiente" aria-label="Página siguiente" disabled>
                                        <i class="ph ph-caret-right"></i>
                                    </button>
                                    <button type="button" class="gc-paginador-btn btn btn-secondary" id="gc-pag-ultima" title="Última página" aria-label="Última página" disabled>
                                        <i class="ph ph-caret-double-right"></i>
                                    </button>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

                <!-- Visor de Mensaje Abierto -->
                <div class="flex-1 flex flex-column min-h-0 gc-mail-surface p-3 d-none" id="gc-visor-mensaje" aria-live="polite">
                    <div class="flex items-center justify-between gap-2 pb-2 border-bottom shrink-0" style="border-color: var(--gc-borde);">
                        <button type="button" class="btn btn-ghost rounded-full flex items-center gap-2 px-3 py-1" id="gc-btn-volver-bandeja">
                            <i class="ph ph-arrow-left fs-5"></i>
                            <span class="fs-4 fw-600">Volver</span>
                        </button>
                        <div class="flex items-center gap-1" id="gc-visor-acciones">
                            <button type="button" class="btn btn-ghost rounded-full w-30 h-30 flex-center" id="gc-visor-destacar" title="Destacar">
                                <i class="ph ph-star fs-5"></i>
                            </button>
                            <button type="button" class="btn btn-ghost rounded-full w-30 h-30 flex-center" id="gc-visor-eliminar" title="Eliminar">
                                <i class="ph ph-trash fs-5"></i>
                            </button>
                        </div>
                    </div>

                    <div class="flex-1 min-h-0 overflow-auto custom-scroll pt-3 flex flex-column gap-3" id="gc-visor-cuerpo-scroll">
                        <h2 class="m-0 fs-5 fw-700" id="gc-visor-asunto">(Sin asunto)</h2>

                        <div class="flex items-center justify-between flex-wrap gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="gc-avatar shrink-0 inline-flex items-center justify-center rounded-circle text-white fw-600 fs-4"
                                    id="gc-visor-avatar" style="width: 36px; height: 36px;">?</span>
                                <div class="min-w-0">
                                    <div class="fs-4 fw-600 text-truncate" id="gc-visor-remitente"></div>
                                    <div class="fs-3 text-gray-500 text-truncate" id="gc-visor-para"></div>
                                </div>
                            </div>
                            <div class="fs-3 text-gray-500" id="gc-visor-fecha"></div>
                        </div>

                        <div id="gc-visor-adjuntos" class="flex flex-wrap gap-2"></div>

                        <div class="pt-2 border-top flex-1" id="gc-visor-cuerpo" style="border-color: var(--gc-borde); line-height: 1.55; word-break: break-word;"></div>
                    </div>
                </div>

            </div>

        </div>
    </div>

    <script src="../../js/components/pages/views/correo/bandeja.state.js"></script>
    <script src="../../js/components/pages/views/correo/bandeja.format.js"></script>
    <script src="../../js/components/pages/views/correo/bandeja.render.js"></script>
    <script src="../../js/components/pages/views/correo/bandeja.sync.js"></script>
    <script src="../../js/components/pages/views/correo/bandeja.visor.js"></script>
    <script src="../../js/components/pages/views/correo/bandeja.ui.js"></script>
</body>

</html>