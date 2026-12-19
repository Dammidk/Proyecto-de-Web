import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { RequestHandler } from 'express';
import env from '../config/env';

export const registrarPeticion: RequestHandler = (req, res, next) => {
    const requestId = randomUUID();
    const inicio = performance.now();
    res.set('X-Request-Id', requestId);
    if (!env.esTest) {
        res.once('finish', () => {
            const status = res.statusCode;
            // Lista explícita de campos. Las cabeceras, el cuerpo y la URL se omiten.
            console.log(JSON.stringify({
                event: 'http.request',
                level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
                timestamp: new Date().toISOString(),
                request_id: requestId,
                method: req.method,
                status,
                duration_ms: Math.round((performance.now() - inicio) * 100) / 100,
                ...(req.usuario ? { actor_id: req.usuario.id } : {}),
            }));
        });
    }
    next();
};
