import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { mensajeError } from '../services/api';

export function useAccionOperativa(recargar: () => Promise<unknown>) {
    const enCurso = useRef(false);
    const [guardando, setGuardando] = useState(false);

    const ejecutar = async (accion: () => Promise<unknown>, exito: string, cerrar: () => void) => {
        if (enCurso.current) return;
        enCurso.current = true;
        setGuardando(true);
        const id = toast.loading('Guardando cambios…');
        try {
            await accion();
            toast.success(exito, { id });
            cerrar();
            await recargar().catch(() => toast.error('El cambio se guardó. Actualiza la página para consultar los nuevos datos.'));
        } catch (error) {
            toast.error(mensajeError(error, 'No se pudo guardar el cambio.'), { id });
        } finally {
            enCurso.current = false;
            setGuardando(false);
        }
    };

    return { ejecutar, guardando };
}
