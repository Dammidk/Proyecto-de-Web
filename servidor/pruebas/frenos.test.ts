/** Cuánto se puede pedir: por dirección de internet, por persona y en tiempo. */
import fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { instalarErrores } from '../src/plataforma/http.ts';
import { app, base, bodega, CLAVE, consulta, gerencia } from './entorno.ts';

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
  it('crear organizaciones en serie se frena por una hora', async () => {
    const aqui = desde('198.51.100.7');
    for (let i = 0; i < 10; i++) expect((await aqui('POST', '/api/organizaciones', {})).estado).toBe(403);
    expect((await aqui('POST', '/api/organizaciones', {})).cuerpo.mensaje).toContain('Espera 60 minutos');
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

describe('límite general', () => {
  it('recorrer direcciones que no existen también se cuenta', async () => {
    const aqui = desde('198.51.100.5');
    const estados = (await Promise.all(Array.from({ length: 620 }, (_, i) => aqui('GET', `/api/admin/${i}`)))).map((r) => r.estado);
    expect([estados.filter((e) => e === 404).length, estados.filter((e) => e === 429).length]).toEqual([600, 20]);
    expect((await desde('198.51.100.6')('GET', '/api/admin')).estado).toBe(404);
  });
});

// Los navegadores de prueba llegan cada vez desde otra dirección: si algo los frena, es por ser la misma persona.
describe('límites por persona', () => {
  it('con una sesión abierta tampoco se puede adivinar la contraseña, ni cambiando de red', async () => {
    const adivinar = () => gerencia('POST', '/api/mi-cuenta/factor/baja', { clave: 'a ver si es esta' });
    for (let i = 0; i < 10; i++) expect((await adivinar()).estado).toBe(400);
    expect(await adivinar()).toMatchObject({ estado: 429, cuerpo: { mensaje: expect.stringContaining('Espera 15 minutos') } });
    expect((await gerencia('GET', '/api/lotes')).estado).toBe(200);
    expect((await consulta('POST', '/api/mi-cuenta/factor/baja', { clave: 'a ver si es esta' })).estado).toBe(400);
  });
  it('una persona no puede guardar ni descargar sin parar, y las demás siguen trabajando', async () => {
    const guardar = () => consulta('POST', '/api/embarques', { destino: 'UE' });
    // El permiso se niega igual, y también cuenta: así se frena a quien tantea qué puede hacer.
    const estados = (await Promise.all(Array.from({ length: 130 }, guardar))).map((r) => r.estado);
    expect(estados.filter((e) => e === 403).length).toBeLessThanOrEqual(120);
    expect(estados.filter((e) => e === 429).length).toBeGreaterThanOrEqual(10);
    expect((await consulta('GET', '/api/lotes')).estado).toBe(200);
    expect((await bodega('POST', '/api/embarques', { destino: 'NACIONAL' })).estado).toBe(201);

    for (let i = 0; i < 30; i++) expect((await consulta('GET', '/api/registro/verificacion')).estado).toBe(200);
    expect((await consulta('GET', '/api/rastro?codigo=L-0001')).estado).toBe(429);
    expect((await gerencia('GET', '/api/registro/verificacion')).estado).toBe(200);
  });
});

describe('tiempo máximo', () => {
  it('una consulta atascada se detiene, y ninguna petición ocupa el servidor para siempre', async () => {
    const [limite] = await base<{ statementTimeout: string }[]>`show statement_timeout`;
    expect(limite!.statementTimeout).toBe('20s');
    expect(app.server.requestTimeout).toBe(120_000);

    const prueba = fastify();
    instalarErrores(prueba);
    prueba.get('/', () => base.begin(async (sql) => { await sql`set local statement_timeout = 50`; await sql`select pg_sleep(5)`; }));
    const r = await prueba.inject('/');
    expect([r.statusCode, r.json().codigo]).toEqual([503, 'TARDO_DEMASIADO']);
    await prueba.close();
  });
});
