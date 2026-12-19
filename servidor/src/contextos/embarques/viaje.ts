/** Del despacho a la entrega: cada hito se agrega y ninguno se corrige. */
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import {
  ETAPAS_VIAJE, kg, limpiarCodigo, nuevoCodigoDeEntrega, puedePasar, PUERTOS_DESTINO, PUERTOS_SALIDA, ReglaIncumplida, revisarEntrega, revisarHito, aGramos,
  type Destino, type EstadoEmbarque, type EtapaViaje, type Hito, type PuertoDeDestino, type PuertoDeSalida,
} from '@tendal/nucleo';
import type { Base, Contexto } from '../../plataforma/base.ts';
import { ErrorHttp, noExiste } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { cifrarClave, claveCorrecta } from '../../plataforma/sesion.ts';

const opcional = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
/** Sin fecha significa ahora mismo, según el reloj del servidor. */
const momento = z.iso.datetime({ offset: true, message: 'Indica la fecha y la hora.' }).nullish().transform((v) => (v ? new Date(v) : null));
const claves = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const puerto = <T extends object>(catalogo: T) => z.union([z.literal('').transform(() => null), z.enum(claves(catalogo), 'Elige el puerto.'), z.null()]).default(null);

export const DatosDespacho = z.object({
  contenedor: z.string().trim().min(4, 'Escribe el número de contenedor o la placa.').max(40),
  referenciaDds: opcional(60),
  puertoSalida: puerto(PUERTOS_SALIDA),
  puertoDestino: puerto(PUERTOS_DESTINO),
});
export const DatosHito = z.object({
  etapa: z.enum(['PUERTO', 'ZARPE', 'ARRIBO', 'NOVEDAD'], 'Elige qué pasó.'),
  ocurridoEn: momento, lugar: opcional(80), nota: opcional(280), buque: opcional(60),
});
const peso = z.number('Indica el peso recibido.').positive('Indica un peso mayor que cero.').max(1_000_000);
export const DatosEntrega = z.object({
  ocurridoEn: momento, kilos: peso, recibidoPor: z.string().trim().min(3, 'Escribe quién recibió.').max(120), observacion: opcional(280),
});
export const DatosConfirmacion = z.object({
  codigo: z.string().trim().min(8, 'El código de entrega tiene ocho caracteres.').max(20),
  nombre: z.string().trim().min(3, 'Escribe tu nombre.').max(120), kilos: peso, observacion: opcional(280),
});

type Fila = { id: string; codigo: string; estado: EstadoEmbarque; destino: Destino; gramos: number; codigoEntrega: string | null; intentosEntrega: number };
async function bloquear(c: Contexto, id: string): Promise<Fila & { hitos: Hito[] }> {
  const [e] = await c.sql<Fila[]>`
    select id, codigo, estado, destino, codigo_entrega, intentos_entrega,
      (select coalesce(sum(gramos), 0)::bigint from composicion_embarques where embarque_id = embarques.id) as gramos
    from embarques where id = ${id} and organizacion_id = ${c.org} for update`;
  if (!e) throw noExiste('ese embarque');
  return { ...e, hitos: await cargarHitos(c, id) };
}
export const cargarHitos = (c: Pick<Contexto, 'sql'>, id: string) => c.sql<Hito[]>`
  select id, etapa, lugar, nota, ocurrido_en, registrado_por from hitos where embarque_id = ${id} order by ocurrido_en, creado_en`;

async function anotarHito(c: Contexto, e: Pick<Fila, 'id' | 'codigo'>, h: { etapa: EtapaViaje; ocurridoEn: Date; lugar: string | null; nota: string | null }) {
  await c.sql`insert into hitos ${c.sql({ ...h, embarqueId: e.id, organizacionId: c.org, registradoPor: c.usuario.nombre })}`;
}

async function cambiarCodigo(c: Contexto, id: string): Promise<{ codigoEntrega: string }> {
  const codigoEntrega = nuevoCodigoDeEntrega(randomInt);
  await c.sql`update embarques set codigo_entrega = ${await cifrarClave(codigoEntrega)}, intentos_entrega = 0 where id = ${id}`;
  return { codigoEntrega };
}

export async function despacharEmbarque(c: Contexto, id: string, d: z.output<typeof DatosDespacho>) {
  const e = await bloquear(c, id);
  if (!puedePasar(e.estado, 'DESPACHADO')) throw new ReglaIncumplida('PASO_NO_PERMITIDO', 'Solo se despacha un embarque cerrado.');
  if (e.destino === 'UE' && (!d.puertoSalida || !d.puertoDestino)) {
    const falta = 'Elige el puerto.';
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Elige los puertos de salida y de destino.', { ...(d.puertoSalida ? {} : { puertoSalida: falta }), ...(d.puertoDestino ? {} : { puertoDestino: falta }) });
  }
  await c.sql`
    update embarques set estado = 'DESPACHADO', contenedor = ${d.contenedor}, referencia_dds = ${d.referenciaDds}, despachado_en = ${c.ahora},
      puerto_salida = ${d.puertoSalida}, puerto_destino = ${d.puertoDestino} where id = ${id}`;
  await anotarHito(c, e, { etapa: 'SALIDA', ocurridoEn: c.ahora, lugar: null, nota: null });
  await registrar(c, { tipo: 'embarque.despachado', entidad: 'embarque', entidadId: id, resumen: `Despachó ${e.codigo} en ${d.contenedor}`, datos: d });
  return cambiarCodigo(c, id);
}

/** El código anterior deja de servir. Se usa si el comprador lo perdió o agotó los intentos. */
export async function renovarCodigo(c: Contexto, id: string) {
  const e = await bloquear(c, id);
  if (e.estado !== 'DESPACHADO') throw new ReglaIncumplida('SIN_VIAJE', 'El código de entrega solo existe mientras el embarque está en camino.');
  await registrar(c, { tipo: 'embarque.codigo', entidad: 'embarque', entidadId: id, resumen: `Generó otro código de entrega para ${e.codigo}` });
  return cambiarCodigo(c, id);
}

const LUGAR = {
  PUERTO: (s: PuertoDeSalida | null) => (s ? PUERTOS_SALIDA[s].nombre : null),
  ARRIBO: (d: PuertoDeDestino | null) => (d ? PUERTOS_DESTINO[d].nombre : null),
};
export async function reportarHito(c: Contexto, id: string, { buque, ...dato }: z.output<typeof DatosHito>) {
  const d = { ...dato, ocurridoEn: dato.ocurridoEn ?? c.ahora };
  const e = await bloquear(c, id);
  revisarHito({ destino: e.destino, hitos: e.hitos, etapa: d.etapa, ocurridoEn: d.ocurridoEn, ahora: c.ahora });
  if (d.etapa === 'NOVEDAD' && !d.nota) throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Cuenta qué pasó.', { nota: 'Cuenta qué pasó.' });
  const [p] = await c.sql<{ puertoSalida: PuertoDeSalida | null; puertoDestino: PuertoDeDestino | null }[]>`select puerto_salida, puerto_destino from embarques where id = ${id}`;
  const lugar = d.lugar ?? (d.etapa === 'ARRIBO' ? LUGAR.ARRIBO(p!.puertoDestino) : d.etapa === 'NOVEDAD' ? null : LUGAR.PUERTO(p!.puertoSalida));
  if (buque && d.etapa !== 'NOVEDAD') await c.sql`update embarques set buque = ${buque} where id = ${id}`;
  await anotarHito(c, e, { ...d, lugar });
  await registrar(c, {
    tipo: 'embarque.hito', entidad: 'embarque', entidadId: id, datos: { ...d, lugar, buque },
    resumen: `${e.codigo}: ${d.etapa === 'NOVEDAD' ? `novedad, ${d.nota}` : `${ETAPAS_VIAJE[d.etapa].toLowerCase()}${lugar ? `, ${lugar}` : ''}`}`,
  });
}

async function entregar(c: Contexto, e: Fila & { hitos: Hito[] }, d: { ocurridoEn: Date; kilos: number; recibidoPor: string; observacion: string | null }, confirma: 'COMPRADOR' | 'ORGANIZACION') {
  revisarHito({ destino: e.destino, hitos: e.hitos, etapa: 'ENTREGA', ocurridoEn: d.ocurridoEn, ahora: c.ahora });
  const recibido = aGramos(d.kilos);
  const { diferencia } = revisarEntrega(e.gramos, recibido, d.observacion);
  await anotarHito(c, e, { etapa: 'ENTREGA', ocurridoEn: d.ocurridoEn, lugar: null, nota: null });
  await c.sql`
    update embarques set estado = 'ENTREGADO', entregado_en = ${d.ocurridoEn}, gramos_recibidos = ${recibido}, recibido_por = ${d.recibidoPor},
      observacion_entrega = ${d.observacion}, entrega_confirmada_por = ${confirma}, codigo_entrega = null where id = ${e.id}`;
  await registrar(c, {
    tipo: 'embarque.entregado', entidad: 'embarque', entidadId: e.id, datos: { gramos: recibido, diferencia: Number(diferencia.toFixed(4)), recibidoPor: d.recibidoPor, observacion: d.observacion, confirma },
    resumen: confirma === 'COMPRADOR' ? `Confirmó que recibió ${kg(recibido)} de ${e.codigo}` : `Registró la entrega de ${kg(recibido)} de ${e.codigo} a ${d.recibidoPor}`,
  });
}

export async function registrarEntrega(c: Contexto, id: string, d: z.output<typeof DatosEntrega>) {
  await entregar(c, await bloquear(c, id), { ...d, ocurridoEn: d.ocurridoEn ?? c.ahora }, 'ORGANIZACION');
}

const MAXIMO_INTENTOS = 5;
/** Gasta un intento antes de mirar el código, en su propia transacción: así un error no lo devuelve. */
export async function gastarIntentoDeEntrega(sql: Contexto['sql'], id: string): Promise<void> {
  const filas = await sql`update embarques set intentos_entrega = intentos_entrega + 1 where id = ${id} and estado = 'DESPACHADO' and intentos_entrega < ${MAXIMO_INTENTOS} returning id`;
  if (filas.length === 0) throw new ErrorHttp(429, 'CODIGO_AGOTADO', 'Se acabaron los intentos con este código. Pide uno nuevo a la organización.');
}
export const devolverIntentoDeEntrega = (sql: Base, id: string) => sql`update embarques set intentos_entrega = greatest(intentos_entrega - 1, 0) where id = ${id} and estado = 'DESPACHADO'`;

/** La confirma quien recibió, desde la página pública y sin cuenta. Actúa con su nombre, no con el de alguien del equipo. */
export async function confirmarEntrega(c: Omit<Contexto, 'usuario'>, id: string, d: z.output<typeof DatosConfirmacion>) {
  const comprador: Contexto = { ...c, usuario: { id: '00000000-0000-0000-0000-000000000000', nombre: `${d.nombre} (comprador)`, rol: 'CONSULTA' } };
  const e = await bloquear(comprador, id);
  if (!(await claveCorrecta(limpiarCodigo(d.codigo), e.codigoEntrega ?? undefined))) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'El código de entrega no coincide.', { codigo: 'No coincide. Revísalo con quien te lo envió.' });
  }
  await entregar(comprador, e, { ocurridoEn: c.ahora, kilos: d.kilos, recibidoPor: d.nombre, observacion: d.observacion }, 'COMPRADOR');
}
