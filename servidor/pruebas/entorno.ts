/** Aplicación completa contra un PostgreSQL real, con dos organizaciones y una persona por rol. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect } from 'vitest';
import { completarCedula, escribirGeometria, type EmbarqueDetalle, type LoteDetalle, type RecepcionDetalle } from '@tendal/nucleo';
import { crearAplicacion } from '../src/aplicacion.ts';
import { crearOrganizacion } from '../src/contextos/acceso/casos.ts';
import { conectar } from '../src/plataforma/base.ts';
import { leerConfiguracion } from '../src/plataforma/configuracion.ts';
import { migrar } from '../src/plataforma/migrar.ts';

export const base = conectar(process.env.BASE_DE_PRUEBAS ?? 'postgres://tendal:tendal@127.0.0.1:5544/tendal_pruebas', 12);
export let app: Awaited<ReturnType<typeof crearAplicacion>>;

export type Respuesta<T = any> = { estado: number; cuerpo: T; cabeceras: Record<string, unknown>; texto: string };
export type Cliente = <T = any>(metodo: string, url: string, cuerpo?: unknown, cabeceras?: Record<string, string>) => Promise<Respuesta<T>>;

export async function pedir(cookie: string, metodo: string, url: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}): Promise<Respuesta> {
  const r = await app.inject({ method: metodo as 'GET', url, ...(cuerpo !== undefined ? { payload: cuerpo as object } : {}), headers: { cookie, ...cabeceras } });
  let datos: unknown = null;
  try { datos = r.json(); } catch { /* respuesta sin JSON */ }
  return { estado: r.statusCode, cuerpo: datos, cabeceras: r.headers, texto: r.body };
}
const octeto = () => Math.floor(Math.random() * 250);
/** Un navegador: conserva la cookie que le van dando. Cada petición llega de otra dirección, para no toparse con el freno. */
export function navegador(): Cliente {
  let cookie = '';
  return async (metodo, url, cuerpo, cabeceras = {}) => {
    const r = await app.inject({
      method: metodo as 'GET', url, ...(cuerpo !== undefined ? { payload: cuerpo as object } : {}),
      headers: { cookie, ...cabeceras }, remoteAddress: `10.${octeto()}.${octeto()}.${octeto()}`,
    });
    const nueva = r.headers['set-cookie'];
    if (nueva) cookie = String(nueva).split(';')[0]!;
    let datos: any = null;
    try { datos = r.json(); } catch { /* respuesta sin JSON */ }
    return { estado: r.statusCode, cuerpo: datos, cabeceras: r.headers, texto: r.body };
  };
}
export async function entrar(correo: string, clave: string): Promise<Cliente> {
  const n = navegador();
  const r = await n('POST', '/api/entrar', { correo, clave });
  if (r.estado !== 200) throw new Error(r.texto);
  return n;
}
/** Entra con la contraseña temporal y la cambia, como hace una persona el primer día. */
export async function estrenar(correo: string, temporal: string): Promise<Cliente> {
  const n = await entrar(correo, temporal);
  const r = await n('POST', '/api/mi-cuenta/clave', { actual: temporal, nueva: CLAVE });
  if (r.estado !== 200) throw new Error(r.texto);
  return n;
}

export const CLAVE = 'una-clave-larga';
export let gerencia: Cliente, acopio: Cliente, caja: Cliente, campo: Cliente, bodega: Cliente, consulta: Cliente, ajena: Cliente;
let tecnicas: Cliente[];
let serie = 100;

/** Cuadrado de lado aproximado en metros, escrito como lo envía la web. Cada finca se separa de las demás para no solaparse. */
export function cuadrado(lon: number, lat: number, metros: number) {
  const d = metros / 111_000;
  return escribirGeometria({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });
}
/**
 * Una finca de base, completa para ir a Europa salvo lo que se pida quitar. La registran por turnos otras dos personas
 * de Campo, para que preparar el terreno no agote el límite de cambios por minuto de nadie.
 */
export async function nuevaFinca({ habilitada = true, hectareas = 5, variedad = 'NACIONAL', tenencia = true } = {}): Promise<{ id: string; codigo: string }> {
  serie += 1;
  const tecnica = tecnicas[serie % tecnicas.length]!;
  const p = await tecnica('POST', '/api/productores', { identificacion: completarCedula(`0801${String(serie).padStart(5, '0')}`), nombre: `Productora ${serie}`, canton: 'Quinindé', sector: 'La Unión' });
  const f = await tecnica('POST', '/api/fincas', { productorId: p.cuerpo.id, nombre: `Finca ${serie}`, canton: 'Quinindé', sector: 'La Unión', variedad, hectareas, tenencia: 'ESCRITURA', referenciaTenencia: 'Notaría 1' });
  expect(f.estado).toBe(201);
  if (tenencia) {
    const escritura = await tecnica('POST', `/api/fincas/${f.cuerpo.id}/documentos?nombre=escritura.pdf&clase=TENENCIA`, Buffer.from(`%PDF-1.7 escritura ${serie}`), { 'content-type': 'application/octet-stream' });
    expect(escritura.estado).toBe(201);
  }
  const lado = Math.sqrt(hectareas * 10_000);
  expect((await tecnica('PUT', `/api/fincas/${f.cuerpo.id}/trazado`, { geometria: cuadrado(-79.9 + (serie % 100) * 0.005, 0.1 + Math.floor(serie / 100) * 0.005, lado) })).estado).toBe(200);
  if (habilitada) expect((await tecnica('POST', `/api/fincas/${f.cuerpo.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'SATELITE', fechaEvidencia: '2025-09-01', detalle: 'Cobertura estable desde 2018' })).estado).toBe(201);
  return f.cuerpo;
}
export const analisis = { humedad: 7, fermentados: 80, violetas: 13, pizarrosos: 6, mohosos: 1, defectuosos: 0.5, materialExtrano: 0.5, infestado: false };
export const compra = (fincaId: string, brutoKg: number, extra: object = {}) => ({ id: randomUUID(), fincaId, estadoGrano: 'SECO', sacos: 2, brutoKg, taraKg: 0, analisis, ...extra });
export async function recibir(fincaId: string, kilos: number, extra: object = {}): Promise<RecepcionDetalle> {
  const r = await acopio('POST', '/api/recepciones', compra(fincaId, kilos, extra));
  expect(r.estado, r.texto).toBe(201);
  return (await acopio<RecepcionDetalle>('GET', `/api/recepciones/${r.cuerpo.id}`)).cuerpo;
}
export const lote = async (id: string) => (await bodega<LoteDetalle>('GET', `/api/lotes/${id}`)).cuerpo;
export async function nuevoEmbarque(destino = 'UE', datos: object = { comprador: 'Chocolaterie Dumont', paisDestino: 'Bélgica' }): Promise<string> {
  return (await bodega('POST', '/api/embarques', { destino, ...datos })).cuerpo.id;
}
export const embarque = async (id: string) => (await gerencia<EmbarqueDetalle>('GET', `/api/embarques/${id}`)).cuerpo;

beforeAll(async () => {
  await base.unsafe('drop schema public cascade; create schema public');
  await migrar(base);
  app = await crearAplicacion(base, leerConfiguracion({ COOKIE_SEGURA: 'false', NIVEL_DE_LOG: 'silent' }));
  await crearOrganizacion(base, { organizacion: 'Asociación de prueba', canton: 'Quinindé', nombre: 'Gerente Uno', correo: 'gerencia@prueba.ec', clave: CLAVE });
  await crearOrganizacion(base, { organizacion: 'Otra asociación', canton: 'Muisne', nombre: 'Gerente Dos', correo: 'ajena@prueba.ec', clave: CLAVE });
  gerencia = await entrar('gerencia@prueba.ec', CLAVE);
  ajena = await entrar('ajena@prueba.ec', CLAVE);
  const conRol = async (rol: string, correo = `${rol.toLowerCase()}@prueba.ec`) => {
    const r = await gerencia('POST', '/api/usuarios', { nombre: `Persona ${rol}`, correo, rol });
    return estrenar(correo, r.cuerpo.claveTemporal);
  };
  [acopio, caja, campo, bodega, consulta] = [await conRol('ACOPIO'), await conRol('CAJA'), await conRol('CAMPO'), await conRol('BODEGA'), await conRol('CONSULTA')];
  tecnicas = [await conRol('CAMPO', 'tecnica1@prueba.ec'), await conRol('CAMPO', 'tecnica2@prueba.ec')];
  for (const [variedad, estado, centavosQuintal] of [['NACIONAL', 'SECO', 20000], ['NACIONAL', 'BABA', 7000], ['CCN51', 'SECO', 18000]]) {
    expect((await gerencia('POST', '/api/precios', { variedad, estado, centavosQuintal, desde: '2026-01-01' })).estado).toBe(201);
  }
});
afterAll(async () => { await app?.close(); await base.end(); });
