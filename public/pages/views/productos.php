<!DOCTYPE html>
<html lang="es">
<?php
$configModulo = [
    'titulo' => 'Productos',
    'buscador' => [
        'placeholder' => 'Ingresa la descripción, código o SKU del producto',
        'id_input' => 'buscador-productos',
        'id_btn_reset' => 'btn-reset-buscador-producto'
    ],
];
$tituloPage = $configModulo['titulo'];
ob_start();
?>

<head>
    <meta charset="UTF-8">
    <title><?php echo $tituloPage ?? 'Sistema'; ?></title>
    <!-- Incluimos tus estilos y configuraciones globales -->
    <?php
    include_once __DIR__ . '/../include/include.php';
    include_once __DIR__ . '/../include/script.php';
    include_once __DIR__ . '/../include/modal/script.php';
    ?>
</head>

<body>

    <div class="w-vw-100 h-vh-100 flex flex-column">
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
        <div class="w-p-100 h-calc-100-60 flex flex-column flex-1 min-h-0 p-2">
            <?php if (!empty($configModulo['boton_atras'])): ?>
                <div class="flex">
                    <a type="button" class="btn btn-secondary fw-600 flex shrink-0 gap-2 items-center"
                        href="<?php echo $configModulo['href_atras'] ?>"
                        style="flex-shrink: 0; white-space: nowrap;" id="smtp-boton-guardar">
                        <i class="icon vf-ic_fluent_arrow_left_24_filled fs-5"></i>
                        <span>Atrás</span>
                    </a>
                </div>
            <?php endif; ?>
            <div class="w-p-100 fw-600 fs-4 my-2 text-gray-700  flex align-items-center justify-content-between">
                <div class="flex-1 flex justify-start items-center pl-3 p-2 rounded-8" style="border-left: 6px solid var(--warning);">
                    <span><?php echo $configModulo['titulo'] ?></span>
                </div>
                <div class="flex gap-2">
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="precios" title="Vista precios">
                        <i class="fs-8 ph ph-currency-dollar"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="existencias" title="Vista existencias">
                        <i class="fs-8 vf-ic_fluent_box_multiple_24_filled"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="ubicacion" title="Vista ubicación">
                        <i class="fs-8 ph ph-map-pin"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="empaque" title="Vista empaque">
                        <i class="fs-8 vf-ic_fluent_box_24_filled"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="relacionados" title="Vista relacionados">
                        <i class="fs-8 ph ph-link"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="detalle" title="Vista detalle">
                        <i class="fs-8 vf-ic_fluent_apps_list_detail_24_filled"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative cursor-pointer btn-vista-producto" data-vista="fiscal" title="Vista fiscal">
                        <i class="fs-8 ph ph-receipt"></i>
                        <span class="position-absolute top-0 right-0 bg-danger text-white fw-bold rounded-full flex-center w-18 h-18 fs-0 border-white" style="display:none; transform: translate(0%, -5%);">
                        </span>
                    </a>
                </div>
            </div>
            <!-- Barra de Acciones Superior (Botones Atrás / Guardar Dinámicos) -->
            <div class="w-p-100 h-50 mb-2 bg-gray-200 flex p-2 items-center box-sizing rounded-8 gap-2" id="viewer-toolbar">
            </div>

            <!-- Contenido Dinámico -->
            <div class="flex-1 min-h-0 flex flex-column overflow-hidden row-gap-1" id="contenedor-principal">

                <!-- Buscador / Input -->
                <div class="w-p-100 h-40 flex gap-2">
                    <input type="text" name="codigo_postal" class="w-p-100 h-40 input-mayus" id="<?php echo $configModulo['buscador']['id_input']; ?>"
                        placeholder="<?php echo $configModulo['buscador']['placeholder']; ?>" autocomplete="off" maxlength="200">
                    <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40"
                        id="<?php echo $configModulo['buscador']['id_btn_reset']; ?>" title="Limpiar búsqueda">
                        <i class="ph ph-x fs-6"></i>
                    </a>
                    <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" title="Limpiar búsqueda">
                        <i class="vf-ic_fluent_barcode_scanner_24_filled"></i>
                    </a>
                </div>

                <!-- Filtros Carrusel -->
                <div class="w-p-100 h-30 my-1 flex items-center gap-1 fila-filtros-productos">
                    <div class="flex-1 min-w-0 h-p-100 flex items-center overflow-hidden" id="contenedor-filtros">

                    </div>
                    <div class="h-p-100 flex px-1 gap-1 w-200 shrink-0" id="contenedor-select-sucursales">

                    </div>
                </div>

                <!-- Resultados -->
                <div class="flex-1 flex flex-column position-relative overflow-auto custom-scroll" id="contenedor-resultados">
                    <div class="flex-1 min-h-0 flex flex-column">

                        <!-- Cabecera de la tabla / lista con checkbox general y barra de selección -->
                        <div class="w-p-100 h-30 flex col-gap-2 px-2">
                            <div class="flex col-gap-3">
                                <div class="w-20 flex justify-center items-center">
                                    <input type="checkbox" id="check-item-all" class="checkbox-round">
                                </div>
                                <div class="w-20 flex justify-center items-center">
                                    <a class="btn w-30 h-30 btn-ghost rounded-md flex-center position-relative" id="btn-menu-seleccion">
                                        <i class="fs-8 vf-ic_fluent_caret_down_24_filled"></i>
                                    </a>
                                </div>
                            </div>

                            <div class="flex-1 position-relative flex items-center h-p-100" id="contenedor-contador">

                                <!-- Contador General Base -->
                                <div class="bg-gray-200 col-gap-2 w-p-100 h-p-100 rounded-md items-center px-2 flex position-absolute top-0 left-0">
                                    <span class="rounded-8 bg-brand-soft px-2 h-30 flex items-center justify-center text-brand-blue fw-600 lh-1" id="contador-total">
                                        0
                                    </span>
                                </div>

                                <!-- Barra Flotante de Selección Masiva -->
                                <div class="bg-gray-200 col-gap-2 w-p-100 h-p-100 rounded-md items-center px-2 flex position-absolute top-0 left-0 z-index-10 d-none" id="barra-seleccion">

                                    <!-- Contador de seleccionados (inyectado por JS) -->
                                    <div id="contador-container" class="flex items-center h-p-100"></div>

                                    <!-- Botones de acciones masivas -->
                                    <div id="acciones-masivas-container" class="flex items-center gap-2 h-p-100"></div>
                                </div>

                            </div>

                            <div class="flex justify-center items-center">
                                <a class="btn btn-secondary rounded-md flex-center shrink-0 w-30 h-30"
                                    id="btn-ordenar-registros" title="Ordenar registros">
                                    <i class="vf-ic_fluent_arrow_sort_24_filled fs-6"></i>
                                </a>
                            </div>
                        </div>

                        <!-- Contenedor de Tarjetas -->
                        <div class="flex-1 min-h-0 overflow-auto custom-scroll my-2" id="contenedor-tarjetas">
                        </div>
                    </div>

                    <!-- Paginador -->
                    <div class="w-p-100 h-40 bg-gray-300 flex rounded-md flex items-center justify-between px-3" id="contenedor-paginador">
                    </div>
                </div>
            </div>

        </div>
    </div>


</body>
<script src="../../../public/js/components/pages/views/productos/vistas.js"></script>
<script src="../../../public/js/variables/productos.js"></script>
<script src="../../../public/js/ajax/pages/productos.js"></script>
<script src="../../../public/js/components/pages/views/productos/helpers.js"></script>
<script src="../../../public/js/components/pages/views/productos.js"></script>