/**
 * Combina objetos de forma profunda sin mutar los originales.
 * Los arreglos se clonan y reemplazan por completo (no se fusionan por índice).
 */
function Fusionar_Payload_Profundo(destino = {}, origen = {}) {
    const base = (destino && typeof destino === 'object' && !Array.isArray(destino))
        ? { ...destino }
        : {};

    if (!origen || typeof origen !== 'object' || Array.isArray(origen)) {
        return base;
    }

    Object.keys(origen).forEach((clave) => {
        const valorOrigen = origen[clave];
        const valorDestino = base[clave];

        if (Array.isArray(valorOrigen)) {
            base[clave] = valorOrigen.map((item) =>
                (item && typeof item === 'object' ? Fusionar_Payload_Profundo({}, item) : item)
            );
        } else if (valorOrigen && typeof valorOrigen === 'object') {
            base[clave] = Fusionar_Payload_Profundo(
                (valorDestino && typeof valorDestino === 'object' && !Array.isArray(valorDestino))
                    ? valorDestino
                    : {},
                valorOrigen
            );
        } else {
            base[clave] = valorOrigen;
        }
    });

    return base;
}