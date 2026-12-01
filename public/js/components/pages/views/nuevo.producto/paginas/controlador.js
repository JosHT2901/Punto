function InicializarNuevoProducto() {
    if (window.inicializado) return;
    window.inicializado = true;

    InicializarWizardAcordeon(function ($currentCard, $btn) {
        // Obtenemos $btn de forma segura tanto si viene del parámetro como si buscamos en $currentCard
        const $boton = ($btn && $btn.length)
            ? $btn
            : ($currentCard && $currentCard.length ? $currentCard.find('.js-wizard-next').first() : $());

        const btnId = String($boton.attr('id') || '').trim();
        console.log(btnId);

        // --- PASO 1: IDENTIFICACIÓN ---
        if (btnId === 'identificacion-boton-siguiente') {
            return Validacion_Identificacion()
        }

        if(btnId==='descripcion-boton-siguiente')
        {
            return Validacion_Informacion_Basica()
        }

        if(btnId==='imagenes-boton-siguiente')
        {
            return Validacion_Imagenes()
        }

        if(btnId==='empaque-boton-siguiente')
        {
            return Validacion_Empaque()
        }

        if(btnId==='fiscal-boton-siguiente')
        {
            return Validacion_Fiscal()
        }

        if(btnId==='costos-boton-siguiente')
        {
            return Validacion_Costos()
        }

        if(btnId==='precios-boton-siguiente')
        {
            return Validacion_Precios()
        }

        if(btnId==='atributos-boton-siguiente')
        {
            return Validacion_Atributos()
        }

        if(btnId==='relacionados-boton-siguiente')
        {
            return Validacion_Productos_Relacionados();
        }

        if(btnId==='ubicacion-boton-siguiente')
        {
            return Validacion_Ubicacion_Sucursales();
        }

        if(btnId==='existencias-boton-siguiente')
        {
            return Validacion_Existencias_Sucursales()
        }

        return true; // ✅ Todo correcto, permite que el acordeón avance al siguiente paso
    });
}