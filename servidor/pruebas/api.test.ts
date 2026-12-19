/** Pruebas de extremo a extremo de la API contra un PostgreSQL real. */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { completarCedula, type EmbarqueDetalle, type FincaDetalle, type LoteDetalle, type LoteResumen, type OrigenPublico, type Rastro, type RecepcionDetalle } from '@tendal/nucleo';
import { crearAplicacion } from '../src/aplicacion.ts';
import { rescatar } from '../src/contextos/acceso/rescatar.ts';
import { crearOrganizacion } from '../src/contextos/acceso/rutas.ts';
import { conectar } from '../src/plataforma/base.ts';
import { leerConfiguracion } from '../src/plataforma/configuracion.ts';
import { migrar } from '../src/plataforma/migrar.ts';

const base = conectar(process.env.BASE_DE_PRUEBAS ?? 'postgres://tendal:tendal@127.0.0.1:5544/tendal_pruebas', 12);
let app: Awaited<ReturnType<typeof crearAplicacion>>;

type Respuesta<T = any> = { estado: number; cuerpo: T; cabeceras: Record<string, unknown>; texto: string };
type Cliente = <T = any>(metodo: string, url: string, cuerpo?: unknown, cabeceras?: Record<string, string>) => Promise<Respuesta<T>>;

async function pedir(cookie: string, metodo: string, url: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}): Promise<Respuesta> {
  const r = await app.inject({ method: metodo as 'GET', url, ...(cuerpo !== undefined ? { payload: cuerpo as object } : {}), headers: { cookie, ...cabeceras } });
  let datos: unknown = null;
  try { datos = r.json(); } catch { /* respuesta sin JSON */ }
  return { estado: r.statusCode, cuerpo: datos, cabeceras: r.headers, texto: r.body };
}
async function entrar(correo: string, clave: string): Promise<Cliente> {
  const r = await app.inject({ method: 'POST', url: '/api/entrar', payload: { correo, clave }, remoteAddress: `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  if (r.statusCode !== 200) throw new Error(r.body);
  const cookie = String(r.headers['set-cookie']).split(';')[0]!;
  return (m, u, c, h) => pedir(cookie, m, u, c, h);
}

const CLAVE = 'una-clave-larga';
let gerencia: Cliente, acopio: Cliente, campo: Cliente, bodega: Cliente, consulta: Cliente, ajena: Cliente;
let serie = 100;

/** Cuadrado de lado aproximado en metros. Cada finca se separa de las demás para no solaparse. */
function cuadrado(lon: number, lat: number, metros: number) {
  const d = metros / 111_000;
  return { type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] };
}
async function nuevaFinca({ habilitada = true, hectareas = 5, variedad = 'NACIONAL' } = {}): Promise<{ id: string; codigo: string }> {
  serie += 1;
  const p = await campo('POST', '/api/productores', { identificacion: completarCedula(`0801${String(serie).padStart(5, '0')}`), nombre: `Productora ${serie}`, canton: 'Quinindé', sector: 'La Unión' });
  const f = await campo('POST', '/api/fincas', { productorId: p.cuerpo.id, nombre: `Finca ${serie}`, canton: 'Quinindé', sector: 'La Unión', variedad, hectareas, tenencia: 'ESCRITURA', referenciaTenencia: 'Notaría 1' });
  expect(f.estado).toBe(201);
  const lado = Math.sqrt(hectareas * 10_000);
  expect((await campo('PUT', `/api/fincas/${f.cuerpo.id}/trazado`, { geometria: cuadrado(-79.9 + (serie % 100) * 0.005, 0.1 + Math.floor(serie / 100) * 0.005, lado) })).estado).toBe(200);
  if (habilitada) expect((await campo('POST', `/api/fincas/${f.cuerpo.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'SATELITE', detalle: 'Cobertura estable desde 2018' })).estado).toBe(201);
  return f.cuerpo;
}
const analisis = { humedad: 7, fermentados: 80, violetas: 13, pizarrosos: 6, mohosos: 1, defectuosos: 0.5, materialExtrano: 0.5, infestado: false };
const compra = (fincaId: string, brutoKg: number, extra: object = {}) => ({ id: randomUUID(), fincaId, estadoGrano: 'SECO', sacos: 2, brutoKg, taraKg: 0, analisis, ...extra });
async function recibir(fincaId: string, kilos: number, extra: object = {}): Promise<RecepcionDetalle> {
  const r = await acopio('POST', '/api/recepciones', compra(fincaId, kilos, extra));
  expect(r.estado, r.texto).toBe(201);
  return (await acopio<RecepcionDetalle>('GET', `/api/recepciones/${r.cuerpo.id}`)).cuerpo;
}
const lote = async (id: string) => (await bodega<LoteDetalle>('GET', `/api/lotes/${id}`)).cuerpo;
async function nuevoEmbarque(destino = 'UE', datos: object = { comprador: 'Chocolaterie Dumont', paisDestino: 'Bélgica' }): Promise<string> {
  return (await bodega('POST', '/api/embarques', { destino, ...datos })).cuerpo.id;
}
const embarque = async (id: string) => (await gerencia<EmbarqueDetalle>('GET', `/api/embarques/${id}`)).cuerpo;

beforeAll(async () => {
  await base.unsafe('drop schema public cascade; create schema public');
  await migrar(base);
  app = await crearAplicacion(base, { ...leerConfiguracion({}), COOKIE_SEGURA: false, NIVEL_DE_LOG: 'silent' });
  await crearOrganizacion(base, { organizacion: 'Asociación de prueba', canton: 'Quinindé', nombre: 'Gerente Uno', correo: 'gerencia@prueba.ec', clave: CLAVE });
  await crearOrganizacion(base, { organizacion: 'Otra asociación', canton: 'Muisne', nombre: 'Gerente Dos', correo: 'ajena@prueba.ec', clave: CLAVE });
  gerencia = await entrar('gerencia@prueba.ec', CLAVE);
  ajena = await entrar('ajena@prueba.ec', CLAVE);
  const conRol = async (rol: string) => {
    const correo = `${rol.toLowerCase()}@prueba.ec`;
    const r = await gerencia('POST', '/api/usuarios', { nombre: `Persona ${rol}`, correo, rol });
    return entrar(correo, r.cuerpo.claveTemporal);
  };
  [acopio, campo, bodega, consulta] = [await conRol('ACOPIO'), await conRol('CAMPO'), await conRol('BODEGA'), await conRol('CONSULTA')];
  for (const [variedad, estado, centavosQuintal] of [['NACIONAL', 'SECO', 20000], ['NACIONAL', 'BABA', 7000], ['CCN51', 'SECO', 18000]]) {
    expect((await gerencia('POST', '/api/precios', { variedad, estado, centavosQuintal, desde: '2026-01-01' })).estado).toBe(201);
  }
});
afterAll(async () => { await app?.close(); await base.end(); });

describe('acceso', () => {
  it('rechaza sin sesión, con clave errada y desde otro sitio', async () => {
    expect((await pedir('', 'GET', '/api/fincas')).estado).toBe(401);
    expect((await pedir('tendal_sesion=inventada', 'GET', '/api/fincas')).estado).toBe(401);
    expect((await pedir('', 'POST', '/api/entrar', { correo: 'gerencia@prueba.ec', clave: 'otra' })).cuerpo.mensaje)
      .toBe((await pedir('', 'POST', '/api/entrar', { correo: 'nadie@prueba.ec', clave: 'otra' })).cuerpo.mensaje);
    expect((await gerencia('POST', '/api/salir', undefined, { origin: 'https://otro.sitio' })).estado).toBe(403);
  });
  it('entrega una cookie que el navegador no expone y no guarda la sesión en claro', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/entrar', payload: { correo: 'GERENCIA@prueba.ec', clave: CLAVE } });
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    const valor = cookie.split(';')[0]!.split('=')[1]!;
    expect((await base`select 1 from sesiones where huella = ${valor}`).length).toBe(0);
  });
  it('respeta la separación de funciones', async () => {
    const f = await nuevaFinca();
    expect((await acopio('POST', `/api/fincas/${f.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', detalle: 'Todo en orden aquí' })).estado).toBe(403);
    expect((await campo('POST', '/api/recepciones', compra(f.id, 10))).estado).toBe(403);
    expect((await consulta('POST', '/api/embarques', { destino: 'UE' })).estado).toBe(403);
    expect((await consulta('GET', '/api/lotes')).estado).toBe(200);
    expect((await acopio('GET', '/api/usuarios')).estado).toBe(403);
  });
  it('el registro de organizaciones está cerrado por defecto', async () => {
    expect((await pedir('', 'POST', '/api/organizaciones', { organizacion: 'Nueva', canton: 'Muisne', nombre: 'Alguien', correo: 'a@b.ec', clave: CLAVE })).estado).toBe(403);
  });
  it('nadie se quita su propio acceso, y desactivar cierra la sesión', async () => {
    const usuarios = (await gerencia('GET', '/api/usuarios')).cuerpo as { id: string; correo: string; nombre: string }[];
    const yo = usuarios.find((u) => u.correo === 'gerencia@prueba.ec')!;
    expect((await gerencia('PUT', `/api/usuarios/${yo.id}`, { nombre: yo.nombre, rol: 'CONSULTA', activo: true })).estado).toBe(422);
    const nuevo = await gerencia('POST', '/api/usuarios', { nombre: 'Temporal', correo: 'temporal@prueba.ec', rol: 'CONSULTA' });
    let temporal = await entrar('temporal@prueba.ec', nuevo.cuerpo.claveTemporal);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(200);
    const repuesta = await gerencia('POST', `/api/usuarios/${nuevo.cuerpo.id}/clave`);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(401);
    expect((await ajena('POST', `/api/usuarios/${nuevo.cuerpo.id}/clave`)).estado).toBe(404);
    temporal = await entrar('temporal@prueba.ec', repuesta.cuerpo.claveTemporal);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(200);
    await gerencia('PUT', `/api/usuarios/${nuevo.cuerpo.id}`, { nombre: 'Temporal', rol: 'CONSULTA', activo: false });
    expect((await temporal('GET', '/api/lotes')).estado).toBe(401);
  });
  it('desde el servidor se puede rescatar a quien perdió su contraseña, y queda registrado', async () => {
    const correo = 'segunda@prueba.ec';
    const alta = await gerencia('POST', '/api/usuarios', { nombre: 'Segunda Gerencia', correo, rol: 'GERENCIA' });
    const antes = await entrar(correo, alta.cuerpo.claveTemporal);
    expect(await rescatar(base, 'nadie@prueba.ec')).toBeNull();
    const r = await rescatar(base, ' Segunda@Prueba.ec ');
    expect((await antes('GET', '/api/lotes')).estado).toBe(401);
    const despues = await entrar(correo, r!.claveTemporal);
    const [ultimo] = (await despues('GET', '/api/registro')).cuerpo;
    expect(ultimo).toMatchObject({ usuario: 'Administración del servidor', resumen: 'Dio una contraseña nueva a Segunda Gerencia desde el servidor' });
    expect((await despues('GET', '/api/registro/verificacion')).cuerpo.integro).toBe(true);
  });
});

describe('aislamiento entre organizaciones', () => {
  it('ninguna organización ve ni usa datos de otra', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 50);
    const e = await nuevoEmbarque();
    for (const url of [`/api/fincas/${f.id}`, `/api/recepciones/${r.id}`, `/api/lotes/${r.lote.id}`, `/api/embarques/${e}`, `/api/rastro?codigo=${r.lote.codigo}`]) {
      expect((await ajena('GET', url)).estado, url).toBe(404);
    }
    expect((await ajena('GET', '/api/fincas')).cuerpo).toEqual([]);
    expect((await ajena('POST', '/api/recepciones', compra(f.id, 10))).estado).toBe(404);
    expect((await ajena('POST', `/api/lotes/${r.lote.id}/merma`, { kilos: 1, motivo: 'prueba ajena' })).estado).toBe(404);
    expect((await ajena('POST', `/api/embarques/${e}/anulacion`, { motivo: 'prueba ajena larga' })).estado).toBe(404);
  });
});

describe('origen', () => {
  it('mide la finca, la habilita y vuelve a pedir revisión si cambia el lindero', async () => {
    const f = await nuevaFinca({ hectareas: 6 });
    let d = (await campo<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo;
    expect(d.hectareas).toBeCloseTo(6, 0);
    expect(d.habilitacion.estado).toBe('HABILITADA');
    await campo('PUT', `/api/fincas/${f.id}/trazado`, { geometria: cuadrado(-79.2, 0.9, 230) });
    d = (await campo<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo;
    expect(d.habilitacion).toMatchObject({ estado: 'PENDIENTE', motivos: [{ requisito: 'BOSQUE' }] });
  });
  it('detecta fincas que se pisan y lo resuelve al corregir el lindero', async () => {
    const a = await nuevaFinca(), b = await nuevaFinca();
    await campo('PUT', `/api/fincas/${a.id}/trazado`, { geometria: cuadrado(-79.3, 0.8, 200) });
    await campo('PUT', `/api/fincas/${b.id}/trazado`, { geometria: cuadrado(-79.3 + 100 / 111_000, 0.8, 200) });
    const motivos = async (id: string) => (await campo<FincaDetalle>('GET', `/api/fincas/${id}`)).cuerpo.habilitacion.motivos.map((m) => m.requisito);
    expect(await motivos(a.id)).toContain('LINDEROS');
    expect(await motivos(b.id)).toContain('LINDEROS');
    await campo('PUT', `/api/fincas/${b.id}/trazado`, { geometria: cuadrado(-79.31, 0.8, 200) });
    expect(await motivos(a.id)).not.toContain('LINDEROS');
  });
  it('rechaza cédulas falsas, linderos cruzados y archivos disfrazados', async () => {
    expect((await campo('POST', '/api/productores', { identificacion: '0801234567', nombre: 'Falsa', canton: 'Muisne', sector: 'X' })).cuerpo.codigo).toBe('DATOS_INVALIDOS');
    const f = await nuevaFinca();
    const ocho = { type: 'Polygon', coordinates: [[[-79.5, 0.4], [-79.49, 0.41], [-79.49, 0.4], [-79.5, 0.41], [-79.5, 0.4]]] };
    expect((await campo('PUT', `/api/fincas/${f.id}/trazado`, { geometria: ocho })).cuerpo.codigo).toBe('SE_CRUZA');
    const subir = (c: Buffer) => campo('POST', `/api/fincas/${f.id}/documentos?nombre=escritura.pdf`, c, { 'content-type': 'application/octet-stream' });
    expect((await subir(Buffer.from('<script>alert(1)</script>'))).estado).toBe(415);
    const ok = await subir(Buffer.from('%PDF-1.7 contenido'));
    expect(ok.estado).toBe(201);
    const descarga = await campo('GET', `/api/documentos/${ok.cuerpo.id}`);
    expect(descarga.cabeceras['content-type']).toBe('application/pdf');
    expect((await ajena('GET', `/api/documentos/${ok.cuerpo.id}`)).estado).toBe(404);
  });
});

describe('acopio', () => {
  it('liquida con la política y reenviar la misma compra no la duplica', async () => {
    const f = await nuevaFinca();
    const pedido = compra(f.id, 100, { taraKg: 1, analisis: { ...analisis, humedad: 10 } });
    const [a, b] = await Promise.all([acopio('POST', '/api/recepciones', pedido), acopio('POST', '/api/recepciones', pedido)]);
    expect(a.cuerpo.codigo).toBe(b.cuerpo.codigo);
    const r = (await acopio<RecepcionDetalle>('GET', `/api/recepciones/${pedido.id}`)).cuerpo;
    expect(r.liquidacion.netoGramos).toBe(99_000);
    expect(r.liquidacion.descuentoHumedadGramos).toBe(Math.round(99_000 * (1 - 90 / 93)));
    expect(r.liquidacion.precioFinalCentavos).toBe(20000 + 500 + 300);
    expect(r.liquidacion.totalCentavos).toBe(Math.round((r.liquidacion.pagadoGramos * 20800) / 45359));
    expect((await lote(r.lote.id)).saldoGramos).toBe(99_000);
  });
  it('separa el grano sin origen habilitado del circuito europeo', async () => {
    const buena = await nuevaFinca(), pendiente = await nuevaFinca({ habilitada: false });
    const r = await recibir(buena.id, 50);
    const rechazo = await acopio('POST', '/api/recepciones', compra(pendiente.id, 50, { loteId: r.lote.id }));
    expect(rechazo.cuerpo.codigo).toBe('ORIGEN_NO_HABILITADO');
    const aparte = await recibir(pendiente.id, 50);
    expect((await lote(aparte.lote.id)).destino).toBe('NACIONAL');
    expect(aparte.liquidacion.premioOrigenCentavos).toBe(0);
  });
  it('detiene entregas que superan lo que la finca puede producir, incluso simultáneas', async () => {
    const f = await nuevaFinca({ hectareas: 1 });
    const r = await Promise.all(Array.from({ length: 4 }, () => acopio('POST', '/api/recepciones', compra(f.id, 300))));
    expect(r.filter((x) => x.estado === 201)).toHaveLength(3);
    expect(r.find((x) => x.estado === 422)?.cuerpo).toMatchObject({ codigo: 'CUPO_EXCEDIDO', detalles: { puedeAutorizar: false } });
    const autorizada = compra(f.id, 300, { motivoExcesoCupo: 'Cosecha acumulada de la campaña anterior, verificada en visita.' });
    expect((await acopio('POST', '/api/recepciones', autorizada)).estado).toBe(422);
    expect((await gerencia('POST', '/api/recepciones', autorizada)).estado).toBe(201);
  });
  it('el recibo del productor se abre sin cuenta y no cuenta asuntos internos', async () => {
    const f = await nuevaFinca({ hectareas: 1 });
    const pedido = compra(f.id, 1200, { motivoExcesoCupo: 'Cosecha acumulada, verificada en visita.' });
    expect((await gerencia('POST', '/api/recepciones', pedido)).estado).toBe(201);
    const { recibo, liquidacion } = (await gerencia<RecepcionDetalle>('GET', `/api/recepciones/${pedido.id}`)).cuerpo;
    const publico = await pedir('', 'GET', `/api/publico/recibo/${recibo}`);
    expect(publico.estado).toBe(200);
    expect(publico.cuerpo.recepcion.liquidacion.totalCentavos).toBe(liquidacion.totalCentavos);
    expect(publico.texto).not.toMatch(/0801|verificada en visita|Gerente Uno|geometria/);
    expect((await pedir('', 'GET', `/api/publico/recibo/${pedido.id}`)).estado).toBe(404);
  });
  it('no paga dos veces ni anula lo pagado o lo ya movido', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 40);
    const pagos = await Promise.all([1, 2].map(() => acopio('POST', `/api/recepciones/${r.id}/pago`, { metodo: 'TRANSFERENCIA', referencia: '00123' })));
    expect(pagos.map((p) => p.estado).sort()).toEqual([200, 422]);
    expect((await gerencia('POST', `/api/recepciones/${r.id}/anulacion`, { motivo: 'Se registró por error' })).cuerpo.codigo).toBe('COMPRA_PAGADA');
    const movida = await recibir(f.id, 40);
    await bodega('POST', `/api/lotes/${movida.lote.id}/division`, { kilos: 10 });
    expect((await gerencia('POST', `/api/recepciones/${movida.id}/anulacion`, { motivo: 'Se registró por error' })).cuerpo.codigo).toBe('CACAO_YA_MOVIDO');
    const intacta = await recibir(f.id, 40);
    expect((await gerencia('POST', `/api/recepciones/${intacta.id}/anulacion`, { motivo: 'Se registró por error' })).estado).toBe(200);
    expect((await lote(intacta.lote.id)).saldoGramos).toBe(0);
  });
});

describe('bodega', () => {
  it('conserva la masa y el origen al secar, dividir y mezclar', async () => {
    const a = await nuevaFinca(), b = await nuevaFinca();
    const baba = { estadoGrano: 'BABA', analisis: null };
    const r1 = await recibir(a.id, 333.333, baba);
    await recibir(b.id, 166.667, { ...baba, loteId: r1.lote.id });
    const seco = await bodega('POST', `/api/lotes/${r1.lote.id}/secado`, { kilos: 190, humedad: 6.8 });
    expect(seco.estado, seco.texto).toBe(201);
    expect((await lote(r1.lote.id)).saldoGramos).toBe(0);
    const parte = await bodega('POST', `/api/lotes/${seco.cuerpo.id}/division`, { kilos: 70.001 });
    const otro = await recibir(b.id, 25);
    const mezcla = await bodega('POST', '/api/lotes/mezcla', { lotes: [parte.cuerpo.id, otro.lote.id] });
    const l = await lote(mezcla.cuerpo.id);
    expect(l.saldoGramos).toBe(95_001);
    expect(l.origenes.reduce((s, o) => s + o.gramos, 0)).toBe(95_001);
    expect(l.origenes).toHaveLength(2);
    expect(l.origenes.find((o) => o.finca.id === a.id)!.gramos / 70_001).toBeCloseTo(2 / 3, 3);
  });
  it('dos retiros simultáneos no sacan más cacao del que hay', async () => {
    const r = await recibir((await nuevaFinca()).id, 100);
    const res = await Promise.all([1, 2, 3].map(() => bodega('POST', `/api/lotes/${r.lote.id}/division`, { kilos: 45 })));
    expect(res.filter((x) => x.estado === 201)).toHaveLength(2);
    expect(res.find((x) => x.estado === 422)?.cuerpo.codigo).toBe('SALDO_INSUFICIENTE');
    expect((await lote(r.lote.id)).saldoGramos).toBe(10_000);
  });
  it('mezclar lotes cruzados en paralelo no se bloquea ni duplica masa', async () => {
    const f = await nuevaFinca();
    const [x, y] = [await recibir(f.id, 10), await recibir(f.id, 10)];
    const res = await Promise.all([[x, y], [y, x]].map((p) => bodega('POST', '/api/lotes/mezcla', { lotes: p.map((r) => r.lote.id) })));
    expect(res.map((r) => r.estado).sort()).toEqual([201, 422]);
  });
  it('volver al circuito europeo exige que todas las fincas estén habilitadas', async () => {
    const f = await nuevaFinca({ habilitada: false });
    const r = await recibir(f.id, 30);
    const pasar = () => bodega('POST', `/api/lotes/${r.lote.id}/destino`, { destino: 'UE', motivo: 'Finca ya verificada' });
    expect((await pasar()).cuerpo.codigo).toBe('ORIGEN_NO_HABILITADO');
    await campo('POST', `/api/fincas/${f.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', detalle: 'Visita con registro fotográfico' });
    expect((await pasar()).estado).toBe(200);
  });

  it('retiene un lote europeo si una de sus fincas pierde la habilitación', async () => {
    const [a, b] = [await nuevaFinca(), await nuevaFinca()];
    const [sano, dudoso] = [await recibir(a.id, 40), await recibir(b.id, 40)];
    await campo('POST', `/api/fincas/${b.id}/revisiones`, { resultado: 'NO_CONCLUYENTE', fuente: 'VISITA', detalle: 'Hay un claro reciente por confirmar' });
    expect((await lote(dudoso.lote.id)).fincasSinHabilitar).toBe(1);
    const mezclar = () => bodega('POST', '/api/lotes/mezcla', { lotes: [sano.lote.id, dudoso.lote.id] });
    expect((await mezclar()).cuerpo.codigo).toBe('MEZCLA_RETENIDA');
    expect((await acopio('POST', '/api/recepciones', compra(a.id, 20, { loteId: dudoso.lote.id }))).cuerpo.codigo).toBe('LOTE_RETENIDO');
    await campo('POST', `/api/fincas/${b.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', detalle: 'El claro es un patio de secado antiguo' });
    expect((await mezclar()).estado).toBe(201);
  });
});

describe('embarque', () => {
  it('recorre todo el camino: carga, revisión, cierre, expediente, despacho y portal público', async () => {
    const [a, b] = [await nuevaFinca(), await nuevaFinca()];
    const [r1, r2] = [await recibir(a.id, 120), await recibir(b.id, 80)];
    const id = await nuevoEmbarque('UE', {});
    expect((await gerencia('POST', `/api/embarques/${id}/cierre`)).cuerpo.codigo).toBe('REVISION_INCOMPLETA');
    for (const [r, kilos] of [[r1, 100], [r2, 80]] as const) {
      expect((await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: r.lote.id, kilos })).estado).toBe(200);
    }
    expect((await embarque(id)).revision!.puntos.filter((p) => p.resultado === 'IMPIDE').map((p) => p.clave)).toEqual(['COMPRADOR']);
    await bodega('PUT', `/api/embarques/${id}`, { comprador: 'Chocolaterie Dumont', paisDestino: 'Bélgica', contrato: 'CD-77' });
    expect((await bodega('POST', `/api/embarques/${id}/cierre`)).estado).toBe(403);
    expect((await gerencia('POST', `/api/embarques/${id}/cierre`)).estado).toBe(200);

    const e = await embarque(id);
    expect(e).toMatchObject({ estado: 'CERRADO', gramos: 180_000, fincas: 2, fincasEnRiesgo: 0 });
    const expediente = await consulta('GET', `/api/embarques/${id}/expediente`);
    expect(createHash('sha256').update(expediente.texto).digest('hex')).toBe(e.huella);
    expect(expediente.cuerpo.fincas.reduce((s: number, f: { gramos: number }) => s + f.gramos, 0)).toBe(180_000);
    const geojson = await consulta('GET', `/api/embarques/${id}/geojson`);
    expect(geojson.cuerpo.features).toHaveLength(2);
    expect(geojson.cuerpo.features[0].properties).toMatchObject({ ProducerCountry: 'EC', Area: expect.any(Number) });

    expect((await bodega('DELETE', `/api/embarques/${id}/lotes/${r1.lote.id}`)).cuerpo.codigo).toBe('EMBARQUE_CERRADO');
    await expect(base`update embarques set expediente = '{}' where id = ${id}`).rejects.toThrow(/no se puede modificar/);

    const publico = await pedir('', 'GET', `/api/publico/origen/${e.codigoPublico}`) as Respuesta<OrigenPublico>;
    expect(publico.cuerpo).toMatchObject({ huella: e.huella, gramos: 180_000, productores: 2 });
    expect(publico.texto).not.toMatch(/Productora|0801/);

    expect((await gerencia('POST', `/api/embarques/${id}/despacho`, { contenedor: 'MSCU1234567' })).estado).toBe(200);
    expect((await gerencia('POST', `/api/embarques/${id}/anulacion`, { motivo: 'Cambio de planes del comprador' })).cuerpo.codigo).toBe('PASO_NO_PERMITIDO');

    // Si después se detecta deforestación, el sistema señala los embarques alcanzados.
    await campo('POST', `/api/fincas/${a.id}/revisiones`, { resultado: 'CON_DEFORESTACION', fuente: 'SATELITE', detalle: 'Claro nuevo en el lindero norte' });
    expect((await embarque(id)).fincasEnRiesgo).toBe(1);
    const rastro = (await consulta<Rastro>('GET', `/api/rastro?codigo=${a.codigo.toLowerCase()}`)).cuerpo;
    expect(rastro.nodos.map((n) => n.tipo).sort()).toEqual(['embarque', 'finca', 'lote']);
    expect(rastro.nodos.every((n) => n.alerta)).toBe(true);
  });
  it('no mezcla grano nacional en un embarque europeo y anular devuelve la masa a su lote', async () => {
    const nacional = await recibir((await nuevaFinca({ habilitada: false })).id, 20);
    const europeo = await recibir((await nuevaFinca()).id, 60);
    const id = await nuevoEmbarque();
    expect((await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: nacional.lote.id, kilos: 20 })).cuerpo.codigo).toBe('LOTE_NACIONAL');
    await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: europeo.lote.id, kilos: 45 });
    expect((await lote(europeo.lote.id)).saldoGramos).toBe(15_000);
    await gerencia('POST', `/api/embarques/${id}/cierre`);
    expect((await gerencia('POST', `/api/embarques/${id}/anulacion`, { motivo: 'El comprador canceló el pedido' })).estado).toBe(200);
    expect((await lote(europeo.lote.id)).saldoGramos).toBe(60_000);
    expect((await embarque(id))).toMatchObject({ estado: 'ANULADO', gramos: 0 });
  });
});

describe('rastro', () => {
  it('une finca, lotes intermedios y destino en orden', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 200, { estadoGrano: 'BABA', analisis: null });
    const seco = await bodega('POST', `/api/lotes/${r.lote.id}/secado`, { kilos: 76, humedad: 7 });
    const g = (await consulta<Rastro>('GET', `/api/rastro?codigo=${seco.cuerpo.codigo}`)).cuerpo;
    expect(g.nodos.sort((a, b) => a.nivel - b.nivel).map((n) => n.codigo)).toEqual([f.codigo, r.lote.codigo, seco.cuerpo.codigo]);
    expect(g.enlaces.map((e) => e.gramos).sort((a, b) => b - a)).toEqual([200_000, 76_000]);
    const { alcance } = (await consulta<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo;
    expect(alcance.lotes.map((l) => [l.codigo, l.gramos]), 'solo cuenta lo que queda, no los lotes ya agotados').toEqual([[seco.cuerpo.codigo, 76_000]]);
  });
});

describe('panorama', () => {
  it('guía a una organización nueva hasta su primera compra', async () => {
    expect((await ajena('GET', '/api/panorama')).cuerpo.arranque).toEqual({ precios: false, politica: false, equipo: false, finca: false });
    await ajena('POST', '/api/precios', { variedad: 'NACIONAL', estado: 'SECO', centavosQuintal: 20000, desde: '2026-01-01' });
    expect((await ajena('PUT', '/api/politica', (await ajena('GET', '/api/sesion')).cuerpo.politica)).estado).toBeLessThan(300);
    await ajena('POST', '/api/usuarios', { nombre: 'Técnico Ajeno', correo: 'tecnico@ajena.ec', rol: 'CAMPO' });
    expect((await ajena('GET', '/api/panorama')).cuerpo.arranque).toEqual({ precios: true, politica: true, equipo: true, finca: false });
    expect((await gerencia('GET', '/api/panorama')).cuerpo.arranque).toBeNull();
  });
});

describe('garantías de la base de datos', () => {
  it('el libro de masa y el historial no admiten cambios ni borrados', async () => {
    await expect(base`update movimientos set gramos = gramos + 1`).rejects.toThrow(/solo admite registros nuevos/);
    await expect(base`delete from movimiento_origenes`).rejects.toThrow(/solo admite registros nuevos/);
    await expect(base`delete from eventos`).rejects.toThrow(/solo admite registros nuevos/);
  });
  it('rechaza un saldo que no coincide con el libro', async () => {
    const lotes = (await bodega<LoteResumen[]>('GET', '/api/lotes')).cuerpo;
    await expect(base.begin(async (sql) => {
      const [m] = await sql<{ id: string }[]>`insert into movimientos (organizacion_id, tipo, lote_origen, gramos, usuario_id)
        select organizacion_id, 'MERMA', id, 1, (select id from usuarios u where u.organizacion_id = l.organizacion_id limit 1) from lotes l where id = ${lotes[0]!.id} returning id`;
      await sql`insert into movimiento_origenes select ${m!.id}, recepcion_id, 1 from composicion_lotes where lote_id = ${lotes[0]!.id} limit 1`;
    })).rejects.toThrow(/su libro suma/);
  });
  it('la suma de todos los saldos cuadra con entradas menos salidas', async () => {
    const [t] = await base<{ saldos: number; libro: number }[]>`
      select (select sum(saldo_g) from lotes)::bigint as saldos,
        (select sum(case when tipo in ('RECEPCION','RETIRO_EMBARQUE') then gramos when tipo in ('ANULACION','MERMA','MERMA_SECADO','EMBARQUE') then -gramos else 0 end) from movimientos)::bigint as libro`;
    expect(t!.saldos).toBe(t!.libro);
  });
  it('detecta un historial alterado aunque se salten las protecciones', async () => {
    expect((await gerencia('GET', '/api/registro/verificacion')).cuerpo.integro).toBe(true);
    await base.begin(async (sql) => {
      await sql`alter table eventos disable trigger eventos_inmutables`;
      await sql`update eventos set resumen = resumen || '.' where secuencia = 5`;
      await sql`alter table eventos enable trigger eventos_inmutables`;
    });
    expect((await gerencia('GET', '/api/registro/verificacion')).cuerpo).toMatchObject({ integro: false, rotoEn: 5 });
  });
});
