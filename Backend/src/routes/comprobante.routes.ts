import { Router } from 'express';
import { verificarToken } from '../middlewares/auth.middleware';
import { comprobanteRepository } from '../repositories/comprobante.repository';
import { storageService } from '../services/storage.service';
import { AppError, NotFoundError } from '../utils/errors';
import { asyncHandler } from '../utils/http';

const router = Router();

router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
}, verificarToken);

router.get('/:carpeta/:archivo', asyncHandler(async (req, res, next) => {
    if (!req.usuario || !await comprobanteRepository.permisoLectura(req.usuario.id)) {
        throw new AppError('Su cuenta no tiene permiso para consultar comprobantes.', 403);
    }

    const { carpeta, archivo } = req.params;
    const ruta = storageService.claveComprobante(carpeta, archivo);
    if (!ruta || !await comprobanteRepository.tieneReferencia(ruta)) {
        throw new NotFoundError('Comprobante no disponible');
    }
    const comprobante = await storageService.abrirComprobante(ruta);
    if (!comprobante) throw new NotFoundError('Comprobante no disponible');

    res.type(comprobante.mime);
    res.set('Content-Disposition', 'inline');
    res.sendFile(comprobante.archivo, { cacheControl: false, lastModified: false }, error => {
        if (error) next(error);
    });
}));

export default router;
