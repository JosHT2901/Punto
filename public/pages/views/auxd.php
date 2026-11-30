<?php
// 1. Definimos el título de la pestaña
$tituloPage = "Gestión de productos, costos y precios";
$mostrarBotonGuardar = false;
// 2. Activamos el búfer para capturar todo el HTML que escribamos abajo
ob_start();
?>

<style>
    .ml-wizard {
        --ml-yellow: #ffe600;
        --ml-blue: #3483fa;
        --ml-blue-dark: #2968c8;
        --ml-blue-soft: #e8f1fe;
        --ml-green: #00a650;
        --ml-green-soft: #e6f7ee;
        --ml-border: #e5e5e5;
        --ml-soft: #f7f7f7;
        --ml-ink: #333333;
        --ml-muted: #666666;
        font-family: "Proxima Nova", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: var(--ml-ink);
    }

    .ml-wizard .ml-step-card {
        background: #ffffff;
        border: 1px solid var(--ml-border);
        border-radius: 8px;
        box-shadow: 0 1px 2px rgba(0, 0, 0, .06);
    }

    .ml-wizard .ml-step-header {
        min-height: 44px;
        height: auto !important;
        background: #fafafa;
        border-left: 4px solid var(--ml-blue);
        border-radius: 6px;
        transition: background .15s ease;
    }

    .ml-wizard .ml-step-header:hover {
        background: #f2f6fe;
    }

    .ml-wizard .ml-step-badge {
        background: var(--ml-blue-soft);
        color: var(--ml-blue);
        font-size: 12px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .ml-wizard .ml-step-title {
        font-size: 15.5px;
        font-weight: 700;
        color: #1f1f1f;
    }

    .ml-wizard .ml-step-status {
        background: var(--ml-green-soft);
        color: var(--ml-green);
        font-size: 11.5px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .ml-wizard input[type="text"],
    .ml-wizard input[type="number"],
    .ml-wizard select.ml-select,
    .ml-wizard textarea.ml-textarea {
        border: 1px solid #cccccc;
        border-radius: 6px;
        padding: 8px 11px;
        background: #ffffff;
        color: var(--ml-ink);
        font-size: 14px;
        transition: border-color .15s, box-shadow .15s;
    }

    .ml-wizard input[type="text"]:focus,
    .ml-wizard input[type="number"]:focus,
    .ml-wizard select.ml-select:focus,
    .ml-wizard textarea.ml-textarea:focus {
        outline: none;
        border-color: var(--ml-blue);
        box-shadow: 0 0 0 3px rgba(52, 131, 250, .18);
    }

    .ml-wizard .ml-info-note {
        background: var(--ml-blue-soft);
        color: #1e3a63;
        border-radius: 6px;
        padding: 7px 10px;
        font-size: 12px;
        font-weight: 600;
    }

    /* Dibujos / ilustraciones de empaques */
    .ml-wizard .ml-pack-row {
        min-height: 62px;
        flex-wrap: wrap;
        row-gap: 8px;
        background: var(--ml-soft);
        border: 1px solid var(--ml-border);
        border-radius: 8px;
    }

    .ml-wizard .ml-pack-art {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        background: #ffffff;
        border: 1px solid #dce5f2;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        color: var(--ml-blue);
    }

    .ml-wizard .ml-pack-index {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: var(--ml-yellow);
        color: #222222;
        font-size: 12px;
        font-weight: 800;
        flex-shrink: 0;
    }

    .ml-wizard .ml-input-name {
        font-weight: 700;
        text-transform: uppercase;
    }

    .ml-wizard .ml-input-qty {
        font-weight: 700;
        text-align: center;
    }

    .ml-wizard .ml-pack-total {
        margin-left: auto;
        background: var(--ml-green-soft);
        color: var(--ml-green);
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 700;
        white-space: nowrap;
    }

    .ml-wizard .ml-btn-add {
        background: var(--ml-blue-soft);
        color: var(--ml-blue);
        border: 1px dashed #9ec2fc;
        border-radius: 6px;
        padding: 7px 12px;
        font-size: 13px;
        cursor: pointer;
    }

    .ml-wizard .ml-btn-add:hover {
        background: #dce9fd;
    }

    .ml-wizard .ml-eq-banner {
        background: var(--ml-blue-soft);
        border-left: 4px solid var(--ml-blue);
        color: #1e3a63;
        padding: 10px 14px;
        border-radius: 6px;
        font-size: 13px;
    }

    /* Costos */
    .ml-wizard .ml-money-prefix {
        font-weight: 700;
        color: var(--ml-muted);
        padding: 0 4px;
        font-size: 15px;
    }

    .ml-wizard .ml-money-input {
        font-weight: 700;
    }

    .ml-wizard .ml-kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 10px;
    }

    .ml-wizard .ml-kpi-box {
        background: #fafafa;
        border: 1px solid var(--ml-border);
        border-radius: 8px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .ml-wizard .ml-kpi-box small {
        color: var(--ml-muted);
        font-size: 12px;
    }

    .ml-wizard .ml-kpi-box strong {
        font-size: 18px;
        color: #222222;
    }

    .ml-wizard .ml-kpi-box.is-highlight {
        background: var(--ml-blue-soft);
        border-color: #9ec2fc;
    }

    .ml-wizard .ml-kpi-box.is-highlight strong,
    .ml-wizard .ml-kpi-box.is-highlight small {
        color: var(--ml-blue);
    }

    .ml-wizard .ml-table-wrap {
        overflow-x: auto;
        border: 1px solid var(--ml-border);
        border-radius: 8px;
    }

    .ml-wizard .ml-cost-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 520px;
        background: #ffffff;
    }

    .ml-wizard .ml-cost-table th {
        background: #fafafa;
        color: var(--ml-muted);
        font-size: 12px;
        font-weight: 600;
        text-align: right;
        padding: 9px 12px;
        border-bottom: 1px solid var(--ml-border);
    }

    .ml-wizard .ml-cost-table td {
        text-align: right;
        padding: 10px 12px;
        font-size: 13px;
        border-bottom: 1px solid #f0f0f0;
        color: var(--ml-ink);
    }

    .ml-wizard .ml-cost-table th:first-child,
    .ml-wizard .ml-cost-table td:first-child,
    .ml-wizard .ml-cost-table th.is-left,
    .ml-wizard .ml-cost-table td.is-left {
        text-align: left;
    }

    .ml-wizard .ml-cost-table tr:last-child td {
        border-bottom: 0;
    }

    .ml-wizard .ml-cost-table tr.is-selected td {
        background: var(--ml-blue-soft);
        color: #173663;
        font-weight: 600;
        border-top: 1px solid #b7d2fc;
        border-bottom: 1px solid #b7d2fc;
    }

    .ml-wizard .ml-cost-table tr.is-selected td:first-child {
        border-left: 4px solid var(--ml-blue);
    }

    .ml-wizard .ml-pill-compra {
        display: inline-block;
        background: var(--ml-blue);
        color: #ffffff;
        font-size: 10.5px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        margin-left: 6px;
        vertical-align: middle;
    }

    /* Fiscal / Factura */
    .ml-wizard .ml-sat-badge {
        background: var(--ml-green-soft);
        color: var(--ml-green);
        font-size: 12px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        white-space: nowrap;
    }

    .ml-wizard .ml-sat-row {
        display: grid;
        grid-template-columns: minmax(140px, 1fr) minmax(130px, .8fr) minmax(160px, 1fr);
        gap: 10px;
        align-items: center;
        padding: 10px 12px;
        background: var(--ml-soft);
        border: 1px solid var(--ml-border);
        border-radius: 8px;
    }

    @media (max-width: 640px) {
        .ml-wizard .ml-sat-row {
            grid-template-columns: 1fr;
        }
    }

    /* Formas de venta y precios estilo Mercado Libre */
    .ml-wizard .ml-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
    }

    .ml-wizard .ml-chip {
        border: 1px solid #cccccc;
        background: #ffffff;
        color: var(--ml-ink);
        border-radius: 999px;
        padding: 5px 12px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
    }

    .ml-wizard .ml-chip:hover {
        border-color: var(--ml-blue);
    }

    .ml-wizard .ml-chip.is-active {
        background: var(--ml-blue-soft);
        border-color: var(--ml-blue);
        color: var(--ml-blue);
    }

    .ml-wizard .ml-sale-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(225px, 1fr));
        gap: 12px;
    }

    .ml-wizard .ml-sale-card {
        border: 1px solid var(--ml-border);
        border-radius: 8px;
        padding: 14px;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .ml-wizard .ml-sale-card.is-disabled {
        opacity: .55;
        background: var(--ml-soft);
    }

    .ml-wizard .ml-sale-price {
        font-size: 24px;
        font-weight: 600;
        color: #222222;
        line-height: 1.1;
    }

    .ml-wizard .ml-sale-gain {
        color: var(--ml-green);
        font-size: 12px;
        font-weight: 700;
    }

    .ml-wizard .ml-wizard-footer {
        border-top: 1px solid #eeeeee;
    }

    .ml-wizard .ml-wizard-footer .btn {
        border-radius: 6px;
        padding: 9px 18px;
        font-size: 14px;
        cursor: pointer;
    }

    .ml-wizard .ml-wizard-footer .btn-primary {
        background: var(--ml-blue);
        border: 1px solid var(--ml-blue);
        color: #ffffff;
    }

    .ml-wizard .ml-wizard-footer .btn-primary:hover {
        background: var(--ml-blue-dark);
    }

    .ml-wizard .ml-wizard-footer .btn-ghost {
        background: transparent;
        border: 1px solid transparent;
        color: var(--ml-blue);
    }

    .ml-wizard .ml-wizard-footer .btn-ghost:hover {
        background: var(--ml-blue-soft);
    }
</style>

<form class="w-p-100 h-p-100 py-2 flex flex-column ml-wizard">
    <div class="w-p-100 mb-3" id="contenedor-timeline">
        <!-- El TimelineUI se renderizará aquí automáticamente -->
    </div>
    <div class="w-p-100 flex flex-column js-wizard-container flex-1 min-w-0 ocultar-scroll" id="form-gestion-producto">

        <!-- Paso 1: Identificación -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-identificacion">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 1</span>
                        <span class="ml-step-title">Identificación</span>
                    </div>
                    <span class="ml-step-status">Obligatorio</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Define el código de barras principal y el SKU interno del producto.</span>
            </div>
            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="input-codigo" class="block mb-1 fs-3 fw-600 pl-2">Código</label>
                            <div class="flex items-center gap-2">
                                <div class="flex flex-column flex-1 min-w-0">
                                    <input type="text" name="codigo" class="w-p-100 h-40 input-mayus" id="input-codigo" placeholder="Ingresa el código" autocomplete="off">
                                    <span class="error-produ-msg fs-2 text-danger mt-1 pl-2 fw-600" style="display: none;"></span>
                                </div>
                                <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="boton-scan-codigo" title="Escanear código">
                                    <i class="ph vf-ic_fluent_barcode_scanner_24_filled fs-6"></i>
                                </a>
                                <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="boton-generar-codigo" title="Generar código">
                                    <i class="ph ph-magic-wand fs-6"></i>
                                </a>
                            </div>
                        </div>
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="input-sku" class="block mb-1 fs-3 fw-600 pl-2">SKU</label>
                            <div class="flex items-center gap-2">
                                <input type="text" name="sku" class="w-p-100 h-40 input-mayus input-50" id="input-sku" placeholder="Ingresa el SKU (opcional)" autocomplete="off">
                                <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40 btn-active" id="boton-block-sku" title="Bloquear sku">
                                    <i class="vf-ic_fluent_lock_open_24_filled fs-6"></i>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="flex justify-end pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" data-target-step="2" id="identificacion-boton-siguiente">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 2: Información básica -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-basico" data-step-id="basico">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 2</span>
                        <span class="ml-step-title">Información básica</span>
                    </div>
                    <span class="ml-step-status">Catálogo</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Escribe un nombre claro y asigna categoría y marca para facilitar la búsqueda.</span>
            </div>
            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="row-gap-0 flex flex-column">
                        <label for="producto-input-descripcion" class="block mb-1 fs-3 fw-600 pl-2">Nombre del producto</label>
                        <div class="flex items-center gap-2">
                            <input type="text" name="descripcion" class="w-p-100 h-40 input-mayus input-100" id="producto-input-descripcion" value="VASOS DESECHABLES 10 OZ" placeholder="Ingresa la descripción del producto" autocomplete="off">
                        </div>
                    </div>
                    <div class="row-gap-0 flex flex-column">
                        <label for="producto-textarea-descripcion" class="block mb-1 fs-3 fw-600 pl-2">Descripción detallada (opcional)</label>
                        <div class="flex items-center gap-2">
                            <textarea id="producto-textarea-descripcion"
                                name="descripcion_detallada"
                                class="form-control w-full ml-textarea"
                                rows="3"
                                placeholder="Escribe una descripción detallada del producto..."></textarea>
                        </div>
                    </div>
                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label class="block mb-1 fs-3 fw-600 pl-2">Categoría</label>
                            <div class="flex items-center gap-2 flex-column row-gap-1">
                                <div class="w-p-100 h-40" id="contenedor-categoria"></div>
                                <span class="ml-info-note w-p-100">Para administrar las categorías ve al módulo Categorías</span>
                            </div>
                        </div>
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label class="block mb-1 fs-3 fw-600 pl-2">Marca</label>
                            <div class="flex items-center gap-2">
                                <div class="h-40 flex-1" id="contenedor-marcas"></div>
                                <a class="btn btn-secondary rounded-md flex-center shrink-0 w-40 h-40" id="nuevo-producto-boton-marca" title="Nueva marca">
                                    <i class="vf-ic_fluent_add_24_filled fs-6"></i>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="flex justify-between pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="1">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="descripcion-boton-siguiente" data-target-step="3">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 3: Imágenes -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-imagenes" data-step-id="imagenes">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 3</span>
                        <span class="ml-step-title">Imágenes</span>
                    </div>
                    <span class="ml-step-status">Galería</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Agrega fotografías nítidas del producto y sus presentaciones.</span>
            </div>
            <div class="flex-1 min-h-0 my-3 flex flex-column row-gap-1 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4" id="contenedor-galeria-productos"></div>
                <div class="flex justify-between pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="2">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="imagenes-boton-siguiente" data-target-step="4">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 4: Cómo viene empacado (con dibujos SVG) -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-empaque" data-step-id="empaque">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 4</span>
                        <span class="ml-step-title">Cómo viene empacado</span>
                    </div>
                    <span class="ml-step-status">Empaques</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Dilo como lo dirías en voz alta: de lo más grande a lo más pequeño. El total de piezas se calcula solo.</span>
            </div>

            <div class="flex-1 min-h-0 my-3 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-3">
                    <div class="flex flex-wrap items-center gap-3">
                        <label class="flex items-center gap-2 fs-3 fw-600">
                            <span>Unidad base:</span>
                            <input type="text" id="empaque-unidad-base" class="ml-input-name" style="width:130px" value="pieza">
                        </label>
                        <span class="fs-2 text-gray-500">El dibujo se adapta al tipo de empaque (caja, paquete, bolsa, tarima o pieza).</span>
                    </div>

                    <div id="contenedor-niveles-empaque" class="flex flex-column gap-2"></div>

                    <div class="flex items-center gap-2 flex-wrap">
                        <button type="button" class="btn ml-btn-add fw-600" id="btn-agregar-empaque">+ Agregar nivel de empaque</button>
                        <span class="fs-2 text-gray-500">Máximo 3 niveles (ej. Tarima → Caja → Paquete)</span>
                    </div>

                    <div class="ml-eq-banner" id="resumen-equivalencia-empaque"></div>
                </div>

                <div class="flex justify-between items-center pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="3">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="empaque-boton-siguiente" data-target-step="5">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 5: Costo (sin impuestos aquí, remarcando presentación pagada) -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-costo" data-step-id="costo">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 5</span>
                        <span class="ml-step-title">¿Cuánto te cuesta?</span>
                    </div>
                    <span class="ml-step-status">Costos</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Escribe lo que pagaste por una presentación. Calculamos el costo de todas las demás.</span>
            </div>

            <div class="flex-1 min-h-0 my-3 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="costo-select-presentacion" class="block mb-1 fs-3 fw-600 pl-2">Compré por</label>
                            <select name="costo_presentacion" class="w-p-100 h-40 ml-select" id="costo-select-presentacion"></select>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="costo-input-monto" class="block mb-1 fs-3 fw-600 pl-2">Me cuesta</label>
                            <div class="flex items-center gap-2">
                                <span class="ml-money-prefix">$</span>
                                <input type="number" name="costo_monto" min="0" step="0.01" class="w-p-100 h-40 ml-money-input" id="costo-input-monto" value="295.00" placeholder="0.00" autocomplete="off">
                            </div>
                        </div>
                    </div>

                    <div class="ml-kpi-grid" id="costo-kpis-resumen"></div>

                    <div class="flex flex-column gap-2">
                        <div class="flex justify-between items-center flex-wrap gap-2 pl-1">
                            <span class="fs-3 fw-600">Detalle de costo por presentación</span>
                            <span class="fs-2 text-gray-500" id="costo-nota-seleccion"></span>
                        </div>
                        <div class="ml-table-wrap">
                            <table class="ml-cost-table">
                                <thead>
                                    <tr>
                                        <th class="is-left">Presentación</th>
                                        <th>Equivale a</th>
                                        <th>Costo por unidad base</th>
                                        <th>Costo presentación</th>
                                    </tr>
                                </thead>
                                <tbody id="costo-detalle-tbody"></tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div class="flex justify-between items-center pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="4">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="costo-boton-siguiente" data-target-step="6">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 6: Datos para factura (movido debajo de costos) -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-fiscal" data-step-id="fiscal">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 6</span>
                        <span class="ml-step-title">Datos para factura</span>
                    </div>
                    <span class="ml-step-status">CFDI 4.0</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Configura clave SAT, perfil de impuesto y unidades fiscales considerando tus formas de empaque.</span>
            </div>

            <div class="flex-1 min-h-0 my-3 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-column md:flex-row justify-between gap-3">
                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="producto-input-sat" class="block mb-1 fs-3 fw-600 pl-2">Clave S.A.T. (8 dígitos)</label>
                            <div class="flex items-center gap-2">
                                <input type="text" name="clave_sat" maxlength="8" inputmode="numeric" class="w-p-100 h-40 input-mayus" id="producto-input-sat" value="52151504" placeholder="Ej. 52151504" autocomplete="off">
                                <span class="ml-sat-badge" id="sat-estado-digitos">8 dígitos</span>
                            </div>
                            <span class="fs-2 text-gray-500 mt-1 pl-2">
                                ¿Sin clave específica? Usa la genérica:
                                <button type="button" class="btn-link" id="btn-sat-generica" style="background:none;border:0;color:#3483fa;font-weight:700;cursor:pointer;padding:0;text-decoration:underline;">01010101</button>
                            </span>
                        </div>

                        <div class="row-gap-0 flex flex-column flex-1 min-w-0">
                            <label for="producto-select-impuesto" class="block mb-1 fs-3 fw-600 pl-2">Perfil de impuesto</label>
                            <select name="perfil_impuesto" class="w-p-100 h-40 ml-select" id="producto-select-impuesto">
                                <option value="16" data-obj="02" data-label="IVA 16%" selected>IVA 16% (Tasa general)</option>
                                <option value="8" data-obj="02" data-label="IVA 8%">IVA 8% (Franja fronteriza)</option>
                                <option value="0" data-obj="02" data-label="IVA 0%">Tasa 0% (Gravado a 0%)</option>
                                <option value="exento" data-obj="03" data-label="Exento">Exento de IVA (ObjetoImp 03)</option>
                                <option value="noobj" data-obj="01" data-label="No objeto">No objeto de impuesto (ObjetoImp 01)</option>
                            </select>
                            <span class="ml-info-note w-p-100 mt-1">Para administrar perfiles ve a Ajustes · ObjetoImp: <strong id="fiscal-objeto-imp">02 · Sí objeto de impuesto</strong></span>
                        </div>
                    </div>

                    <div class="flex flex-column gap-2">
                        <span class="fs-3 fw-600 pl-1">Clave de unidad SAT por forma de empaque</span>
                        <div id="fiscal-unidades-empaque" class="flex flex-column gap-2"></div>
                    </div>

                    <div class="flex flex-column gap-2">
                        <span class="fs-3 fw-600 pl-1">Vista previa de conceptos para factura</span>
                        <div class="ml-table-wrap">
                            <table class="ml-cost-table">
                                <thead>
                                    <tr>
                                        <th class="is-left">Concepto / Presentación</th>
                                        <th>Unidad SAT</th>
                                        <th>Base</th>
                                        <th>Impuesto</th>
                                        <th>Importe total</th>
                                    </tr>
                                </thead>
                                <tbody id="fiscal-preview-tbody"></tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div class="flex justify-between items-center pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="5">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="fiscal-boton-siguiente" data-target-step="7">Siguiente</button>
                </div>
            </div>
        </div>

        <!-- Paso 7: Formas de venta y precios -->
        <div class="w-p-100 my-2 bg-white rounded-8 box-sizing row-gap-1 p-3 card js-acordeon-container ml-step-card" id="form-producto-venta" data-step-id="venta">
            <div class="w-p-100 flex flex-column fw-600 p-2 box-sizing card-header js-header-toggle cursor-pointer row-gap-1 ml-step-header">
                <div class="flex justify-between items-center w-p-100">
                    <div class="flex items-center col-gap-2">
                        <span class="ml-step-badge">Paso 7</span>
                        <span class="ml-step-title">Formas de venta y precios</span>
                    </div>
                    <span class="ml-step-status">Precios</span>
                </div>
                <span class="fs-2 fw-400 text-gray-500">Elige tu porcentaje de ganancia general o ajústalo por presentación.</span>
            </div>

            <div class="flex-1 min-h-0 my-3 card-body js-panel-toggle">
                <div class="my-3 flex flex-column gap-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="fs-3 fw-600">Margen general:</span>
                        <div class="ml-chips" id="venta-chips-margen"></div>
                        <input type="number" id="venta-margen-custom" min="0" max="500" step="1" placeholder="Otro %" style="width:86px;text-align:center;" aria-label="Margen personalizado">
                    </div>

                    <div class="ml-sale-grid" id="venta-tarjetas-presentacion"></div>
                </div>

                <div class="flex justify-between items-center pt-3 ml-wizard-footer">
                    <button type="button" class="btn btn-ghost js-wizard-prev fw-600" data-target-step="6">Anterior</button>
                    <button type="button" class="btn btn-primary js-wizard-next fw-600" id="venta-boton-siguiente" data-target-step="8">Finalizar</button>
                </div>
            </div>
        </div>

    </div>
</form>

<script>
(function () {
    const state = {
        unidadBase: 'pieza',
        niveles: [
            { nombre: 'Caja', qty: 20 },
            { nombre: 'Paquete', qty: 50 }
        ],
        costoPresIdx: 0, // 0 = nivel más grande (Caja), 1 = Paquete, -1 = Unidad base
        costoMonto: 295,
        margenGeneral: 30,
        margenesPropios: {},
        activasVenta: {},
        unidadesSatManual: {}
    };

    const MARGENES_SUGERIDOS = [15, 20, 25, 30, 40, 50];

    function fmt(val) {
        const n = Number(val) || 0;
        const abs = Math.abs(n);
        const dec = abs > 0 && abs < 1 ? 4 : 2;
        return n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: dec, maximumFractionDigits: dec });
    }

    function plural(word, count) {
        const w = String(word || '').trim();
        if (!w || count === 1) return w;
        return w + (/[aeiouáéíóú]$/i.test(w) ? 's' : 'es');
    }

    function svgDibujoEmpaque(nombre) {
        const n = String(nombre || '').toLowerCase();
        if (/caja|box/.test(n)) {
            return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/><path d="M7.5 5.5l9 5"/>
            </svg>`;
        }
        if (/paquete|pack|paq/.test(n)) {
            return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="14" height="14" rx="2"/><path d="M7 3h14v14"/><path d="M8 10h4"/>
            </svg>`;
        }
        if (/bolsa|bag/.test(n)) {
            return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>
            </svg>`;
        }
        if (/tarima|pallet/.test(n)) {
            return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="16" height="10" rx="1"/><path d="M2 17h20"/><path d="M5 17v3"/><path d="M12 17v3"/><path d="M19 17v3"/>
            </svg>`;
        }
        return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="7"/><path d="M9.5 9.5l5 5"/>
        </svg>`;
    }

    function sugerirUnidadSat(nombre) {
        const n = String(nombre || '').toLowerCase();
        if (/caja|box/.test(n)) return 'XBX';
        if (/paquete|pack|paq/.test(n)) return 'XPK';
        if (/bolsa|bag/.test(n)) return 'XBG';
        if (/tarima|pallet/.test(n)) return 'XPF';
        if (/litro|lt/.test(n)) return 'LTR';
        if (/kilo|kg/.test(n)) return 'KGM';
        return 'H87';
    }

    function totalPiezasNivel(idx) {
        let total = 1;
        for (let k = idx; k < state.niveles.length; k++) {
            total *= Math.max(1, parseInt(state.niveles[k].qty, 10) || 1);
        }
        return total;
    }

    function obtenerPresentaciones() {
        const list = [];
        state.niveles.forEach((nv, idx) => {
            const nombre = (nv.nombre || '').trim() || ('Nivel ' + (idx + 1));
            const pz = totalPiezasNivel(idx);
            list.push({ idx, nombre, pz });
        });
        list.push({ idx: -1, nombre: state.unidadBase || 'pieza', pz: 1 });
        return list;
    }

    function renderEmpaque() {
        const cont = document.getElementById('contenedor-niveles-empaque');
        const banner = document.getElementById('resumen-equivalencia-empaque');
        if (!cont || !banner) return;

        cont.innerHTML = state.niveles.map((nv, idx) => {
            const qty = Math.max(1, parseInt(nv.qty, 10) || 1);
            const siguienteNombre = (idx + 1 < state.niveles.length)
                ? ((state.niveles[idx + 1].nombre || '').trim() || 'siguiente')
                : state.unidadBase;
            const totalBase = totalPiezasNivel(idx);

            return `<div class="w-p-100 flex items-center p-3 rounded-8 col-gap-2 ml-pack-row" data-nidx="${idx}">
                <div class="flex justify-center items-center ml-pack-index"><span>${idx + 1}</span></div>
                <div class="ml-pack-art">${svgDibujoEmpaque(nv.nombre)}</div>
                <div class="w-150">
                    <input type="text" class="w-p-100 h-40 ml-input-name js-emp-nombre" value="${nv.nombre}" placeholder="Ej. Caja">
                </div>
                <div class="flex items-center fw-500 fs-3 text-gray-500"><span>contiene</span></div>
                <div class="w-100">
                    <input type="number" min="1" class="w-p-100 h-40 ml-input-qty js-emp-qty" value="${qty}">
                </div>
                <div class="flex items-center fw-700 fs-3"><span>${plural(siguienteNombre, qty).toUpperCase()}</span></div>
                <div class="ml-pack-total">= ${totalBase.toLocaleString('es-MX')} ${plural(state.unidadBase, totalBase)}</div>
                ${state.niveles.length > 1 ? `<button type="button" class="btn btn-ghost js-emp-del" data-del="${idx}" title="Quitar">×</button>` : ''}
            </div>`;
        }).join('');

        const parts = obtenerPresentaciones().map(p => `<strong>1 ${p.nombre.toUpperCase()}</strong> = ${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)}`);
        banner.innerHTML = `<strong>Equivalencias:</strong> ` + parts.join(' · ');

        document.getElementById('btn-agregar-empaque').disabled = state.niveles.length >= 3;
    }

    function renderCosto() {
        const sel = document.getElementById('costo-select-presentacion');
        const kpis = document.getElementById('costo-kpis-resumen');
        const tbody = document.getElementById('costo-detalle-tbody');
        const nota = document.getElementById('costo-nota-seleccion');
        if (!sel || !kpis || !tbody) return;

        const presList = obtenerPresentaciones();
        if (!presList.some(p => p.idx === state.costoPresIdx)) {
            state.costoPresIdx = presList[0].idx;
        }

        sel.innerHTML = presList.map(p =>
            `<option value="${p.idx}" ${p.idx === state.costoPresIdx ? 'selected' : ''}>${p.nombre.toUpperCase()} (${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)})</option>`
        ).join('');

        const actual = presList.find(p => p.idx === state.costoPresIdx) || presList[0];
        const monto = Math.max(0, parseFloat(document.getElementById('costo-input-monto').value) || 0);
        const costoBaseUnit = monto / Math.max(1, actual.pz);

        kpis.innerHTML = `
            <div class="ml-kpi-box is-highlight">
                <small>Pagado por ${actual.nombre.toUpperCase()}</small>
                <strong>${fmt(monto)}</strong>
            </div>
            <div class="ml-kpi-box">
                <small>Costo por ${state.unidadBase}</small>
                <strong>${fmt(costoBaseUnit)}</strong>
            </div>
            <div class="ml-kpi-box">
                <small>Presentaciones activas</small>
                <strong>${presList.length}</strong>
            </div>
        `;

        nota.innerHTML = `Opción pagada: <strong style="color:#3483fa">${actual.nombre.toUpperCase()}</strong>`;

        tbody.innerHTML = presList.map(p => {
            const esPagado = p.idx === actual.idx;
            const costoPres = costoBaseUnit * p.pz;
            return `<tr class="${esPagado ? 'is-selected' : ''}">
                <td class="is-left">
                    <span class="flex items-center gap-2">
                        <span class="ml-pack-art" style="width:30px;height:30px;">${svgDibujoEmpaque(p.nombre)}</span>
                        <strong>${p.nombre.toUpperCase()}</strong>
                        ${esPagado ? '<span class="ml-pill-compra">Pagado aquí</span>' : ''}
                    </span>
                </td>
                <td>${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)}</td>
                <td>${fmt(costoBaseUnit)}</td>
                <td><strong>${fmt(costoPres)}</strong></td>
            </tr>`;
        }).join('');
    }

    function getImpuestoConfig() {
        const sel = document.getElementById('producto-select-impuesto');
        const val = sel ? sel.value : '16';
        const opt = sel ? sel.options[sel.selectedIndex] : null;
        const objClave = (opt && opt.dataset.obj) || '02';
        const objTextos = {
            '01': '01 · No objeto de impuesto',
            '02': '02 · Sí objeto de impuesto',
            '03': '03 · Sí objeto de impuesto y no obligado al desglose'
        };
        let tasa = 0;
        if (val === '16' || val === '8' || val === '0') tasa = parseFloat(val) || 0;
        return { val, tasa, objClave, objTexto: objTextos[objClave] || '02 · Sí objeto de impuesto' };
    }

    function renderFiscal() {
        const satInput = document.getElementById('producto-input-sat');
        const satDigits = (satInput.value || '').replace(/\D/g, '').slice(0, 8);
        satInput.value = satDigits;
        document.getElementById('sat-estado-digitos').textContent = `${satDigits.length}/8 dígitos`;

        const imp = getImpuestoConfig();
        document.getElementById('fiscal-objeto-imp').textContent = imp.objTexto;

        const presList = obtenerPresentaciones();
        const uniCont = document.getElementById('fiscal-unidades-empaque');
        uniCont.innerHTML = presList.map(p => {
            const key = String(p.idx);
            const manual = state.unidadesSatManual[key];
            const valorSat = manual ? manual : sugerirUnidadSat(p.nombre);
            return `<div class="ml-sat-row">
                <div class="flex items-center gap-2">
                    <span class="ml-pack-art" style="width:32px;height:32px;">${svgDibujoEmpaque(p.nombre)}</span>
                    <div>
                        <strong style="text-transform:uppercase;">${p.nombre}</strong>
                        <div class="fs-2 text-gray-500">${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)}</div>
                    </div>
                </div>
                <div>
                    <input type="text" maxlength="5" class="w-p-100 h-40 js-sat-unidad" data-pidx="${p.idx}" value="${valorSat}" style="text-transform:uppercase;font-weight:700;">
                </div>
                <div class="fs-2 text-gray-500">
                    ${manual ? 'Unidad personalizada' : 'Clave SAT sugerida'}
                </div>
            </div>`;
        }).join('');

        const actual = presList.find(p => p.idx === state.costoPresIdx) || presList[0];
        const monto = Math.max(0, parseFloat(document.getElementById('costo-input-monto').value) || 0);
        const costoBaseUnit = monto / Math.max(1, actual.pz);
        const prodNombre = (document.getElementById('producto-input-descripcion').value || '').trim() || 'PRODUCTO';

        const tbody = document.getElementById('fiscal-preview-tbody');
        tbody.innerHTML = presList.map(p => {
            const margen = state.margenesPropios[p.idx] != null ? state.margenesPropios[p.idx] : state.margenGeneral;
            const precioBase = costoBaseUnit * p.pz * (1 + margen / 100);
            const ivaMonto = imp.val === 'exento' || imp.val === 'noobj' ? 0 : precioBase * (imp.tasa / 100);
            const totalConImp = precioBase + ivaMonto;
            const key = String(p.idx);
            const unidadSat = state.unidadesSatManual[key] || sugerirUnidadSat(p.nombre);

            return `<tr>
                <td class="is-left"><strong>${prodNombre}</strong> · ${p.nombre.toUpperCase()}</td>
                <td><strong>${unidadSat}</strong></td>
                <td>${fmt(precioBase)}</td>
                <td>${imp.val === 'exento' ? 'Exento' : (imp.val === 'noobj' ? 'No objeto' : fmt(ivaMonto))}</td>
                <td><strong>${fmt(totalConImp)}</strong></td>
            </tr>`;
        }).join('');
    }

    function renderVenta() {
        const chipsWrap = document.getElementById('venta-chips-margen');
        const grid = document.getElementById('venta-tarjetas-presentacion');
        if (!chipsWrap || !grid) return;

        chipsWrap.innerHTML = MARGENES_SUGERIDOS.map(m =>
            `<button type="button" class="ml-chip ${Number(state.margenGeneral) === m ? 'is-active' : ''}" data-m="${m}">${m}%</button>`
        ).join('');

        const presList = obtenerPresentaciones();
        const actual = presList.find(p => p.idx === state.costoPresIdx) || presList[0];
        const monto = Math.max(0, parseFloat(document.getElementById('costo-input-monto').value) || 0);
        const costoBaseUnit = monto / Math.max(1, actual.pz);
        const imp = getImpuestoConfig();

        grid.innerHTML = presList.map(p => {
            const habilitada = state.activasVenta[p.idx] !== false;
            const margen = state.margenesPropios[p.idx] != null ? state.margenesPropios[p.idx] : state.margenGeneral;
            const costoPres = costoBaseUnit * p.pz;
            const ventaBase = costoPres * (1 + margen / 100);
            const ventaFinal = ventaBase * (1 + (imp.val === 'exento' || imp.val === 'noobj' ? 0 : imp.tasa / 100));
            const ganancia = ventaBase - costoPres;

            return `<div class="ml-sale-card ${habilitada ? '' : 'is-disabled'}">
                <div class="flex justify-between items-center">
                    <div class="flex items-center gap-2">
                        <span class="ml-pack-art" style="width:32px;height:32px;">${svgDibujoEmpaque(p.nombre)}</span>
                        <strong style="text-transform:uppercase;">${p.nombre}</strong>
                    </div>
                    <span class="fs-2 text-gray-500">${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)}</span>
                </div>
                <div class="ml-sale-price">${fmt(ventaFinal)}</div>
                <div class="fs-2 text-gray-500">Costo: ${fmt(costoPres)} · Margen: <strong>${margen}%</strong></div>
                <div class="ml-sale-gain">Ganancia estimada: +${fmt(ganancia)}</div>
                <div class="flex items-center justify-between gap-2 mt-1">
                    <label class="fs-2 fw-600">Margen %:</label>
                    <input type="number" min="0" max="500" step="1" class="js-venta-margen" data-pidx="${p.idx}" value="${margen}" style="width:82px;text-align:center;">
                </div>
                <label class="flex items-center gap-2 fs-2 fw-600" style="cursor:pointer;">
                    <input type="checkbox" class="js-venta-activa" data-pidx="${p.idx}" ${habilitada ? 'checked' : ''}>
                    <span>Habilitada para venta</span>
                </label>
            </div>`;
        }).join('');
    }

    function renderTodo() {
        renderEmpaque();
        renderCosto();
        renderFiscal();
        renderVenta();
    }

    document.getElementById('empaque-unidad-base').addEventListener('input', function (e) {
        state.unidadBase = (e.target.value || '').trim() || 'pieza';
        renderTodo();
    });

    document.getElementById('btn-agregar-empaque').addEventListener('click', function () {
        if (state.niveles.length >= 3) return;
        state.niveles.unshift({ nombre: 'Tarima', qty: 4 });
        renderTodo();
    });

    document.getElementById('contenedor-niveles-empaque').addEventListener('input', function (e) {
        const row = e.target.closest('[data-nidx]');
        if (!row) return;
        const idx = +row.dataset.nidx;
        if (e.target.classList.contains('js-emp-nombre')) {
            state.niveles[idx].nombre = e.target.value;
            renderCosto();
            renderFiscal();
            renderVenta();
            const parts = obtenerPresentaciones().map(p => `<strong>1 ${p.nombre.toUpperCase()}</strong> = ${p.pz.toLocaleString('es-MX')} ${plural(state.unidadBase, p.pz)}`);
            document.getElementById('resumen-equivalencia-empaque').innerHTML = `<strong>Equivalencias:</strong> ` + parts.join(' · ');
        } else if (e.target.classList.contains('js-emp-qty')) {
            state.niveles[idx].qty = e.target.value;
            renderTodo();
        }
    });

    document.getElementById('contenedor-niveles-empaque').addEventListener('click', function (e) {
        const del = e.target.closest('.js-emp-del');
        if (!del) return;
        state.niveles.splice(+del.dataset.del, 1);
        renderTodo();
    });

    document.getElementById('costo-select-presentacion').addEventListener('change', function (e) {
        state.costoPresIdx = parseInt(e.target.value, 10);
        renderCosto();
        renderFiscal();
        renderVenta();
    });

    document.getElementById('costo-input-monto').addEventListener('input', function () {
        renderCosto();
        renderFiscal();
        renderVenta();
    });

    document.getElementById('producto-input-sat').addEventListener('input', renderFiscal);
    document.getElementById('btn-sat-generica').addEventListener('click', function () {
        document.getElementById('producto-input-sat').value = '01010101';
        renderFiscal();
    });
    document.getElementById('producto-select-impuesto').addEventListener('change', function () {
        renderFiscal();
        renderVenta();
    });
    document.getElementById('producto-input-descripcion').addEventListener('input', renderFiscal);

    document.getElementById('fiscal-unidades-empaque').addEventListener('input', function (e) {
        const inp = e.target.closest('.js-sat-unidad');
        if (!inp) return;
        state.unidadesSatManual[inp.dataset.pidx] = inp.value.toUpperCase();
        renderFiscal();
    });

    document.getElementById('venta-chips-margen').addEventListener('click', function (e) {
        const chip = e.target.closest('[data-m]');
        if (!chip) return;
        state.margenGeneral = parseFloat(chip.dataset.m) || 0;
        state.margenesPropios = {};
        document.getElementById('venta-margen-custom').value = '';
        renderFiscal();
        renderVenta();
    });

    document.getElementById('venta-margen-custom').addEventListener('input', function (e) {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val >= 0) {
            state.margenGeneral = val;
            state.margenesPropios = {};
            renderFiscal();
            renderVenta();
        }
    });

    document.getElementById('venta-tarjetas-presentacion').addEventListener('input', function (e) {
        const inp = e.target.closest('.js-venta-margen');
        if (!inp) return;
        state.margenesPropios[inp.dataset.pidx] = Math.max(0, parseFloat(inp.value) || 0);
        renderFiscal();
        renderVenta();
    });

    document.getElementById('venta-tarjetas-presentacion').addEventListener('change', function (e) {
        const chk = e.target.closest('.js-venta-activa');
        if (!chk) return;
        state.activasVenta[chk.dataset.pidx] = chk.checked;
        renderVenta();
    });

    renderTodo();
})();
</script>

    </div>
</form>

<?php
$contenido_componente = ob_get_clean();

include_once __DIR__ . '/../layouts/protegido.boton.guardar.php';
?>
<!--<script src="../../../public/js/components/pages/views/nuevo.producto/tablas.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/paginas.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/validaciones.js" defer></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/helpers.js" defer></script>
<script src="../../../public/js/ajax/pages/nuevo.producto.js"></script>
<script src="../../../public/js/components/pages/views/nuevo.producto/nuevo.producto.js" defer></script>-->