<?php

// 1. Título de la pestaña
$tituloPage = "Nuevo producto";
$mostrarBotonGuardar = false;

/* ---------- Helpers de plantilla ---------- */
if (!function_exists('wizard_cabecera')) {
    function wizard_cabecera(string $badge, string $titulo, string $descripcion): void
    {
        $badge = htmlspecialchars($badge);
        $titulo = htmlspecialchars($titulo);
        $descripcion = htmlspecialchars($descripcion);
        echo <<<HTML
        <div class="w-p-100 p-2 box-sizing bg-blue-03618d card-header js-header-toggle cursor-pointer flex flex-column row-gap-2 border-l-4 rounded-l-8 border-primary">
            <div class="flex items-center col-gap-2">
                <span class="bg-brand-soft rounded-8 fw-600 fs-3 px-2 py-1 text-brand wizard-step-badge">{$badge}</span>
                <span class="fw-600 flex justify-start items-center">{$titulo}</span>
            </div>
            <span class="fs-2 text-gray-500">{$descripcion}</span>
        </div>
HTML;
    }
}

if (!function_exists('wizard_navegacion')) {
    function wizard_navegacion(?int $anterior, ?int $siguiente, ?string $idSiguiente = null): void
    {
        $justify = $anterior === null ? 'justify-end' : 'justify-between';
        echo '<div class="flex ' . $justify . '">';
        if ($anterior !== null) {
            echo '<button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="' . $anterior . '">Anterior</button>';
        }
        if ($siguiente !== null) {
            $id = $idSiguiente ? ' id="' . htmlspecialchars($idSiguiente) . '"' : '';
            echo '<button type="button" class="btn btn-primary js-wizard-next fw-600"' . $id . ' data-target-step="' . $siguiente . '">Siguiente</button>';
        }
        echo '</div>';
    }
}
// 2. Búfer para capturar el HTML
ob_start();
?>

<style>
    .grid-auto {
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fit, minmax(var(--min, 230px), 1fr));
    }

    .grid-min-150 {
        --min: 150px;
        gap: 10px;
    }

    .grid-min-255 {
        --min: 255px;
    }

    .grid-min-300 {
        --min: 300px;
        gap: 14px;
    }

    .separador-card {
        border-bottom: 1px solid rgba(15, 23, 42, 0.08);
    }
</style>

<form class="w-p-100 h-p-100 py-2 flex flex-column" id="form-producto-wizard" novalidate autocomplete="off">
    <div class="w-p-100 mb-3" id="contenedor-timeline">
        <!-- El TimelineUI se renderizará aquí automáticamente -->
    </div>

    <div class="w-p-100 my-2 px-2 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <span class="bg-brand-soft rounded-8 fw-600 fs-3 px-3 py-1 text-brand wizard-step-badge d-inline-flex align-items-center gap-1 border border-brand-subtle" style="letter-spacing: 0.01em; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);">
            <span>Última vez guardado:</span>
            <span class="fw-700" id="span-tiempo-guardado">Nunca</span>
        </span>
    </div>

    <div class="w-p-100 flex flex-column js-wizard-container flex-1 min-w-0 ocultar-scroll p-3" id="form-gestion-producto">

        <!-- Paso 1: Identificación -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-identificacion" data-step-id="identificacion">
            <?php wizard_cabecera('Paso 1', 'Identificación', 'Define el código de barras principal y el SKU interno del producto.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="input-codigo" class="block mb-1 fs-3 fw-600 pl-2">Código</label>
                            <div class="flex items-center gap-2">
                                <div class="flex flex-column flex-1 min-w-0">
                                    <input type="text" name="codigo" class="w-p-100 h-40 input-mayus rounded-8" id="input-codigo" placeholder="Ingresa el código de barras" autocomplete="off">
                                    <span class="error-produ-msg fs-2 text-danger mt-1 pl-2 fw-600" id="span-codigo" style="display: none;"></span>
                                </div>
                                <button type="button" class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="boton-scan-codigo" title="Escanear código" aria-label="Escanear código">
                                    <i class="vf-ic_fluent_barcode_scanner_24_filled fs-6"></i>
                                </button>
                                <button type="button" class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="boton-generar-codigo" title="Generar código" aria-label="Generar código">
                                    <i class="ph ph-magic-wand fs-6"></i>
                                </button>
                            </div>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="input-sku" class="block mb-1 fs-3 fw-600 pl-2">SKU</label>
                            <div class="flex items-center gap-2">
                                <input type="text" name="sku" class="w-p-100 h-40 input-mayus input-50 rounded-8 flex-1" id="input-sku" placeholder="Ingresa el SKU (opcional)" autocomplete="off">
                                <button type="button" class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40 btn-active" id="boton-block-sku" title="Bloquear SKU" aria-label="Bloquear SKU" aria-pressed="false">
                                    <i class="vf-ic_fluent_lock_open_24_filled fs-6"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="flex justify-end">
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" data-target-step="2" id="identificacion-boton-siguiente">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 2: Información básica -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-basico" data-step-id="basico">
            <?php wizard_cabecera('Paso 2', 'Información básica', 'Escribe un nombre claro y asigna categoría y marca para facilitar la búsqueda.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle d-none">
                <div class="my-3 flex flex-column gap-4">
                    <div class="row-gap-0 flex flex-column">
                        <label for="producto-input-nombre" class="block mb-1 fs-3 fw-600 pl-2">Nombre del producto</label>
                        <div class="flex items-center gap-2">
                            <input type="text" name="nombre" class="w-p-100 h-40 input-mayus input-100 rounded-8" id="producto-input-nombre" placeholder="Ingresa el nombre comercial del producto" autocomplete="off">
                        </div>
                    </div>

                    <div class="row-gap-0 flex flex-column">
                        <label for="producto-textarea-descripcion" class="block mb-1 fs-3 fw-600 pl-2">Descripción detallada <span class="text-gray-500 fw-500 fs-2">(opcional)</span></label>
                        <div class="flex items-center gap-2">
                            <textarea id="producto-textarea-descripcion" name="descripcion" class="form-control w-full ml-textarea rounded-8" rows="3" placeholder="Escribe una descripción detallada del producto..."></textarea>
                        </div>
                    </div>

                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <span id="label-categoria" class="block mb-1 fs-3 fw-600 pl-2">Categoría</span>
                            <div class="flex items-center gap-2 flex-column row-gap-1">
                                <div class="w-p-100 h-40" id="contenedor-categoria"></div>
                                <span class="rounded-8 bg-brand-soft p-2 text-brand-blue fw-600 fs-2 w-p-100 text-left">Para administrar las categorías ve al módulo categorías</span>
                            </div>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <span id="label-marca" class="block mb-1 fs-3 fw-600 pl-2">Marca</span>
                            <div class="flex items-center gap-2">
                                <div class="h-40 flex-1" id="contenedor-marcas" role="group" aria-labelledby="label-marca"></div>
                                <button type="button" class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="nuevo-producto-boton-marca" title="Nueva marca" aria-label="Nueva marca">
                                    <i class="vf-ic_fluent_add_24_filled fs-6"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <?php wizard_navegacion(1, 3, 'descripcion-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 3: Imágenes -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-imagenes" data-step-id="imagenes">
            <?php wizard_cabecera('Paso 3', 'Imágenes', 'Agrega fotografías nítidas del producto y sus presentaciones.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle d-none">
                <div class="my-3 flex flex-column gap-4" id="contenedor-galeria-productos"></div>
                <?php wizard_navegacion(2, 4, 'imagenes-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 4: Cómo viene empacado -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-empaque" data-step-id="empaque">
            <?php wizard_cabecera('Paso 4', 'Cómo viene empacado', 'De lo más grande a lo más pequeño. El total de piezas se calcula solo.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle d-none">
                <div class="my-3 flex flex-column gap-4">
                    <!-- Unidad base -->
                    <div class="flex flex-wrap items-center justify-between gap-3 bg-gray-100 p-3 rounded-8">
                        <label for="empaque-unidad-base" class="flex items-center gap-2 fs-3 fw-600 m-0">
                            <span>Unidad base:</span>
                            <input type="text" id="empaque-unidad-base" name="unidad_base" class="input-mayus" style="width:140px" value="PIEZA" placeholder="Ej. PIEZA">
                        </label>
                        <span class="fs-2 text-gray-500 fw-500">Define el nivel mínimo de venta o conteo.</span>
                    </div>

                    <!-- Niveles de empaque (de mayor a menor jerarquía) -->
                    <div id="contenedor-niveles-empaque" class="flex flex-column gap-2">

                    </div>

                    <!-- Botón agregar nivel -->
                    <div class="flex items-center gap-2 flex-wrap">
                        <button type="button" class="btn btn-secondary fw-600 flex" id="btn-agregar-nivel-empaque">
                            <i class="ph ph-plus mr-1"></i><span>Agregar nivel de empaque</span>
                        </button>
                        <span class="fs-2 text-gray-500 fw-500" id="empaque-ayuda-limite">Hasta 3 niveles (por ejemplo: tarima, caja y paquete).</span>
                    </div>

                    <!-- Errores de validación (los llena el JS) -->
                    <ul class="rounded-8 bg-brand-soft p-3 pl-5 text-danger fw-600 fs-2" id="empaque-pendientes" style="display: none;" role="alert"></ul>

                    <!-- Resumen visual de equivalencias -->
                    <div class="bg-brand-soft rounded-8 p-3 text-brand-dark fs-2 flex flex-wrap items-center gap-3" id="resumen-equivalencia-empaque" aria-live="polite">
                    </div>

                    <!-- Plantilla de nivel (el JS reemplaza __N__ por el número de nivel y __I__ por el índice) -->
                    <template id="plantilla-nivel-empaque">
                        <div class="w-p-100 flex flex-wrap items-center p-3 rounded-8 col-gap-2 bg-gray-100 row-gap-2 nivel-empaque-row js-nivel-empaque" data-nivel="__N__">
                            <div class="flex justify-center items-center h-25 w-25 bg-primary rounded-3xl fw-600 shrink-0 js-nivel-badge"><span>__N__</span></div>
                            <div class="w-150">
                                <input type="text" name="empaque[niveles][__I__][nombre]" class="w-p-100 h-40 ml-input-name input-letras input-mayus input-50 js-emp-nombre" value="" placeholder="Ej. Tarima" aria-label="Nombre del nivel de empaque __N__">
                            </div>
                            <div class="flex items-center fw-500 fs-3 text-gray-500"><span>contiene</span></div>
                            <div class="w-100">
                                <input type="text" name="empaque[niveles][__I__][cantidad]" class="w-p-100 h-40 fw-600 input-decimal js-emp-qty" value="" aria-label="Cantidad contenida en el nivel __N__">
                            </div>
                            <div class="flex items-center fw-700 fs-3 text-gray-800 js-emp-unidad-siguiente"><span></span></div>
                            <div class="bg-success-soft text-success-dark fw-700 px-3 py-2 fs-2 rounded-8 js-emp-total-base" style="margin-left: auto;"></div>
                            <input type="hidden" name="empaque[niveles][__I__][piezas_total]" value="" class="js-emp-piezas-total">
                            <button type="button" class="btn w-30 h-30 btn-secondary rounded-md flex-center cursor-pointer shrink-0 js-eliminar-nivel" title="Quitar nivel" aria-label="Quitar nivel de empaque __N__">
                                <i class="fs-4 ph ph-x"></i>
                            </button>
                        </div>
                    </template>
                </div>

                <?php wizard_navegacion(3, 5, 'empaque-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 5: Datos para factura (va antes de los costos: el perfil de impuesto define el desglose) -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-fiscal" data-step-id="fiscal">
            <?php wizard_cabecera('Paso 5', 'Datos para factura', 'Configura clave SAT, perfil de impuesto y unidades fiscales considerando tus formas de empaque.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-3 card-body js-panel-toggle d-none">
                <div class="my-2 flex flex-column gap-4">
                    <!-- Clave de producto o servicio SAT -->
                    <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                        <label for="input-clave-sat" class="block mb-1 fs-3 fw-600 pl-2">Clave de producto o servicio (SAT)</label>
                        <div class="flex items-center gap-2">
                            <input type="text" name="clave_sat" id="input-clave-sat" class="input-mayus" placeholder="Ej. 52151504" autocomplete="off">
                        </div>
                        <div class="mt-2 flex flex-wrap items-center gap-2 bg-gray-100 px-3 py-2 rounded-8">
                            <span class="fw-600 fs-2 text-gray-600">Son 8 dígitos. Búscala por nombre en el catálogo del SAT. Si no encuentras una específica, usa la genérica:</span>
                            <button type="button" class="btn btn-secondary fw-700 fs-2 px-3 py-1 rounded-8" id="btn-sat-generica" data-sat-clave="01010101">01010101</button>
                        </div>
                        <span class="error-produ-msg fs-2 text-danger mt-1 pl-2 fw-600" style="display: none;"></span>
                    </div>

                    <!-- Apartado de detalle del perfil de impuesto -->
                    <div class="rounded-8 bg-gray-100 border-1 border-default p-3 flex flex-column gap-2" id="detalle-perfil-impuesto" aria-live="polite">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="fs-2 fw-700 text-gray-800" id="detalle-perfil-titulo">Detalle del perfil de impuesto</span>
                            <span class="fs-1 fw-600 px-2 py-1 rounded-8 bg-white text-gray-600 border-1 border-default" id="detalle-perfil-estado">Sin perfil seleccionado</span>
                        </div>
                        <p class="m-0 fs-2 text-gray-600 fw-500" id="detalle-perfil-descripcion">
                            Selecciona un perfil de impuesto para ver las tasas o impuestos aplicables (por ejemplo, IVA 16%, tasa 0%, exento o retenciones).
                        </p>
                        <div class="flex flex-wrap gap-2 mt-1" id="detalle-perfil-impuestos-lista"></div>
                    </div>

                    <!-- Perfil de impuesto y objeto de impuesto -->
                    <div class="flex flex-column md:flex-row gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="select-perfil-impuesto" class="block mb-1 fs-3 fw-600 pl-2">Perfil de impuesto</label>
                            <div class="flex items-center gap-2 h-40" id="contenedor-perfil-impuesto">
                            </div>
                            <span class="error-produ-msg fs-2 text-danger mt-1 pl-2 fw-600" style="display: none;"></span>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="select-objeto-impuesto" class="block mb-1 fs-3 fw-600 pl-2">Clave de objeto de impuesto</label>
                            <div class="flex items-center gap-2 h-40" id="contenedor-objeto-impuesto">
                            </div>
                        </div>
                    </div>

                    <!-- Unidad de medida SAT por forma de venta -->
                    <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                        <span class="block mb-1 fs-3 fw-600 pl-2">Unidad de medida por forma de venta</span>
                        <div class="flex flex-column gap-2" id="contenedor-unidades-sat">
                        </div>
                        <span class="fs-1 text-gray-500 fw-500 pl-2 mt-1">Se sugiere según el nombre (pieza = H87, caja = XBX, paquete = XPK). Verifica la clave en el catálogo de unidades del SAT.</span>
                    </div>
                </div>

                <?php wizard_navegacion(4, 6, 'fiscal-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 6: Cuánto te cuesta -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-costos" data-step-id="costos">
            <?php wizard_cabecera('Paso 6', 'Cuánto te cuesta', 'Escribe lo que pagaste por una presentación. Calculamos el costo de todas las demás.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle d-none">
                <div class="my-3 flex flex-column gap-4">
                    <div class="w-p-100 flex flex-column md:flex-row gap-4">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="select-presentacion-compra" class="block mb-1 fs-3 fw-600 pl-2">Compré por</label>
                            <div class="flex flex-column flex-1 min-w-0 h-40" id="contenedor-presentacion-compra">
                            </div>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="input-costo-compra" class="block mb-1 fs-3 fw-600 pl-2">Me cuesta</label>
                            <div class="flex items-center gap-2">
                                <span class="w-40 h-40 rounded-8 bg-gray-100 border-1 border-default flex-center fw-700 text-gray-700 shrink-0" aria-hidden="true">$</span>
                                <div class="flex flex-column flex-1 min-w-0">
                                    <input type="text" name="costo_compra" class="w-p-100 h-40 rounded-8 px-3 bg-white input-decimal border-1 border-default fw-700" id="input-costo-compra" placeholder="0.00" autocomplete="off">
                                    <span class="error-produ-msg fs-2 text-danger mt-1 pl-2 fw-600" style="display: none;"></span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Impuestos incluidos / antes de impuestos -->
                    <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-8 bg-gray-100">
                        <div class="flex flex-column pl-1">
                            <span class="fs-3 fw-600 text-gray-900">El monto que escribiste</span>
                            <span class="fs-1 text-gray-500 fw-500">Define si debemos desglosar o sumar los impuestos del perfil fiscal.</span>
                        </div>
                        <div class="flex items-center gap-2 flex-wrap" role="radiogroup" aria-label="Tratamiento de impuestos en el costo">
                            <label for="producto-monto-incluye-impuestos" class="btn btn-secondary fw-600 flex items-center gap-2 pointer m-0 px-3 py-2 rounded-8">
                                <input type="radio" id="producto-monto-incluye-impuestos" name="tipo_monto_impuestos" value="incluye" class="checkbox-round js-tipo-monto-impuesto" checked>
                                <span class="fs-2">Ya incluye impuestos</span>
                            </label>
                            <label for="producto-monto-antes-impuestos" class="btn btn-secondary fw-600 flex items-center gap-2 pointer m-0 px-3 py-2 rounded-8">
                                <input type="radio" id="producto-monto-antes-impuestos" name="tipo_monto_impuestos" value="antes" class="checkbox-round js-tipo-monto-impuesto">
                                <span class="fs-2">Es antes de impuestos</span>
                            </label>
                        </div>
                    </div>

                    <!-- Desglose fiscal de la presentación seleccionada -->
                    <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                        <div class="flex items-center justify-between mb-2 px-2">
                            <span class="fs-3 fw-600 text-gray-900" id="titulo-desglose-compra">Desglose por 1 CAJA</span>
                            <span class="fs-2 fw-600 text-brand bg-brand-soft px-2 py-1 rounded-8" id="badge-tasa-impuesto-costo">IVA 16%</span>
                        </div>
                        <div id="resumen-desglose-compra" class="grid-auto grid-min-150" aria-live="polite">
                            <div class="p-4 rounded-8 flex flex-column gap-1 min-w-0 bg-brand-soft">
                                <span class="fs-2 fw-600 text-brand">Costo sin impuestos</span>
                                <span class="fs-6 fw-700 text-brand-dark" id="costo-compra-subtotal">--</span>
                            </div>
                            <div class="p-4 rounded-8 flex flex-column gap-1 min-w-0 bg-brand-soft">
                                <span class="fs-2 fw-600 text-brand">Impuestos desglosados</span>
                                <span class="fs-6 fw-700 text-brand-dark" id="costo-compra-impuesto">--</span>
                            </div>
                            <div class="p-4 rounded-8 flex flex-column gap-1 min-w-0 bg-brand-soft">
                                <span class="fs-2 fw-600 text-brand">Total con impuestos</span>
                                <span class="fs-6 fw-700 text-brand-dark" id="costo-compra-total">--</span>
                            </div>
                        </div>
                    </div>

                    <!-- Prorrateo automático por forma de empaque -->
                    <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                        <div class="flex items-center justify-between mb-2 px-2">
                            <span class="fs-3 fw-600 text-gray-900">Detalle de costo por presentación</span>
                            <span class="fs-2 text-gray-500 fw-500">Calculado automáticamente según equivalencias</span>
                        </div>
                        <div id="detalle-costo-presentaciones"></div>
                    </div>
                </div>

                <?php wizard_navegacion(5, 7, 'costos-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 7: Formas de venta y precios -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-precios" data-step-id="precios">
            <?php wizard_cabecera('Paso 7', 'Formas de venta y precios', 'Elige tu porcentaje de ganancia general o ajústalo por presentación.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle d-none">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="fs-3 fw-600" id="label-margen-general">Margen general:</span>
                        <div class="flex flex-wrap gap-1" role="group" aria-labelledby="label-margen-general" id="botones-margen-general">
                            <?php foreach ([15, 20, 25, 30, 40, 50] as $m): ?>
                                <button type="button" class="btn btn-secondary" data-m="<?= $m ?>"><?= $m ?>%</button>
                            <?php endforeach; ?>
                        </div>
                        <div class="w-150">
                            <input type="number" min="0" step="0.01" inputmode="decimal" id="venta-margen-custom" placeholder="Otro %" aria-label="Otro porcentaje de margen general">
                        </div>

                        <div class="w-p-100 my-3 flex bg-gray-100 rounded-16 p-2">
                            <div class="flex justify-start items-center flex-1 fw-600 fs-4 text-brand">
                                <label class="pointer w-p-100" for="venta-solo-enteros">Solo enteros</label>
                            </div>
                            <div class="flex justify-center items-center">
                                <label class="toggle-switch pointer" for="venta-solo-enteros">
                                    <input type="checkbox" id="venta-solo-enteros" name="precios[solo_enteros]" value="1">
                                    <div class="toggle-switch-background">
                                        <div class="toggle-switch-handle"></div>
                                    </div>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="grid-auto grid-min-255" id="contenedor-precios-presentaciones">
                    </div>
                </div>

                <?php wizard_navegacion(6, 8, 'precios-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 8: Atributos -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-atributos" data-step-id="atributos">
            <?php wizard_cabecera('Paso 8', 'Atributos del producto', 'Define características como capacidad, medida o presentación (ej. onzas, gramos, calibre, sabor o color).'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-3 card-body js-panel-toggle d-none">
                <div class="my-2 flex flex-wrap gap-4" id="contenedor-atributos">

                </div>

                <?php wizard_navegacion(7, 9, 'atributos-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 9: Productos relacionados -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-productos-relacionados" data-step-id="productos-relacionados">
            <?php wizard_cabecera('Paso 9', 'Productos relacionados', 'Vincula productos complementarios, accesorios o reemplazos para sugerirlos en venta.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-3 card-body js-panel-toggle d-none">

                <!-- Caja de búsqueda con estilo de panel sutil -->
                <div class="p-3 rounded-8 bg-gray-100 border border-default flex flex-column gap-2">
                    <label for="input-buscar-producto-relacionado" class="fs-3 fw-700 text-gray-800 m-0 flex items-center gap-2">
                        <i class="ph ph-magnifying-glass text-brand fs-4"></i>
                        Buscar producto para vincular
                    </label>
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="flex-1" style="min-width: 220px;">
                            <input type="text" id="input-buscar-producto-relacionado" class="form-control bg-white w-p-100 rounded-8" placeholder="Escribe código de barras, SKU o nombre..." autocomplete="off">
                        </div>
                    </div>
                </div>

                <!-- Contenedor tipo lista vertical en lugar de grid -->
                <div class="flex flex-column gap-2 my-1" id="contenedor-productos-relacionados">
                    <!-- Estado vacío por defecto (se oculta o reemplaza desde JS al agregar items) -->
                    <div class="p-4 rounded-8 border-2 border-dashed border-default bg-white flex flex-column flex-center text-center gap-1 js-empty-relacionados">
                        <span class="rounded-full bg-gray-100 text-gray-500 flex-center mb-1" style="width: 40px; height: 40px;">
                            <i class="ph ph-link-break fs-5"></i>
                        </span>
                        <span class="fs-3 fw-600 text-gray-700">Sin productos vinculados</span>
                        <span class="fs-2 text-gray-500">Busca un artículo arriba para sugerirlo como complemento o sustituto.</span>
                    </div>
                </div>

                <span class="error-produ-msg fs-2 text-danger fw-600" style="display: none;"></span>

                <?php wizard_navegacion(9, 11, 'relacionados-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 10: Ubicación en sucursales -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-ubicacion-sucursales" data-step-id="ubicacion-sucursales">
            <?php wizard_cabecera('Paso 10', '¿Dónde se maneja?', 'Activa las sucursales donde estará el producto y anota dónde se guarda (pasillo, estante, bodega…).'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-3 card-body js-panel-toggle d-none">
                <!-- Ejemplos: el JS los clona desde el catálogo de sucursales -->
                <div class="my-2 grid-auto" id="contenedor-ubicacion-sucursales">
                </div>

                <?php wizard_navegacion(10, 11, 'ubicacion-boton-siguiente'); ?>
            </div>
        </div>

        <!-- Paso 11: Existencias iniciales -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card wizard-card js-acordeon-container" id="form-producto-existencias" data-step-id="existencias">
            <?php wizard_cabecera('Paso 11', 'Existencias iniciales', 'Cuánto hay hoy en cada sucursal. Escríbelo en la presentación que te resulte más fácil; el sistema lo convierte a piezas.'); ?>

            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-3 card-body js-panel-toggle d-none" style="min-width: 0; max-width: 100%; box-sizing: border-box;">
                <div class="my-2 w-p-100" id="contenedor-existencias-sucursales" style="min-width: 0; max-width: 100%; box-sizing: border-box;">
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="10">Anterior</button>
                    <button type="button" class="btn btn-primary fw-600 js-wizard-next" id="existencias-boton-siguiente" data-paso-siguiente="12">Guardar y continuar</button>
                </div>
            </div>
        </div>
    </div>
</form>

<?php
$contenido_componente = ob_get_clean();
$textoBotonAtras = 'Productos';
include_once __DIR__ . '/../layouts/protegido.boton.guardar.php';
?>

<script src="../../../public/js/ajax/pages/nuevo.producto.js"></script>
<script src="../../../public/js/variables/nuevo.producto.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/helpers.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/main.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/controlador.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/guardado/guardado.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/main.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/ir.js" defer></script>

<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/identificacion.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/identificacion.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/identificacion.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/nombre.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/nombre.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/nombre.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/imagenes.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/imagenes.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/imagenes.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/empaque.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/empaque.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/empaque.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/fiscal.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/fiscal.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/fiscal.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/costos.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/costos.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/costos.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/calculo.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/cascada.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/configuracion.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/estado.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/eventos.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/render.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/formas.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/formas.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/formas/utilidades.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/formas.js" defer></script>

<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/atributos.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/atributos.js" defer></script>

<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/relacionados.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/relacionados.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/relacionados.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/ubicaciones.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/ubicaciones.js" defer></script>

<script src="../../../public/js/components/pages/views/nuevo.producto/paginas/existencias.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones/existencias.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/llenado/existencias.js" defer></script>

<script src="../../../public/js/components/pages/views/nuevo.producto/guardado/final.js" defer></script>
