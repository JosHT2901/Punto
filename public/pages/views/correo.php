<?php
// 1. Definimos el título de la pestaña
$tituloPage = "Iniciar sesión";

// 2. Activamos el búfer para capturar todo el HTML que escribamos abajo
ob_start();
?>
<div class="w-p-100">
    <div class="w-p-100 mt-4 flex justify-end">
        <a role="button" tabindex="0" class="btn btn-secondary w-p-100 flex flex-center fw-600" id="boton-correo">
            <span>Crear usuario</span>
        </a>
    </div>
</div>
<?php
// 3. Guardamos todo el HTML anterior en $contenido_columna para el layout
$contenido_columna = ob_get_clean();

include_once __DIR__ . '/../layouts/columna-400.php';
?>
<script>
$(function () {
    let composerInstance = window.correoComposer || null;

    $("#boton-correo").on("click", function (e) {
        e.preventDefault();

        if (typeof CorreoComposerService !== "function") {
            console.error("CorreoComposerService no está disponible.");
            return;
        }

        if (!composerInstance) {
            composerInstance = new CorreoComposerService({
                usuarioId: 48,
                urlEnviar: 'api/correo_enviar.php',
                urlGuardarBorrador: 'api/correo_borrador_guardar.php',
                urlObtenerBorrador: 'api/correo_borrador_obtener.php'
            });
            window.correoComposer = composerInstance;
            window.composer = composerInstance;
        }

        if (typeof composerInstance.nuevoCorreo === "function") {
            composerInstance.nuevoCorreo();
        }
    });
});
</script>