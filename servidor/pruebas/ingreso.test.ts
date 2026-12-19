/** Contraseñas temporales, pausa por intentos, segundo factor y sesiones. */
import { describe, expect, it } from 'vitest';
import type { MiCuenta, UsuarioDetalle } from '@tendal/nucleo';
import { crearAplicacion } from '../src/aplicacion.ts';
import { leerConfiguracion } from '../src/plataforma/configuracion.ts';
import { codigoEn, cofre, pasoDe } from '../src/plataforma/factor.ts';
import { base, caja, CLAVE, entrar, estrenar, gerencia, navegador, type Cliente } from './entorno.ts';

let serie = 0;
async function nuevaPersona(rol = 'CONSULTA', extra: object = {}) {
  const correo = `persona${++serie}@prueba.ec`;
  const r = await gerencia('POST', '/api/usuarios', { nombre: `Zoila Quiñónez ${serie}`, correo, rol, ...extra });
  expect(r.estado, r.texto).toBe(201);
  return { id: r.cuerpo.id as string, correo, temporal: r.cuerpo.claveTemporal as string };
}
const ficha = async (id: string) => (await gerencia<UsuarioDetalle>('GET', `/api/usuarios/${id}`)).cuerpo;
const intentar = (correo: string, clave: string) => navegador()('POST', '/api/entrar', { correo, clave });
/** Activa el segundo factor y devuelve cómo generar los códigos del teléfono. */
async function activarFactor(quien: Cliente) {
  const { secreto } = (await quien('POST', '/api/mi-cuenta/factor')).cuerpo;
  const paso = pasoDe(new Date());
  const r = await quien('POST', '/api/mi-cuenta/factor/confirmacion', { codigo: codigoEn(secreto, paso) });
  expect(r.estado, r.texto).toBe(200);
  return { secreto: secreto as string, respaldos: r.cuerpo.respaldos as string[], usado: codigoEn(secreto, paso), siguiente: codigoEn(secreto, paso + 1) };
}

describe('contraseña temporal', () => {
  it('no deja hacer nada hasta cambiarla, y la nueva no puede ser débil ni la misma', async () => {
    const p = await nuevaPersona('GERENCIA');
    expect((await ficha(p.id)).estado).toBe('POR_ESTRENAR');
    const n = navegador();
    expect((await n('POST', '/api/entrar', { correo: p.correo, clave: p.temporal })).cuerpo.paso).toBe('CAMBIAR_CLAVE');
    for (const [metodo, url] of [['GET', '/api/panorama'], ['GET', '/api/usuarios'], ['GET', '/api/mi-cuenta'], ['POST', '/api/mi-cuenta/factor']]) {
      expect((await n(metodo!, url!)).cuerpo, url).toMatchObject({ codigo: 'PASO_PENDIENTE', detalles: { paso: 'CAMBIAR_CLAVE' } });
    }
    const cambiar = (nueva: string) => n('POST', '/api/mi-cuenta/clave', { actual: p.temporal, nueva });
    for (const mala of [p.temporal, 'corta', 'Ecuador2026', 'zoila en el tendal']) expect((await cambiar(mala)).cuerpo.detalles, mala).toHaveProperty('nueva');
    expect((await cambiar('siete sacos al sol')).estado).toBe(200);
    expect((await n('GET', '/api/panorama')).estado).toBe(200);
    expect((await intentar(p.correo, p.temporal)).estado).toBe(401);
    expect((await ficha(p.id)).estado).toBe('ACTIVO');
  });
  it('vence a las 72 horas', async () => {
    const p = await nuevaPersona();
    const [u] = await base<{ vence: string }[]>`select clave_temporal_vence as vence from usuarios where id = ${p.id}`;
    expect((new Date(u!.vence).getTime() - Date.now()) / 3_600_000).toBeCloseTo(72, 0);
    await base`update usuarios set clave_temporal_vence = now() - interval '1 minute' where id = ${p.id}`;
    expect((await intentar(p.correo, p.temporal)).cuerpo.codigo).toBe('TEMPORAL_VENCIDA');
    expect((await ficha(p.id)).estado).toBe('TEMPORAL_VENCIDA');
  });
});

describe('intentos fallidos', () => {
  it('ponen la cuenta en pausa, sin revelar si existe, y Gerencia la quita', async () => {
    const p = await nuevaPersona();
    const persona = await estrenar(p.correo, p.temporal);
    const desconocido = (await intentar('no.existe@prueba.ec', 'cualquiera')).cuerpo.mensaje;
    for (let i = 0; i < 5; i++) expect((await intentar(p.correo, 'equivocada')).cuerpo.mensaje).toBe(desconocido);
    const conLaBuena = await intentar(p.correo, CLAVE);
    expect([conLaBuena.estado, conLaBuena.cuerpo.mensaje]).toEqual([401, desconocido]);
    const f = await ficha(p.id);
    expect(f.estado).toBe('EN_PAUSA');
    expect(f.accesos.map((a) => a.resultado)).toEqual(['EN_PAUSA', ...Array(5).fill('CLAVE_ERRADA'), 'ENTRO']);
    // Quien ya estaba trabajando no se ve afectado: molestar desde afuera no detiene la compra.
    expect((await persona('GET', '/api/panorama')).estado).toBe(200);
    expect((await caja('DELETE', `/api/usuarios/${p.id}/pausa`)).estado).toBe(403);
    expect((await gerencia('DELETE', `/api/usuarios/${p.id}/pausa`)).estado).toBe(200);
    await entrar(p.correo, CLAVE);
  });
  it('la pausa termina sola a los 15 minutos', async () => {
    const p = await nuevaPersona();
    await estrenar(p.correo, p.temporal);
    await base`update usuarios set intentos_fallidos = 5, bloqueado_hasta = now() + interval '15 minutes' where id = ${p.id}`;
    expect((await intentar(p.correo, CLAVE)).estado).toBe(401);
    await base`update usuarios set bloqueado_hasta = now() - interval '1 second' where id = ${p.id}`;
    await entrar(p.correo, CLAVE);
  });
  it('probar muchas a la vez no da más oportunidades', async () => {
    const p = await nuevaPersona();
    await Promise.all(Array.from({ length: 12 }, (_, i) => intentar(p.correo, `intento ${i}`)));
    const resultados = (await ficha(p.id)).accesos.map((a) => a.resultado);
    expect(resultados.filter((r) => r === 'CLAVE_ERRADA')).toHaveLength(5);
    expect(resultados.filter((r) => r === 'EN_PAUSA')).toHaveLength(7);
  });
});

describe('segundo factor', () => {
  it('pide el código, no lo acepta dos veces y cambia la sesión al aceptarlo', async () => {
    const p = await nuevaPersona('CAJA');
    const quien = await estrenar(p.correo, p.temporal);
    const { secreto, usado, siguiente, respaldos } = await activarFactor(quien);
    const [u] = await base<{ totpSecreto: string; codigosRespaldo: string[] }[]>`select totp_secreto, codigos_respaldo from usuarios where id = ${p.id}`;
    expect(u!.totpSecreto).not.toContain(secreto);
    expect(u!.codigosRespaldo).not.toContain(respaldos[0]);

    const n = navegador();
    expect((await n('POST', '/api/entrar', { correo: p.correo, clave: CLAVE })).cuerpo.paso).toBe('CODIGO');
    expect((await n('GET', '/api/recepciones')).cuerpo.codigo).toBe('PASO_PENDIENTE');
    expect((await n('POST', '/api/mi-cuenta/clave', { actual: CLAVE, nueva: 'otra frase bien larga' })).cuerpo.codigo).toBe('PASO_PENDIENTE');
    expect((await n('POST', '/api/entrar/codigo', { codigo: usado })).estado).toBe(401);
    expect((await n('POST', '/api/entrar/codigo', { codigo: siguiente })).cuerpo.paso).toBeNull();
    expect((await n('GET', '/api/recepciones')).estado).toBe(200);
  });
  it('con la contraseña robada, probar códigos también pone la cuenta en pausa', async () => {
    const p = await nuevaPersona();
    await activarFactor(await estrenar(p.correo, p.temporal));
    for (let i = 0; i < 5; i++) {
      const n = await entrar(p.correo, CLAVE);
      expect((await n('POST', '/api/entrar/codigo', { codigo: '000000' })).estado).toBe(401);
    }
    expect((await intentar(p.correo, CLAVE)).estado).toBe(401);
    expect((await ficha(p.id)).estado).toBe('EN_PAUSA');
  });
  it('un código de respaldo sirve una sola vez, y perder el teléfono lo resuelve Gerencia', async () => {
    const p = await nuevaPersona();
    const { respaldos } = await activarFactor(await estrenar(p.correo, p.temporal));
    const conRespaldo = await entrar(p.correo, CLAVE);
    expect((await conRespaldo('POST', '/api/entrar/codigo', { codigo: respaldos[3]!.toUpperCase() })).estado).toBe(200);
    expect((await conRespaldo<MiCuenta>('GET', '/api/mi-cuenta')).cuerpo).toMatchObject({ factorActivo: true, respaldos: 9 });
    const otra = await entrar(p.correo, CLAVE);
    expect((await otra('POST', '/api/entrar/codigo', { codigo: respaldos[3]! })).estado).toBe(401);
    expect((await gerencia('DELETE', `/api/usuarios/${p.id}/factor`)).estado).toBe(200);
    expect((await conRespaldo('GET', '/api/mi-cuenta')).estado).toBe(401);
    expect((await (await entrar(p.correo, CLAVE))('GET', '/api/mi-cuenta')).estado).toBe(200);
  });
  it('si cambia la clave de cifrado, el teléfono deja de servir pero los respaldos no', async () => {
    const p = await nuevaPersona();
    const { secreto, siguiente, respaldos } = await activarFactor(await estrenar(p.correo, p.temporal));
    await base`update usuarios set totp_secreto = ${cofre('otra clave, de antes del cambio en el servidor').cerrar(secreto, p.id)} where id = ${p.id}`;
    const n = await entrar(p.correo, CLAVE);
    expect((await n('POST', '/api/entrar/codigo', { codigo: siguiente })).cuerpo.codigo).toBe('TELEFONO_DESVINCULADO');
    expect((await n('POST', '/api/entrar/codigo', { codigo: respaldos[0]! })).estado).toBe(200);
  });
  it('la organización lo puede exigir, y quien lo decide lo activa primero', async () => {
    const p = await nuevaPersona('GERENCIA');
    const jefa = await estrenar(p.correo, p.temporal);
    const q = await nuevaPersona('CAMPO');
    const tecnico = await estrenar(q.correo, q.temporal);
    expect((await jefa('PUT', '/api/seguridad', { segundoFactor: 'TODOS' })).cuerpo.codigo).toBe('PRIMERO_EL_TUYO');
    await activarFactor(jefa);
    expect((await jefa('PUT', '/api/seguridad', { segundoFactor: 'TODOS' })).estado).toBe(200);
    try {
      expect((await tecnico('GET', '/api/fincas')).cuerpo.detalles).toEqual({ paso: 'ACTIVAR_FACTOR' });
      await activarFactor(tecnico);
      expect((await tecnico('GET', '/api/fincas')).estado).toBe(200);
      expect((await tecnico('POST', '/api/mi-cuenta/factor/baja', { clave: 'no es esta' })).estado).toBe(400);
      expect((await tecnico('POST', '/api/mi-cuenta/factor/baja', { clave: CLAVE })).estado).toBe(200);
      expect((await tecnico('GET', '/api/fincas')).cuerpo.codigo).toBe('PASO_PENDIENTE');
    } finally { await jefa('PUT', '/api/seguridad', { segundoFactor: 'OPCIONAL' }); }
  });
});

describe('sesiones y fecha de salida', () => {
  it('cada persona ve sus sesiones y cierra las que no reconoce', async () => {
    const p = await nuevaPersona();
    const uno = await estrenar(p.correo, p.temporal), dos = await entrar(p.correo, CLAVE);
    const { sesiones } = (await uno<MiCuenta>('GET', '/api/mi-cuenta')).cuerpo;
    expect(sesiones).toHaveLength(2);
    expect((await caja('DELETE', `/api/mi-cuenta/sesiones/${sesiones.find((s) => !s.actual)!.id}`)).estado).toBe(404);
    expect((await uno('DELETE', '/api/mi-cuenta/sesiones')).estado).toBe(200);
    expect((await dos('GET', '/api/mi-cuenta')).estado).toBe(401);
    expect((await uno('GET', '/api/mi-cuenta')).estado).toBe(200);
  });
  it('se cierran con dos horas sin uso', async () => {
    const p = await nuevaPersona();
    const quien = await estrenar(p.correo, p.temporal);
    await base`update sesiones set actividad_en = now() - interval '119 minutes' where usuario_id = ${p.id}`;
    expect((await quien('GET', '/api/mi-cuenta')).estado).toBe(200);
    await base`update sesiones set actividad_en = now() - interval '121 minutes' where usuario_id = ${p.id}`;
    expect((await quien('GET', '/api/mi-cuenta')).estado).toBe(401);
  });
  it('el acceso de un auditor termina en la fecha acordada, aunque tenga la sesión abierta', async () => {
    expect((await gerencia('POST', '/api/usuarios', { nombre: 'Auditora externa', correo: 'tarde@prueba.ec', rol: 'CONSULTA', accesoHasta: '2020-01-01' })).cuerpo.detalles).toHaveProperty('accesoHasta');
    const p = await nuevaPersona('CONSULTA', { accesoHasta: '2099-12-31' });
    const auditora = await estrenar(p.correo, p.temporal);
    await base`update usuarios set acceso_hasta = current_date - 2 where id = ${p.id}`;
    expect((await auditora('GET', '/api/lotes')).estado).toBe(401);
    expect((await intentar(p.correo, CLAVE)).cuerpo.codigo).toBe('ACCESO_TERMINADO');
    expect((await ficha(p.id)).estado).toBe('TERMINADO');
  });
  it('en producción no arranca sin clave de cifrado y la cookie queda atada al dominio', async () => {
    await expect(crearAplicacion(base, leerConfiguracion({ NIVEL_DE_LOG: 'silent' }))).rejects.toThrow('CLAVE_DE_CIFRADO');
    const segura = await crearAplicacion(base, leerConfiguracion({ NIVEL_DE_LOG: 'silent', CLAVE_DE_CIFRADO: 'x'.repeat(40) }));
    const r = await segura.inject({ method: 'POST', url: '/api/entrar', payload: { correo: 'gerencia@prueba.ec', clave: CLAVE } });
    expect(String(r.headers['set-cookie'])).toMatch(/^__Host-tendal_sesion=.+; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    await segura.close();
  });
});
