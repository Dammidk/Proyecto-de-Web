/** El recorrido del cacao de extremo a extremo, por la API. */
import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { escribirGeometria, type FincaDetalle, type LoteResumen, type OrigenPublico, type Rastro, type RecepcionDetalle } from '@tendal/nucleo';
import { acopio, ajena, analisis, base, bodega, caja, campo, compra, consulta, cuadrado, embarque, gerencia, lote, nuevaFinca, nuevoEmbarque, pedir, recibir, type Respuesta } from './entorno.ts';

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
  it('sin el archivo de tenencia la finca vende solo al mercado nacional', async () => {
    const f = await nuevaFinca({ tenencia: false });
    const habilitacion = async () => (await campo<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo.habilitacion;
    expect(await habilitacion()).toMatchObject({ estado: 'PENDIENTE', motivos: [{ requisito: 'TENENCIA', mensaje: expect.stringContaining('adjuntar') }] });
    expect((await lote((await recibir(f.id, 20)).lote.id)).destino).toBe('NACIONAL');
    // Un documento cualquiera no basta: tiene que estar marcado como el de tenencia.
    const subir = (clase: string) => campo('POST', `/api/fincas/${f.id}/documentos?nombre=acta.pdf&clase=${clase}`, Buffer.from('%PDF-1.7 acta'), { 'content-type': 'application/octet-stream' });
    expect((await subir('OTRO')).estado).toBe(201);
    expect((await habilitacion()).estado).toBe('PENDIENTE');
    expect((await subir('CUALQUIERA')).cuerpo.codigo).toBe('DATOS_INVALIDOS');
    expect((await subir('TENENCIA')).estado).toBe(201);
    expect(await habilitacion()).toEqual({ estado: 'HABILITADA', motivos: [] });
  });
  it('para declarar que no hubo deforestación pide la fecha y la fuente de la evidencia', async () => {
    const f = await nuevaFinca({ habilitada: false });
    const revisar = (extra: object) => campo('POST', `/api/fincas/${f.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'OTRA', detalle: 'Ortofoto del GAD cantonal', ...extra });
    const sinFecha = await revisar({});
    expect(sinFecha.cuerpo).toMatchObject({ codigo: 'SIN_FECHA_DE_EVIDENCIA', detalles: { campos: { fechaEvidencia: expect.any(String) } } });
    expect((await revisar({ fechaEvidencia: '2019-06-30' })).cuerpo.codigo).toBe('EVIDENCIA_ANTERIOR_AL_CORTE');
    expect((await revisar({ fechaEvidencia: '2999-01-01' })).cuerpo.codigo).toBe('EVIDENCIA_FUTURA');
    expect((await revisar({ fechaEvidencia: '2025-10-03' })).estado).toBe(201);
    const d = (await campo<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo;
    expect(d.habilitacion.estado).toBe('HABILITADA');
    expect(d.revisiones).toMatchObject([{ fuente: 'OTRA', fechaEvidencia: '2025-10-03' }]);
    // La base tampoco acepta una revisión "sin deforestación" sin fecha, aunque llegue por otro camino.
    const [r] = await base<{ organizacionId: string; usuarioId: string }[]>`select organizacion_id, usuario_id from revisiones_bosque where finca_id = ${f.id}`;
    await expect(base`insert into revisiones_bosque (organizacion_id, finca_id, version_trazado, resultado, fuente, detalle, usuario_id)
      values (${r!.organizacionId}, ${f.id}, 1, 'SIN_DEFORESTACION', 'VISITA', 'Sin fecha', ${r!.usuarioId})`).rejects.toThrow(/revisiones_bosque_evidencia_check/);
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
    const ocho = escribirGeometria({ type: 'Polygon', coordinates: [[[-79.5, 0.4], [-79.49, 0.41], [-79.49, 0.4], [-79.5, 0.41], [-79.5, 0.4]]] });
    expect((await campo('PUT', `/api/fincas/${f.id}/trazado`, { geometria: ocho })).cuerpo.codigo).toBe('SE_CRUZA');
    const subir = (c: Buffer) => campo('POST', `/api/fincas/${f.id}/documentos?nombre=escritura.pdf`, c, { 'content-type': 'application/octet-stream' });
    expect((await subir(Buffer.from('<script>alert(1)</script>'))).estado).toBe(415);
    const ok = await subir(Buffer.from('%PDF-1.7 contenido'));
    expect(ok.estado).toBe(201);
    const descarga = await campo('GET', `/api/documentos/${ok.cuerpo.id}`);
    expect(descarga.cabeceras['content-type']).toBe('application/pdf');
    expect((await ajena('GET', `/api/documentos/${ok.cuerpo.id}`)).estado).toBe(404);
  });
  it('exige seis decimales en cada coordenada, contados en el texto que llega', async () => {
    const f = await nuevaFinca();
    const trazar = (coordinates: unknown) => campo('PUT', `/api/fincas/${f.id}/trazado`, { geometria: { type: 'Point', coordinates } });
    expect((await trazar(['-79.412', '0.123456'])).cuerpo.codigo).toBe('POCA_PRECISION');
    // Como número, 0.400000 llegaría como 0.4: no se sabría cuántos decimales se midieron.
    expect((await trazar([-79.412345, 0.123456])).cuerpo.codigo).toBe('DATOS_INVALIDOS');
    expect((await trazar(['-79.400000', '0.100000'])).estado).toBe(200);
    expect((await campo<FincaDetalle>('GET', `/api/fincas/${f.id}`)).cuerpo.geometria).toEqual({ type: 'Point', coordinates: [-79.4, 0.1] });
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
    expect((await pedir('', 'GET', `/api/publico/recibo/${pedido.id}`)).estado, 'el identificador interno no es una guía').toBe(400);
  });
  it('no paga dos veces ni anula lo pagado o lo ya movido', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 40);
    const pagos = await Promise.all([1, 2].map(() => caja('POST', `/api/recepciones/${r.id}/pago`, { metodo: 'TRANSFERENCIA', referencia: '00123' })));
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
    await campo('POST', `/api/fincas/${f.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', fechaEvidencia: '2025-11-20', detalle: 'Visita con registro fotográfico' });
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
    await campo('POST', `/api/fincas/${b.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', fechaEvidencia: '2025-11-20', detalle: 'El claro es un patio de secado antiguo' });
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
    // Lo que pide la declaración de diligencia debida: país, partida, masa neta y, por finca, quién, dónde, cuánto y cuándo.
    expect(expediente.cuerpo.producto).toMatchObject({ paisDeProduccion: 'EC', partida: '1801.00', masaNetaKg: 180, productionPeriod: expect.any(Object) });
    expect(expediente.cuerpo.fincas[0]).toMatchObject({
      codigo: a.codigo, productor: expect.any(String), hectareas: expect.any(Number), geometria: { type: 'Polygon' },
      productionPeriod: { from: r1.fecha, to: r1.fecha }, habilitacion: 'HABILITADA',
      revision: { resultado: 'SIN_DEFORESTACION', fuente: 'SATELITE', fechaEvidencia: '2025-09-01' }, documentos: [{ clase: 'TENENCIA' }],
    });
    const geojson = await consulta('GET', `/api/embarques/${id}/geojson`);
    expect(geojson.cuerpo.features).toHaveLength(2);
    expect(geojson.cuerpo.features[0].properties).toMatchObject({ ProducerCountry: 'EC', Area: expect.any(Number), plotCode: a.codigo, eligibility: 'eligible' });
    expect(Object.keys(geojson.cuerpo).sort(), 'sin miembros que la guía europea no conoce').toEqual(['features', 'type']);
    // Las coordenadas se escriben con seis decimales exactos, ceros finales incluidos, en los dos archivos.
    const coordenadas = (texto: string) => [...texto.matchAll(/"coordinates":(\[[-\d.,[\]]+\])/g)].flatMap((m) => m[1]!.match(/-?\d+(\.\d+)?/g)!);
    for (const texto of [expediente.texto, geojson.texto]) {
      expect(coordenadas(texto).length).toBeGreaterThan(8);
      expect(coordenadas(texto).filter((n) => !/^-?\d+\.\d{6}$/.test(n))).toEqual([]);
    }

    expect((await bodega('DELETE', `/api/embarques/${id}/lotes/${r1.lote.id}`)).cuerpo.codigo).toBe('EMBARQUE_CERRADO');
    await expect(base`update embarques set expediente = '{}' where id = ${id}`).rejects.toThrow(/no se puede modificar/);

    const publico = await pedir('', 'GET', `/api/publico/origen/${e.codigoPublico}`) as Respuesta<OrigenPublico>;
    expect(publico.cuerpo).toMatchObject({ huella: e.huella, gramos: 180_000, productores: 2 });
    expect(publico.texto).not.toMatch(/Productora|0801/);

    expect((await gerencia('POST', `/api/embarques/${id}/despacho`, { contenedor: 'MSCU1234567', puertoSalida: 'GUAYAQUIL', puertoDestino: 'AMBERES' })).estado).toBe(200);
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
    // Los destinos salen del catálogo del núcleo: uno que no está ahí todavía no tiene reglas y no se acepta.
    expect((await bodega('POST', '/api/embarques', { destino: 'CO' })).cuerpo.codigo).toBe('DATOS_INVALIDOS');
    await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: europeo.lote.id, kilos: 45 });
    expect((await lote(europeo.lote.id)).saldoGramos).toBe(15_000);
    await gerencia('POST', `/api/embarques/${id}/cierre`);
    expect((await gerencia('POST', `/api/embarques/${id}/anulacion`, { motivo: 'El comprador canceló el pedido' })).estado).toBe(200);
    expect((await lote(europeo.lote.id)).saldoGramos).toBe(60_000);
    expect((await embarque(id))).toMatchObject({ estado: 'ANULADO', gramos: 0 });
  });
  it('el expediente y el GeoJSON declaran el periodo de producción de cada finca', async () => {
    const f = await nuevaFinca();
    const [antigua, reciente] = [await recibir(f.id, 50), await recibir(f.id, 40)];
    // Una de las compras se hizo hace cuarenta días.
    const [{ desde }] = await base<[{ desde: string }]>`update recepciones set fecha = fecha - 40 where id = ${antigua.id} returning fecha::text as desde`;
    const id = await nuevoEmbarque();
    for (const r of [antigua, reciente]) expect((await bodega('POST', `/api/embarques/${id}/lotes`, { loteId: r.lote.id, kilos: 40 })).estado).toBe(200);
    expect((await gerencia('POST', `/api/embarques/${id}/cierre`)).estado).toBe(200);

    const periodo = { from: desde, to: reciente.fecha };
    expect((await embarque(id)).origenes[0]!.periodo).toEqual(periodo);
    const expediente = (await consulta('GET', `/api/embarques/${id}/expediente`)).cuerpo;
    expect(expediente.fincas[0].productionPeriod).toEqual(periodo);
    expect(expediente.producto.productionPeriod).toEqual(periodo);
    expect((await consulta('GET', `/api/embarques/${id}/geojson`)).cuerpo.features[0].properties.productionPeriod).toEqual(periodo);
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
