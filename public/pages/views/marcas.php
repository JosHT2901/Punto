<?php
$configModulo = [
    'titulo' => 'Marcas',
    'boton_atras' => 'true',
    'href_atras' => 'productos.php',
    'buscador' => [
        'placeholder' => 'Ingresa el nombre o descripción de la marca',
        'id_input' => 'buscador-marca',
        'id_btn_reset' => 'btn-reset-buscador-marca'
    ],
];
$tituloPage = $configModulo['titulo'];
ob_start();
?>
<?php
$contenido_protegido = ob_get_clean();

include_once __DIR__ . '/../layouts/principal.modulo.php';
?>
<script src="../../../public/js/ajax/pages/marcas.js"></script>
<script src="../../../public/js/variables/marcas.js"></script>
<script src="../../../public/js/components/pages/views/marcas.js" defer></script>