import { randomInt } from 'node:crypto';
import { z } from 'zod';
import {
  estaRetenido, kg, aGramos, canonico, CLAVES_DESTINO, DESTINOS, exigeOrigen, extraer, FECHA_DE_CORTE, geometriaEnJson, JsonEscrito, nuevaGuia, periodoDeProduccion, puedePasar, ReglaIncumplida,
  type Destino, type EstadoEmbarque, type Geometria, type PeriodoDeProduccion, type Variedad,
} from '@tendal/nucleo';
import { siguienteCodigo, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { huellaDe, registrar, verificarRegistro } from '../../plataforma/registro.ts';
import { contarFincas } from '../bodega/consultas.ts';
import { bloquearLotes, composicionDe, mover } from '../bodega/libro.ts';
import { detalleEmbarque } from './consultas.ts';

const opcional = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);

export const DatosEmbarque = z.object({
  destino: z.enum(CLAVES_DESTINO, 'Elige el destino.'),
  comprador: opcional(120),
  paisDestino: opcional(60),
  contrato: opcional(60),
});
export const DatosEmbarqueEditado = DatosEmbarque.omit({ destino: true });
export const DatosCarga = z.object({ loteId: z.uuid('Elige el lote.'), kilos: z.number('Indica el peso.').positive('Indica un peso mayor que cero.') });
export const DatosMotivo = z.object({ motivo: z.string().trim().min(10, 'Explica el motivo (al menos 10 caracteres).').max(300) });

type Fila = { id: string; codigo: string; estado: EstadoEmbarque; destino: Destino };
async function bloquear(c: Contexto, id: string): Promise<Fila> {
  const [e] = await c.sql<Fila[]>`select id, codigo, estado, destino from embarques where id = ${id} and organizacion_id = ${c.org} for update`;
  if (!e) throw noExiste('ese embarque');
  return e;
}
async function bloquearBorrador(c: Contexto, id: string): Promise<Fila> {
  const e = await bloquear(c, id);
  if (e.estado !== 'BORRADOR') throw new ReglaIncumplida('EMBARQUE_CERRADO', `El embarque ${e.codigo} ya no admite cambios.`);
  return e;
}
function exigirPaso(e: Fila, a: EstadoEmbarque, mensaje: string) {
  if (!puedePasar(e.estado, a)) throw new ReglaIncumplida('PASO_NO_PERMITIDO', mensaje);
}

export async function crearEmbarque(c: Contexto, d: z.output<typeof DatosEmbarque>) {
  const codigo = await siguienteCodigo(c, 'E');
  const [e] = await c.sql<{ id: string }[]>`insert into embarques ${c.sql({ ...d, codigo, organizacionId: c.org, creadoEn: c.ahora })} returning id`;
  await registrar(c, { tipo: 'embarque.creado', entidad: 'embarque', entidadId: e!.id, resumen: `Abrió el embarque ${codigo}`, datos: d });
  return { id: e!.id, codigo };
}

export async function editarEmbarque(c: Contexto, id: string, d: z.output<typeof DatosEmbarqueEditado>) {
  const e = await bloquearBorrador(c, id);
  await c.sql`update embarques set ${c.sql(d)} where id = ${id}`;
  await registrar(c, { tipo: 'embarque.editado', entidad: 'embarque', entidadId: id, resumen: `Actualizó los datos de ${e.codigo}`, datos: d });
}

export async function cargarLote(c: Contexto, id: string, d: z.output<typeof DatosCarga>) {
  const e = await bloquearBorrador(c, id);
  const [lote] = await bloquearLotes(c, [d.loteId]);
  if (lote!.estado !== 'SECO') throw new ReglaIncumplida('LOTE_EN_BABA', `${lote!.codigo} todavía está en baba. Sécalo antes de embarcarlo.`);
  // Un embarque de un destino exigente solo recibe lotes de su mismo circuito: el reglamento europeo no admite balance de masas.
  if (exigeOrigen(e.destino) && lote!.destino !== e.destino) {
    throw new ReglaIncumplida('LOTE_NACIONAL', `${lote!.codigo} es del ${DESTINOS[lote!.destino].circuito}. Incluirlo dejaría todo el embarque fuera del ${DESTINOS[e.destino].circuito}.`);
  }
  if (exigeOrigen(e.destino) && estaRetenido({ ...lote!, ...(await contarFincas(c, [d.loteId]))(d.loteId, lote!.destino) })) {
    throw new ReglaIncumplida('LOTE_RETENIDO', `${lote!.codigo} está retenido: una de sus fincas dejó de estar habilitada.`);
  }
  const { sale } = extraer(await composicionDe(c, d.loteId), aGramos(d.kilos));
  await mover(c, { tipo: 'EMBARQUE', origen: d.loteId, embarque: id, origenes: sale });
  await registrar(c, { tipo: 'embarque.cargado', entidad: 'embarque', entidadId: id, resumen: `Puso ${kg(aGramos(d.kilos))} de ${lote!.codigo} en ${e.codigo}`, datos: { lote: lote!.codigo, gramos: aGramos(d.kilos) } });
}

async function devolver(c: Contexto, id: string, loteId?: string): Promise<number> {
  const partes = await c.sql<{ loteId: string; recepcionId: string; gramos: number }[]>`
    select lote_id, recepcion_id, gramos from composicion_embarques
    where embarque_id = ${id} ${loteId ? c.sql`and lote_id = ${loteId}` : c.sql``} order by lote_id, recepcion_id`;
  const porLote = Map.groupBy(partes, (p) => p.loteId);
  await bloquearLotes(c, [...porLote.keys()]);
  for (const [lote, suyas] of porLote) {
    await mover(c, { tipo: 'RETIRO_EMBARQUE', destino: lote, embarque: id, origenes: new Map(suyas.map((p) => [p.recepcionId, p.gramos])) });
  }
  return porLote.size;
}

export async function quitarLote(c: Contexto, id: string, loteId: string) {
  const e = await bloquearBorrador(c, id);
  if ((await devolver(c, id, loteId)) === 0) throw noExiste('ese lote en el embarque');
  await registrar(c, { tipo: 'embarque.descargado', entidad: 'embarque', entidadId: id, resumen: `Devolvió un lote de ${e.codigo} a la bodega`, datos: { loteId } });
}

/** Cierra el embarque y congela su expediente: desde aquí ni la base de datos permite cambiarlo. */
export async function cerrarEmbarque(c: Contexto, id: string) {
  const e = await bloquear(c, id);
  exigirPaso(e, 'CERRADO', `El embarque ${e.codigo} ya está cerrado.`);
  const detalle = await detalleEmbarque(c, id);
  if (!detalle.revision?.puedeCerrar) {
    const faltan = detalle.revision!.puntos.filter((p) => p.resultado === 'IMPIDE').map((p) => p.titulo.toLowerCase());
    throw new ReglaIncumplida('REVISION_INCOMPLETA', `Todavía no se puede cerrar. Falta resolver: ${faltan.join(', ')}.`);
  }
  const fincas = await c.sql<{
    codigo: string; nombre: string; canton: string; sector: string; hectareas: number; variedad: Variedad; anioSiembra: number | null;
    geometria: Geometria; versionTrazado: number; tenencia: string; referenciaTenencia: string; productor: string; identificacion: string;
    revision: { fecha: string; resultado: string; fuente: string; fechaEvidencia: string; detalle: string };
    documentos: { nombre: string; clase: string; huella: string }[]; productionPeriod: PeriodoDeProduccion; id: string;
  }[]>`
    select f.id, f.codigo, f.nombre, f.canton, f.sector, f.hectareas, f.variedad, f.anio_siembra, f.geometria, f.version_trazado, f.tenencia,
      f.referencia_tenencia, p.nombre as productor, p.identificacion,
      (select json_build_object('fecha', r.creada_en, 'resultado', r.resultado, 'fuente', r.fuente, 'fechaEvidencia', r.fecha_evidencia, 'detalle', r.detalle)
        from revisiones_bosque r where r.finca_id = f.id order by r.creada_en desc limit 1) as revision,
      (select coalesce(json_agg(json_build_object('nombre', d.nombre, 'clase', d.clase, 'huella', d.huella) order by d.creado_en), '[]') from documentos d where d.finca_id = f.id) as documentos,
      (select json_build_object('from', min(r.fecha), 'to', max(r.fecha)) from composicion_embarques x join recepciones r on r.id = x.recepcion_id
        where x.embarque_id = ${id} and r.finca_id = f.id) as production_period
    from fincas f join productores p on p.id = f.productor_id
    where f.organizacion_id = ${c.org} and f.id in ${c.sql(detalle.origenes.map((o) => o.finca.id))} order by f.codigo`;
  const [org] = await c.sql<{ nombre: string; ruc: string | null; canton: string; provincia: string }[]>`select nombre, ruc, canton, provincia from organizaciones where id = ${c.org}`;
  const registro = await verificarRegistro(c);
  const expediente = canonico({
    formato: 'tendal.expediente/2',
    embarque: { codigo: e.codigo, destino: e.destino, comprador: detalle.comprador, paisDestino: detalle.paisDestino, contrato: detalle.contrato, cerradoEn: c.ahora.toISOString() },
    organizacion: org,
    producto: {
      nombre: 'Cacao en grano', especie: 'Theobroma cacao L.', partida: '1801.00', descripcionPartida: 'Cacao en grano, entero o partido, crudo o tostado',
      paisDeProduccion: 'EC', gramos: detalle.gramos, masaNetaKg: detalle.gramos / 1000,
      productionPeriod: periodoDeProduccion(fincas.map((f) => f.productionPeriod)),
    },
    declaracion: { reglamento: 'Reglamento (UE) 2023/1115', fechaDeCorte: FECHA_DE_CORTE },
    lotes: detalle.lotes.map(({ codigo, variedad, gramos, humedad }) => ({ codigo, variedad, gramos, humedad })),
    fincas: fincas.map(({ id: fincaId, ...f }) => {
      const origen = detalle.origenes.find((o) => o.finca.id === fincaId)!;
      // El estado con que salió: en un embarque europeo todas están habilitadas; en uno nacional puede haber pendientes.
      return { ...f, geometria: new JsonEscrito(geometriaEnJson(f.geometria)), gramos: origen.gramos, habilitacion: origen.estado };
    }),
    comprobaciones: detalle.revision.puntos.map(({ titulo, resultado, detalle: texto }) => ({ titulo, resultado, detalle: texto })),
    registro: { eslabones: registro.registros, huella: registro.huella },
  });
  const huella = huellaDe(expediente);
  await c.sql`
    update embarques set estado = 'CERRADO', expediente = ${expediente}, huella = ${huella}, cerrado_en = ${c.ahora},
      codigo_publico = ${nuevaGuia(randomInt)} where id = ${id}`;
  await registrar(c, { tipo: 'embarque.cerrado', entidad: 'embarque', entidadId: id, resumen: `Cerró el embarque ${e.codigo} con ${kg(detalle.gramos)}`, datos: { huella, gramos: detalle.gramos, fincas: fincas.map((f) => f.codigo) } });
}

export async function anularEmbarque(c: Contexto, id: string, d: z.output<typeof DatosMotivo>) {
  const e = await bloquear(c, id);
  exigirPaso(e, 'ANULADO', `El embarque ${e.codigo} ya no se puede anular.`);
  await devolver(c, id);
  await c.sql`update embarques set estado = 'ANULADO' where id = ${id}`;
  await registrar(c, { tipo: 'embarque.anulado', entidad: 'embarque', entidadId: id, resumen: `Anuló el embarque ${e.codigo} y devolvió el cacao a la bodega`, datos: d });
}
