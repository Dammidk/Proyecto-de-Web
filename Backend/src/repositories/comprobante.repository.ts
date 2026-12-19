import prisma from '../config/database';

export const comprobanteRepository = {
    async tieneReferencia(ruta: string) {
        const url = `/uploads/${ruta}`;
        const [gasto, mantenimiento, pago] = await Promise.all([
            prisma.comprobante.findFirst({ where: { url, gastosViaje: { some: {} } }, select: { id: true } }),
            prisma.mantenimiento.findFirst({ where: { urlComprobante: url }, select: { id: true } }),
            prisma.pagoChofer.findFirst({ where: { urlComprobante: url }, select: { id: true } }),
        ]);
        return Boolean(gasto || mantenimiento || pago);
    },

    async permisoLectura(usuarioId: number) {
        const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { activo: true, rol: true } });
        return Boolean(usuario?.activo && (usuario.rol === 'ADMIN' || usuario.rol === 'AUDITOR'));
    },
};
