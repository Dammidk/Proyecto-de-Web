import { z } from 'zod';
import {
  kg, aGramos, aptaPara, CLAVES_DESTINO, comprobarMezcla, DESTINOS, exigeOrigen, extraer, humedadConjunta, mezclar, pesoTotal, ReglaIncumplida, secar,
} from '@tendal/nucleo';
import type { Contexto } from '../../plataforma/base.ts';
import { registrar } from '../../plataforma/registro.ts';
import { cargarFincas } from '../origen/consultas.ts';
import { contarFincas } from './consultas.ts';
import { abrirLote, bloquearLotes, composicionDe, mover } from './libro.ts';

const kilos = z.number('Indica el peso.').positive('Indica un peso mayor que cero.').max(1_000_000, 'Revisa el peso.');
const humedad = z.number('Indica la humedad.').min(0, 'Revisa la humedad.').max(60, 'Revisa la humedad.');
const motivo = z.string().trim().min(5, 'Escribe el motivo.').max(300);
const ubicacion = z.string().trim().max(60).nullish().transform((v) => v || null);

export const DatosMezcla = z.object({ lotes: z.array(z.uuid()).min(2, 'Elige al menos dos lotes.').max(50), ubicacion });
export const DatosSecado = z.object({ kilos, humedad, ubicacion });
export const DatosDivision = z.object({ kilos, ubicacion });
export const DatosMerma = z.object({ kilos, motivo });
export const DatosDestino = z.object({ destino: z.enum(CLAVES_DESTINO), motivo });
export const DatosMedicion = z.object({ humedad, ubicacion });


export async function mezclarLotes(c: Contexto, d: z.output<typeof DatosMezcla>) {
  const lotes = await bloquearLotes(c, d.lotes);
  const cuentas = await contarFincas(c, d.lotes);
  comprobarMezcla(lotes.map((l) => ({ ...l, ...cuentas(l.id, l.destino) })));
  const agotado = lotes.find((l) => l.saldoG === 0);
  if (agotado) throw new ReglaIncumplida('LOTE_AGOTADO', `El lote ${agotado.codigo} ya no tiene cacao.`);
  const nuevo = await abrirLote(c, {
    variedad: new Set(lotes.map((l) => l.variedad)).size === 1 ? lotes[0]!.variedad : 'MIXTO',
    estado: lotes[0]!.estado, destino: lotes[0]!.destino, ubicacion: d.ubicacion,
    humedad: humedadConjunta(lotes.map((l) => ({ gramos: l.saldoG, humedad: l.humedad }))),
  });
  const partes = [];
  for (const l of lotes) {
    const origenes = await composicionDe(c, l.id);
    partes.push(origenes);
    await mover(c, { tipo: 'MEZCLA', origen: l.id, destino: nuevo.id, origenes });
  }
  await registrar(c, {
    tipo: 'lote.mezclado', entidad: 'lote', entidadId: nuevo.id,
    resumen: `Mezcló ${lotes.map((l) => l.codigo).join(' + ')} en ${nuevo.codigo}`,
    datos: { lotes: lotes.map((l) => ({ codigo: l.codigo, gramos: l.saldoG })), gramos: pesoTotal(mezclar(partes)) },
  });
  return { id: nuevo.id, codigo: nuevo.codigo };
}

export async function secarLote(c: Contexto, id: string, d: z.output<typeof DatosSecado>) {
  const [lote] = await bloquearLotes(c, [id]);
  const r = secar(await composicionDe(c, id), { estado: lote!.estado, humedad: lote!.humedad }, { gramos: aGramos(d.kilos), humedad: d.humedad }, c.politica);
  const nuevo = await abrirLote(c, { variedad: lote!.variedad, estado: 'SECO', destino: lote!.destino, humedad: d.humedad, ubicacion: d.ubicacion });
  await mover(c, { tipo: 'SECADO', origen: id, destino: nuevo.id, origenes: r.composicion });
  await mover(c, { tipo: 'MERMA_SECADO', origen: id, origenes: r.merma });
  await registrar(c, {
    tipo: 'lote.secado', entidad: 'lote', entidadId: nuevo.id,
    resumen: `Secó ${lote!.codigo}: de ${kg(lote!.saldoG)} salieron ${kg(pesoTotal(r.composicion))} en ${nuevo.codigo}`,
    datos: { desde: lote!.codigo, entraron: lote!.saldoG, salieron: pesoTotal(r.composicion), humedad: d.humedad },
  });
  return { id: nuevo.id, codigo: nuevo.codigo };
}

export async function dividirLote(c: Contexto, id: string, d: z.output<typeof DatosDivision>) {
  const [lote] = await bloquearLotes(c, [id]);
  const gramos = aGramos(d.kilos);
  if (gramos === lote!.saldoG) throw new ReglaIncumplida('DIVISION_TOTAL', 'Para dividir, deja algo de cacao en el lote original.');
  const { sale } = extraer(await composicionDe(c, id), gramos);
  const nuevo = await abrirLote(c, { variedad: lote!.variedad, estado: lote!.estado, destino: lote!.destino, humedad: lote!.humedad, ubicacion: d.ubicacion });
  await mover(c, { tipo: 'DIVISION', origen: id, destino: nuevo.id, origenes: sale });
  await registrar(c, { tipo: 'lote.dividido', entidad: 'lote', entidadId: id, resumen: `Separó ${kg(gramos)} de ${lote!.codigo} en ${nuevo.codigo}`, datos: { nuevo: nuevo.codigo, gramos } });
  return { id: nuevo.id, codigo: nuevo.codigo };
}

export async function registrarMerma(c: Contexto, id: string, d: z.output<typeof DatosMerma>) {
  const [lote] = await bloquearLotes(c, [id]);
  const { sale } = extraer(await composicionDe(c, id), aGramos(d.kilos));
  await mover(c, { tipo: 'MERMA', origen: id, origenes: sale, motivo: d.motivo });
  await registrar(c, { tipo: 'lote.merma', entidad: 'lote', entidadId: id, resumen: `Registró una merma de ${kg(pesoTotal(sale))} en ${lote!.codigo}`, datos: d });
}

/** Pasar a un destino que no exige nada siempre se puede; a uno exigente, solo si todas las fincas del lote cumplen lo que pide. */
export async function cambiarDestino(c: Contexto, id: string, d: z.output<typeof DatosDestino>) {
  const [lote] = await bloquearLotes(c, [id]);
  if (lote!.destino === d.destino) throw new ReglaIncumplida('MISMO_DESTINO', 'El lote ya tiene ese destino.');
  if (exigeOrigen(d.destino)) {
    const ids = (await c.sql<{ fincaId: string }[]>`
      select distinct r.finca_id from composicion_lotes x join recepciones r on r.id = x.recepcion_id where x.lote_id = ${id}`).map((f) => f.fincaId);
    const faltan = (await cargarFincas(c, { ids })).filter((f) => !aptaPara(d.destino, f.habilitacion));
    if (faltan.length > 0) {
      throw new ReglaIncumplida('ORIGEN_NO_HABILITADO', `No puede pasar al ${DESTINOS[d.destino].circuito}: falta habilitar ${faltan.map((f) => f.codigo).join(', ')}.`);
    }
  }
  await c.sql`update lotes set destino = ${d.destino} where id = ${id}`;
  await registrar(c, { tipo: 'lote.destino', entidad: 'lote', entidadId: id, resumen: `Pasó ${lote!.codigo} al ${DESTINOS[d.destino].circuito}`, datos: d });
}

export async function medirLote(c: Contexto, id: string, d: z.output<typeof DatosMedicion>) {
  const [lote] = await bloquearLotes(c, [id]);
  if (lote!.estado === 'BABA') throw new ReglaIncumplida('MEDICION_EN_BABA', 'La humedad se mide en cacao seco.');
  await c.sql`update lotes set humedad = ${d.humedad}, ubicacion = ${d.ubicacion} where id = ${id}`;
  await registrar(c, { tipo: 'lote.medido', entidad: 'lote', entidadId: id, resumen: `Midió ${d.humedad} % de humedad en ${lote!.codigo}`, datos: { antes: lote!.humedad, ahora: d.humedad, ubicacion: d.ubicacion } });
}
