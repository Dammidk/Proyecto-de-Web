import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { registrarPeticion } from '../src/middlewares/request-logger';

describe('Observabilidad - identificador de petición', () => {
    const app = express();
    app.use(registrarPeticion);
    app.get('/ok', (_req, res) => { res.json({ ok: true }); });

    it('asigna un X-Request-Id UUID distinto a cada respuesta', async () => {
        const a = await request(app).get('/ok');
        const b = await request(app).get('/ok');
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
        expect(a.headers['x-request-id']).toMatch(uuid);
        expect(b.headers['x-request-id']).toMatch(uuid);
        expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
    });

    it('no refleja un X-Request-Id enviado por el cliente', async () => {
        const res = await request(app).get('/ok').set('X-Request-Id', 'forjado');
        expect(res.headers['x-request-id']).not.toBe('forjado');
    });
});
