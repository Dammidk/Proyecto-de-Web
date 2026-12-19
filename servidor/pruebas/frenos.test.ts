/** Cuánto se puede pedir: por dirección de internet, por persona y en tiempo. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app, CLAVE } from './entorno.ts';

/** Pide siempre desde la misma dirección, al contrario que los navegadores de las demás pruebas. */
const desde = (ip: string) => async (metodo: string, url: string, cuerpo?: object) => {
  const r = await app.inject({ method: metodo as 'GET', url, remoteAddress: ip, ...(cuerpo ? { payload: cuerpo } : {}) });
  return { estado: r.statusCode, cuerpo: r.json(), espera: Number(r.headers['retry-after']) };
};
afterEach(() => { vi.useRealTimers(); });

describe('límites por dirección', () => {
  it('a los diez intentos de entrar en un minuto se frena, y el aviso dice cuánto esperar', async () => {
    const aqui = desde('198.51.100.1');
    for (let i = 0; i < 10; i++) expect((await aqui('POST', '/api/entrar', { correo: `nadie${i}@prueba.ec`, clave: 'cualquiera' })).estado).toBe(401);
    const r = await aqui('POST', '/api/entrar', { correo: 'gerencia@prueba.ec', clave: CLAVE });
    expect(r).toMatchObject({ estado: 429, cuerpo: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Son demasiados intentos seguidos. Espera un minuto y vuelve a probar.' } });
    expect(r.espera).toBeGreaterThan(50);
    expect((await desde('198.51.100.2')('POST', '/api/entrar', { correo: 'gerencia@prueba.ec', clave: CLAVE })).estado).toBe(200);
  });
  it('treinta errores en una hora frenan la dirección aunque cada uno sea contra otra cuenta, y acertar no gasta', async () => {
    const aqui = desde('198.51.100.3');
    const buena = { correo: 'gerencia@prueba.ec', clave: CLAVE };
    let ahora = Date.now();
    /** Deja pasar el minuto: así solo queda el límite por hora. */
    const otroMinuto = () => { vi.useFakeTimers({ toFake: ['Date'], now: (ahora += 61_000) }); };
    for (let i = 0; i < 30; i++) {
      if (i % 9 === 0) { otroMinuto(); expect((await aqui('POST', '/api/entrar', buena)).estado).toBe(200); }
      expect((await aqui('POST', '/api/entrar', { correo: `cuenta${i}@prueba.ec`, clave: 'Verano2026!' })).estado, `error ${i + 1}`).toBe(401);
    }
    otroMinuto();
    const r = await aqui('POST', '/api/entrar', buena);
    expect(r.estado).toBe(429);
    expect(r.cuerpo.mensaje).toMatch(/Espera 5\d minutos/);
    expect((await desde('198.51.100.4')('POST', '/api/entrar', buena)).estado).toBe(200);
    vi.setSystemTime(ahora + 3_600_000);
    expect((await aqui('POST', '/api/entrar', buena)).estado).toBe(200);
  });
});
