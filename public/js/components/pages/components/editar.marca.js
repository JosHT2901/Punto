window.esperarDatosIniciales = new Promise((resolve) => {
    let resuelto = false;

    const completar = (valor) => {
        if (!resuelto) {
            resuelto = true;
            resolve(valor);
        }
    };

    const messenger = window.$?.messenger ?? window.messenger;

    if (messenger && typeof messenger.on === 'function') {
        messenger.on('datos_iniciales', function (data) {
            const idRecibido = data?.id ?? data?.ID ?? data?.marca_id ?? null;

            if (idRecibido !== null && idRecibido !== undefined && String(idRecibido).trim() !== '') {
                console.log(data);
                window.id_marca = idRecibido;
                completar(window.id_marca);
            }
        });
    } else {
        console.warn('Messenger no disponible al esperar datos_iniciales.');
        completar(window.id_marca ?? null);
    }
});

$(document).off('datosListos.editar_marca').on('datosListos.editar_marca', function () {
    var $input = $('#marca-nombre');
    var $span = $('#span-marca-nombre');
    var marca = window.informacion_marca || {};
    var idActual = Number(marca.ID || marca.id || window.id_marca || 0);

    function norm(texto) {
        return String(texto || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    if (marca.Nombre || marca.nombre) {
        $input.val(marca.Nombre || marca.nombre);
    }

    function validar() {
        var val = String($input.val() || '').trim();
        $span.removeClass('text-danger text-success');

        if (!val) {
            $span.text('').hide();
            return;
        }

        var duplicada = $.grep(window.listado_marcas || [], function (m) {
            return Number(m.ID || m.id || 0) !== idActual &&
                Number(m.Habilitado !== undefined ? m.Habilitado : 1) !== 0 &&
                norm(m.Nombre || m.nombre) === norm(val);
        }).length > 0;

        var cls = duplicada ? 'text-danger' : 'text-success';
        var msg = duplicada ? 'Ya existe otra marca con este nombre.' : 'Nombre disponible.';

        $span.addClass(cls).text(msg).show();
    }

    $(document).off('input.valMarca', '#marca-nombre').on('input.valMarca', '#marca-nombre', validar);
    validar();

    InputService.aMayusculas("#marca-nombre")

    $("#boton-guardar").off('click.guardarMarca').on('click.guardarMarca', async function (e) {
        e.preventDefault();
    
        var $input = $('#marca-nombre');
        var nombre = String($input.val() || '').trim();
        var idMarca = Number(marca.ID || marca.id || window.id_marca || 0);
        function norm(texto) {
            return String(texto || '')
                .trim()
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');
        }
    
        if (!nombre) {
            MostrarAlerta('El nombre de la marca es obligatorio.', 270, false);
            return;
        }
    
    
        var duplicada = $.grep(window.listado_marcas || [], function (m) {
            return Number(m.ID || m.id || 0) !== idMarca &&
                Number(m.Habilitado !== undefined ? m.Habilitado : 1) !== 0 &&
                norm(m.Nombre || m.nombre) === norm(nombre);
        }).length > 0;
    
        if (duplicada) {
               MostrarAlerta('Ya existe otra marca con este nombre.', 270, false);
            return;
        }
        const payload={
            accion: 'actualizar_marca',
            marca_id: idMarca,
            Nombre: nombre
        }
        Guardar_Edicion_Marca(payload)
    });
});