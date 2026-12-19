import { describe, expect, it } from 'vitest';
import { leerGuia, type OrigenPublico, type Panorama, type ReciboPublico } from '@tendal/nucleo';
import { base, bodega, campo, embarque, gerencia, navegador, nuevaFinca, nuevoEmbarque, recibir } from './entorno.ts';

const SALIDA = { contenedor: 'MSCU1234567', puertoSalida: 'GUAYAQUIL', puertoDestino: 'AMBERES' };
const ahora = () => new Date().toISOString();

/** Un embarque europeo de 100 kg, cerrado y con su guía. */
async function cerrado() {
  const finca = await nuevaFinca();
  const compra = await recibir(finca.id, 100);
  const id = await nuevoEmbarque();
  await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: compra.lote.id, kilos: 100 });
  expect((await gerencia('POST', `/api/embarques/${id}/cierre`)).estado).toBe(200);
  return { id, compra, guia: (await embarque(id)).codigoPublico! };
}
async function enCamino() {
  const e = await cerrado();
  const r = await bodega<{ codigoEntrega: string }>('POST', `/api/embarques/${e.id}/despacho`, SALIDA);
  expect(r.estado, r.texto).toBe(200);
  return { ...e, codigo: r.cuerpo.codigoEntrega };
}
const hito = (id: string, etapa: string, extra: object = {}) => bodega('POST', `/api/embarques/${id}/hitos`, { etapa, ocurridoEn: ahora(), ...extra });
const confirmar = (guia: string, codigo: string, extra: object = {}) => navegador()('POST', `/api/publico/origen/${guia}/entrega`, { codigo, nombre: 'Elise Dumont', kilos: 100, ...extra });

describe('viaje', () => {
  it('un embarque europeo no sale sin sus puertos', async () => {
    const { id } = await cerrado();
    const r = await bodega('POST', `/api/embarques/${id}/despacho`, { contenedor: 'MSCU1234567' });
    expect(r.estado).toBe(400);
    expect(Object.keys(r.cuerpo.detalles ?? r.cuerpo)).toEqual(expect.arrayContaining(['puertoSalida', 'puertoDestino']));
    expect((await embarque(id)).estado).toBe('CERRADO');
  });
  it('avanza etapa por etapa, y lo reportado no se corrige ni se borra', async () => {
    const { id } = await enCamino();
    expect(await embarque(id)).toMatchObject({ estado: 'DESPACHADO', etapa: 'SALIDA' });
    expect((await hito(id, 'PUERTO')).estado).toBe(201);
    expect((await hito(id, 'ZARPE', { buque: 'Andes Horizon' })).estado).toBe(201);
    expect((await hito(id, 'PUERTO')).cuerpo.codigo).toBe('ETAPA_FUERA_DE_ORDEN');
    expect((await hito(id, 'NOVEDAD')).estado, 'una novedad sin texto no dice nada').toBe(400);
    expect((await hito(id, 'ARRIBO', { ocurridoEn: '2030-01-01T00:00:00Z' })).cuerpo.codigo).toBe('FECHA_FUTURA');
    const { viaje, etapa } = await embarque(id);
    expect(etapa).toBe('ZARPE');
    expect(viaje).toMatchObject({ buque: 'Andes Horizon', entrega: null });
    expect(viaje!.hitos.map((h) => [h.etapa, h.lugar])).toEqual([['SALIDA', null], ['PUERTO', 'Guayaquil'], ['ZARPE', 'Guayaquil']]);
    await expect(base`update hitos set nota = 'otra cosa' where embarque_id = ${id}`).rejects.toThrow(/solo admite registros nuevos/);
    await expect(base`delete from hitos where embarque_id = ${id}`).rejects.toThrow(/solo admite registros nuevos/);
  });
  it('dos reportes simultáneos de la misma etapa dejan uno solo', async () => {
    const { id } = await enCamino();
    const r = await Promise.all([hito(id, 'PUERTO'), hito(id, 'PUERTO')]);
    expect(r.map((x) => x.estado).sort()).toEqual([201, 422]);
  });
  it('la organización puede registrar la entrega, y una diferencia grande se explica', async () => {
    const { id } = await enCamino();
    const entregar = (extra: object) => bodega('POST', `/api/embarques/${id}/entrega`, { ocurridoEn: ahora(), kilos: 96, recibidoPor: 'Bodega de Amberes', ...extra });
    expect((await entregar({})).cuerpo).toMatchObject({ codigo: 'DIFERENCIA_SIN_EXPLICAR', detalles: { campos: { observacion: expect.any(String) } } });
    expect((await campo('POST', `/api/embarques/${id}/entrega`, {})).estado).toBe(403);
    expect((await entregar({ observacion: 'Dos sacos rotos en la descarga' })).estado).toBe(200);
    expect(await embarque(id)).toMatchObject({ estado: 'ENTREGADO', etapa: 'ENTREGA', viaje: { entrega: { gramosRecibidos: 96_000, confirmadaPor: 'ORGANIZACION' } } });
    expect((await hito(id, 'NOVEDAD', { nota: 'Algo más' })).cuerpo.codigo).toBe('YA_ENTREGADO');
    await expect(base`update embarques set gramos_recibidos = 1 where id = ${id}`).rejects.toThrow(/entregado no se puede modificar/);
  });
  it('el panorama muestra lo que va en camino', async () => {
    const { id } = await enCamino();
    const { enCamino: lista } = (await bodega<Panorama>('GET', '/api/panorama')).cuerpo;
    expect(lista.find((e) => e.id === id)).toMatchObject({ etapa: 'SALIDA', gramos: 100_000, paisDestino: 'Bélgica' });
  });
  it('a los 25 días sin noticias pide averiguar', async () => {
    const pendiente = async () => (await bodega<Panorama>('GET', '/api/panorama')).cuerpo.pendientes.find((p) => p.clave === 'SIN_NOTICIAS');
    const { id } = await enCamino();
    expect(await pendiente()).toBeUndefined();
    // La base no deja cambiar un hito: para adelantar el tiempo hay que saltarse esa protección.
    await base.begin(async (sql) => {
      await sql`alter table hitos disable trigger hitos_inmutables`;
      await sql`update hitos set ocurrido_en = now() - interval '26 days' where embarque_id = ${id}`;
      await sql`alter table hitos enable trigger hitos_inmutables`;
    });
    expect(await pendiente()).toMatchObject({ cantidad: 1, urgente: true });
  });
});

describe('confirmación del comprador', () => {
  it('con su código cierra el viaje sin tener cuenta', async () => {
    const { id, guia, codigo } = await enCamino();
    const r = await confirmar(guia, `${codigo.slice(0, 4)}-${codigo.slice(4).toLowerCase()}`);
    expect(r.estado, r.texto).toBeLessThan(300);
    expect(await embarque(id)).toMatchObject({ estado: 'ENTREGADO', viaje: { entrega: { recibidoPor: 'Elise Dumont', confirmadaPor: 'COMPRADOR' } } });
    expect((await confirmar(guia, codigo)).cuerpo.codigo, 'el código sirve una sola vez').toBe('SIN_VIAJE');
    const [evento] = await base`select usuario, usuario_id from eventos where tipo = 'embarque.entregado' and entidad_id = ${id}`;
    expect(evento!.usuario).toBe('Elise Dumont (comprador)');
  });
  it('el código no se guarda legible y se agota a los cinco errores, también en paralelo', async () => {
    const { id, guia, codigo } = await enCamino();
    const [fila] = await base`select codigo_entrega from embarques where id = ${id}`;
    expect(fila!.codigoEntrega).not.toContain(codigo);
    const r = await Promise.all(Array.from({ length: 8 }, () => confirmar(guia, 'AAAAAAAA')));
    expect(r.filter((x) => x.estado === 400)).toHaveLength(5);
    expect(r.filter((x) => x.estado === 429)).toHaveLength(3);
    expect((await confirmar(guia, codigo)).cuerpo.codigo).toBe('CODIGO_AGOTADO');
    const otro = (await bodega('POST', `/api/embarques/${id}/codigo-entrega`)).cuerpo.codigoEntrega;
    expect((await confirmar(guia, codigo)).estado, 'el anterior deja de servir').toBe(400);
    expect((await confirmar(guia, otro)).estado).toBeLessThan(300);
  });
  it('olvidar la explicación del peso no gasta intentos', async () => {
    const { id, guia, codigo } = await enCamino();
    expect((await confirmar(guia, codigo, { kilos: 90 })).cuerpo.codigo).toBe('DIFERENCIA_SIN_EXPLICAR');
    const [fila] = await base`select intentos_entrega from embarques where id = ${id}`;
    expect(fila!.intentosEntrega).toBe(0);
    expect((await confirmar(guia, codigo, { kilos: 90, observacion: 'Faltó un saco' })).estado).toBeLessThan(300);
  });
});

describe('rastreo por guía', () => {
  it('una sola caja reconoce el embarque y el recibo, y avisa si la guía está mal copiada', async () => {
    const { compra, guia } = await enCamino();
    const buscar = (g: string) => navegador()('GET', `/api/publico/guia/${encodeURIComponent(g)}`);
    expect(leerGuia(guia)).toBe(guia);
    expect((await buscar(guia.toLowerCase())).cuerpo.tipo).toBe('embarque');
    expect((await buscar(compra.recibo)).cuerpo.tipo).toBe('recibo');
    expect((await buscar(`${guia.slice(0, 11)}${guia[11] === 'A' ? 'B' : 'A'}`)).cuerpo.codigo).toBe('GUIA_INVALIDA');
    expect((await buscar('000000000000')).estado).toBe(404);
  });
  it('un embarque en preparación todavía no se rastrea, y uno en camino no expone a nadie', async () => {
    const { guia, id } = await enCamino();
    await hito(id, 'NOVEDAD', { nota: 'Espera turno en el puerto' });
    const r = await navegador()<OrigenPublico>('GET', `/api/publico/origen/${guia}`);
    expect(r.cuerpo).toMatchObject({ estado: 'DESPACHADO', cantonAcopio: 'Quinindé', viaje: { puertoDestino: 'AMBERES', entregadoEn: null } });
    expect(r.cuerpo.viaje!.hitos.map((h) => h.etapa)).toEqual(['SALIDA', 'NOVEDAD']);
    expect(r.texto).not.toMatch(/Dumont|Persona BODEGA|Productora|0801|MSCU/);
  });
  it('el productor ve hasta dónde llegó su cacao, sin el nombre del comprador', async () => {
    const { compra, guia, codigo } = await enCamino();
    const ver = async () => await navegador()<ReciboPublico>('GET', `/api/publico/recibo/${compra.recibo}`);
    expect((await ver()).cuerpo.viaje).toMatchObject([{ lugar: 'EN_CAMINO', parte: 1, paisDestino: 'Bélgica' }]);
    await confirmar(guia, codigo);
    const despues = await ver();
    expect(despues.cuerpo.viaje).toMatchObject([{ lugar: 'ENTREGADO', parte: 1 }]);
    expect(despues.texto).not.toMatch(/Dumont/);
    const enBodega = await recibir((await nuevaFinca()).id, 40);
    expect((await navegador()<ReciboPublico>('GET', `/api/publico/recibo/${enBodega.recibo}`)).cuerpo.viaje).toEqual([{ lugar: 'BODEGA', parte: 1, paisDestino: null, desde: null }]);
  });
});
