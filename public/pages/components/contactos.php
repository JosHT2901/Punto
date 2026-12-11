<?php
// 1. Definimos el título de la pestaña
$tituloPage = "Contactos";

// 2. Activamos el búfer para capturar todo el HTML que escribamos abajo
ob_start();
?>
<div id="gcContactsSelectorApp" class="w-p-100 h-p-100 p-2 flex flex-column row-gap-3 bg-white position-relative">
    <div class="w-p-100 flex items-center px-2">
        <div class="flex-1 flex gap-2 items-center">
            <div class="w-20 flex justify-center items-center">
                <input type="checkbox" id="check-item-all" class="checkbox-round">
            </div>
            <div class="flex justify-center items-center fs-2">
                <label for="check-item-all" class="rounded-8 bg-brand-soft px-2 h-30 flex items-center justify-center text-brand-blue fw-600 lh-1 cursor-pointer">Todos</label>
            </div>
        </div>
        <div class="w-150 flex justify-center items-center h-40" id="contenedor-select-fuente">
        </div>
    </div>
    <div class="flex-1 min-h-0 flex flex-column row-gap-2">
        <div class="w-p-100 p-2 fw-600 fs-3 flex justify-start items-center gap-2 bg-gray-200 rounded-md">
            <span id="gcContactsCounter" class="w-100">0 contacto</span>
            <div class="flex-1 h-p-100">
                <input type="text" name="buscar_contacto" class="w-p-100 h-30 border-0"
                    id="buscador-contactos" placeholder="Buscar contacto..." autocomplete="off" maxlength="200">
            </div>
        </div>
        <div id="gcContactsList" class="w-p-100 flex-1 min-h-0 overflow-auto custom-scroll">
        </div>
    </div>
    <div class="w-p-100 flex h-40 justify-between items-center gap-2 px-2 border-t-1 border-default">
        <div id="gcSelectedCounterWrap" class="flex items-center gap-2">
            <span class="fs-2 fw-600 text-gray-600">0 seleccionados</span>
        </div>
        <div class="flex items-center gap-2 h-p-100">
            <button type="button" id="gcBtnConfirmarSeleccion" class="btn btn-primary px-3 py-1 h-30 rounded-md fs-3 fw-600 cursor-pointer">
                Agregar
            </button>
        </div>
    </div>
</div>
<?php
$contenido_componente = ob_get_clean();
$incluir_carga = false;
include_once __DIR__ . '/../layouts/componente.php';
?>
<script src="../../../public/js/components/pages/components/contactos.js" defer></script>