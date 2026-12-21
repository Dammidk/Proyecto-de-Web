import { randomInt } from 'node:crypto';
import { z } from 'zod';
import {
  dinero, kg, aGramos, aptaPara, clasificar, DESTINOS, equivalenteSeco, estaRetenido, evaluarCupo, humedadConjunta, liquidar, METODOS_PAGO, nuevaGuia, puede, ReglaIncumplida, revisarConteo, ROLES,
  type MetodoPago, type Rol,
} from '@tendal/nucleo';
import { hoy, siguienteCodigo, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { contarFincas } from '../bodega/consultas.ts';
import { abrirLote, bloquearLotes, mover } from '../bodega/libro.ts';
import { bloquearFinca } from '../origen/casos.ts';
import { cargarFincas } from '../origen/consultas.ts';
import { preciosVigentes } from './consultas.ts';

const porcentaje = (que: string) => z.number(`Indica ${que}.`).min(0, `Revisa ${que}.`).max(100, `Revisa ${que}.`);
const kilos = (que: string) => z.number(`Indica ${que}.`).nonnegative(`Revisa ${que}.`).max(60_000, `Revisa ${que}: supera las 60 toneladas.`);

const Analisis = z.object({
  humedad: porcentaje('la humedad').max(60, 'Con más de 60 % de humedad el grano es baba, no seco.'),
  fermentados: porcentaje('los granos fermentados'),
  violetas: porcentaje('los granos violetas'),
  pizarrosos: porcentaje('los granos pizarrosos'),
  mohosos: porcentaje('los granos mohosos'),
  defectuosos: porcentaje('los granos defectuosos'),
  materialExtrano: porcentaje('el material extraño').max(30, 'Revisa el material extraño: más de 30 % no es aceptable.'),
  infestado: z.boolean(),
}).superRefine((a, ctx) => {
  const problema = revisarConteo(a);
  if (problema) ctx.addIssue({ code: 'custom', path: ['fermentados'], message: problema });
});

export const DatosRecepcion = z.object({
  /** Lo genera la báscula. Reenviar la misma compra no la duplica. */
  id: z.uuid(),
  fincaId: z.uuid('Elige la finca de donde viene el cacao.'),
  loteId: z.uuid().nullish().transform((v) => v ?? null),
  estadoGrano: z.enum(['BABA', 'SECO']),
  sacos: z.number().int('Los sacos van en números enteros.').min(0).max(2000),
  brutoKg: kilos('el peso bruto').positive('Indica el peso bruto.'),
  taraKg: kilos('la tara'),
  analisis: Analisis.nullish().transform((v) => v ?? null),
  motivoExcesoCupo: z.string().trim().max(500).nullish().transform((v) => v || null),
}).refine((d) => d.taraKg < d.brutoKg, { path: ['taraKg'], error: 'La tara no puede ser igual o mayor que el peso bruto.' })
  .refine((d) => d.estadoGrano === 'BABA' || d.analisis, { path: ['analisis'], error: 'El cacao seco necesita su análisis de calidad.' });

export const DatosPago = z.object({
  metodo: z.enum(Object.keys(METODOS_PAGO) as [MetodoPago, ...MetodoPago[]], 'Elige cómo se pagó.'),
  referencia: z.string().trim().max(80).nullish().transform((v) => v || null),
}).refine((d) => d.metodo === 'EFECTIVO' || d.referencia, { path: ['referencia'], error: 'Escribe el número de la transferencia.' });

export const DatosAnulacion = z.object({ motivo: z.string().trim().min(10, 'Explica por qué se anula (al menos 10 caracteres).').max(500) });

/** Compra de cacao: comprueba el origen, aplica la política de precios y deja la masa en un lote. */
export async function recibir(c: Contexto, d: z.output<typeof DatosRecepcion>): Promise<{ id: string; codigo: string }> {
  const fecha = hoy(c.ahora);
  // Bloquear la finca pone en fila las compras simultáneas: ninguna ve un cupo ya gastado por otra.
  await bloquearFinca(c, d.fincaId);
  const [repetida] = await c.sql<{ id: string; codigo: string; organizacionId: string }[]>`select id, codigo, organizacion_id from recepciones where id = ${d.id}`;
  if (repetida) {
    if (repetida.organizacionId !== c.org) throw noExiste('esa compra');
    return { id: repetida.id, codigo: repetida.codigo };
  }
  const [finca] = await cargarFincas(c, { ids: [d.fincaId] });
  const habilitada = finca!.habilitacion.estado === 'HABILITADA';
  const brutoGramos = aGramos(d.brutoKg);
  const taraGramos = aGramos(d.taraKg);
  const netoGramos = brutoGramos - taraGramos;

  const seco = equivalenteSeco(d.estadoGrano, netoGramos, c.politica);
  const cupo = evaluarCupo(finca!.cupo.entregado + seco, finca!.cupo.gramos);
  if (cupo.nivel === 'EXCEDIDO') {
    if (!puede(c.usuario.rol, 'acopio.exceder-cupo')) {
      throw new ReglaIncumplida('CUPO_EXCEDIDO', `Con esta entrega, ${finca!.codigo} supera lo que puede producir en la campaña. Solo gerencia puede autorizarla.`, { uso: cupo.uso, puedeAutorizar: false });
    }
    if ((d.motivoExcesoCupo?.length ?? 0) < 10) {
      throw new ReglaIncumplida('CUPO_EXCEDIDO', `Con esta entrega, ${finca!.codigo} supera lo que puede producir en la campaña. Explica por qué la autorizas.`, { uso: cupo.uso, puedeAutorizar: true });
    }
  }

  const precio = (await preciosVigentes(c, fecha)).find((p) => p.variedad === finca!.variedad && p.estado === d.estadoGrano);
  if (!precio) throw new ReglaIncumplida('SIN_PRECIO', 'No hay un precio vigente para esta variedad. Gerencia lo define en Ajustes.');
  const analisis = d.estadoGrano === 'SECO' ? d.analisis : null;
  const grado = analisis ? clasificar(analisis).grado : undefined;
  const l = liquidar({
    estado: d.estadoGrano, brutoGramos, taraGramos, humedad: analisis?.humedad ?? null, materialExtrano: analisis?.materialExtrano ?? null,
    grado, origenVerificado: habilitada, precioBaseCentavos: precio.centavosQuintal,
  }, c.politica);

  const humedad = analisis?.humedad ?? null;
  let lote;
  if (d.loteId) {
    [lote] = await bloquearLotes(c, [d.loteId]);
    if (lote!.estado !== d.estadoGrano) throw new ReglaIncumplida('LOTE_OTRO_ESTADO', `El lote ${lote!.codigo} es de cacao ${lote!.estado === 'BABA' ? 'en baba' : 'seco'}.`);
    if (lote!.variedad !== 'MIXTO' && lote!.variedad !== finca!.variedad) throw new ReglaIncumplida('LOTE_OTRA_VARIEDAD', `El lote ${lote!.codigo} es de otra variedad.`);
    if (!aptaPara(lote!.destino, finca!.habilitacion)) {
      throw new ReglaIncumplida('ORIGEN_NO_HABILITADO', `${finca!.codigo} todavía no está habilitada. Ponerla en ${lote!.codigo} dejaría todo ese lote fuera del ${DESTINOS[lote!.destino].circuito}.`);
    }
    if (estaRetenido({ ...lote!, ...(await contarFincas(c, [lote!.id]))(lote!.id, lote!.destino) })) {
      throw new ReglaIncumplida('LOTE_RETENIDO', `${lote!.codigo} está retenido: una de sus fincas dejó de estar habilitada. Pon este cacao en otro lote.`);
    }
  } else {
    lote = await abrirLote(c, { variedad: finca!.variedad, estado: d.estadoGrano, destino: habilitada ? 'UE' : 'NACIONAL', humedad });
  }

  const codigo = await siguienteCodigo(c, 'R');
  await c.sql`insert into recepciones ${c.sql({
    id: d.id, organizacionId: c.org, codigo, fincaId: d.fincaId, loteId: lote!.id, fecha, estadoGrano: d.estadoGrano, sacos: d.sacos,
    brutoG: brutoGramos, taraG: taraGramos, netoG: netoGramos, equivalenteSecoG: seco,
    analisis: analisis ? c.sql.json(analisis) : null, grado: grado ?? null, origenVerificado: habilitada,
    precioBaseCentavos: precio.centavosQuintal, ajusteGradoCentavos: l.ajusteGradoCentavos, premioOrigenCentavos: l.premioOrigenCentavos,
    precioFinalCentavos: l.precioFinalCentavos, descuentoHumedadG: l.descuentoHumedadGramos, descuentoMaterialG: l.descuentoMaterialGramos,
    pagadoG: l.pagadoGramos, totalCentavos: l.totalCentavos,
    motivoExcesoCupo: cupo.nivel === 'EXCEDIDO' ? d.motivoExcesoCupo : null,
    recibo: nuevaGuia(randomInt), usuarioId: c.usuario.id, creadaEn: c.ahora,
  })}`;
  await mover(c, { tipo: 'RECEPCION', destino: lote!.id, origenes: new Map([[d.id, netoGramos]]) });
  if (d.loteId) {
    const nueva = humedadConjunta([{ gramos: lote!.saldoG, humedad: lote!.humedad }, { gramos: netoGramos, humedad }]);
    await c.sql`update lotes set humedad = ${lote!.saldoG === 0 ? humedad : nueva} where id = ${lote!.id}`;
  }
  await registrar(c, {
    tipo: 'compra.recibida', entidad: 'recepcion', entidadId: d.id,
    resumen: `Compró ${kg(netoGramos)} a ${finca!.productor.nombre} (${codigo}, lote ${lote!.codigo})`,
    datos: { finca: finca!.codigo, netoGramos, pagadoGramos: l.pagadoGramos, totalCentavos: l.totalCentavos, grado: grado ?? null, origenVerificado: habilitada, excesoCupo: cupo.nivel === 'EXCEDIDO' ? d.motivoExcesoCupo : null },
  });
  return { id: d.id, codigo };
}

async function bloquearCompra(c: Contexto, id: string) {
  const [r] = await c.sql<{ codigo: string; estadoPago: string; loteId: string; netoG: number; totalCentavos: number; usuarioId: string }[]>`
    select codigo, estado_pago, lote_id, neto_g, total_centavos, usuario_id from recepciones where id = ${id} and organizacion_id = ${c.org} for update`;
  if (!r) throw noExiste('esa compra');
  if (r.estadoPago === 'ANULADA') throw new ReglaIncumplida('COMPRA_ANULADA', `La compra ${r.codigo} está anulada.`);
  if (r.estadoPago === 'PAGADA') throw new ReglaIncumplida('COMPRA_PAGADA', `La compra ${r.codigo} ya está pagada.`);
  return r;
}

/** En una organización de una sola persona la regla no se puede cumplir, y exigirla la dejaría sin poder pagar. */
async function hayQuienPague(c: Contexto): Promise<boolean> {
  const pagadores = (Object.keys(ROLES) as Rol[]).filter((rol) => puede(rol, 'acopio.pagar'));
  const [otra] = await c.sql`select 1 from usuarios where organizacion_id = ${c.org} and id <> ${c.usuario.id} and activo and rol in ${c.sql(pagadores)} limit 1`;
  return otra !== undefined;
}

export async function pagar(c: Contexto, id: string, d: z.output<typeof DatosPago>) {
  const r = await bloquearCompra(c, id);
  if (r.usuarioId === c.usuario.id && (await hayQuienPague(c))) {
    throw new ReglaIncumplida('MISMA_PERSONA', `Tú registraste la compra ${r.codigo}. El pago lo tiene que registrar otra persona.`);
  }
  await c.sql`
    update recepciones set estado_pago = 'PAGADA', metodo_pago = ${d.metodo}, referencia_pago = ${d.referencia}, pagada_en = ${c.ahora}, pagada_por = ${c.usuario.id}
    where id = ${id}`;
  await registrar(c, { tipo: 'compra.pagada', entidad: 'recepcion', entidadId: id, resumen: `Pagó la compra ${r.codigo} por ${dinero(r.totalCentavos)}`, datos: d });
}

/** Solo se anula una compra cuyo cacao sigue intacto en el lote donde entró. */
export async function anular(c: Contexto, id: string, d: z.output<typeof DatosAnulacion>) {
  const r = await bloquearCompra(c, id);
  const [lote] = await bloquearLotes(c, [r.loteId]);
  const [queda] = await c.sql<{ gramos: number }[]>`select gramos from composicion_lotes where lote_id = ${r.loteId} and recepcion_id = ${id}`;
  if (queda?.gramos !== r.netoG) {
    throw new ReglaIncumplida('CACAO_YA_MOVIDO', `Parte del cacao de ${r.codigo} ya salió del lote ${lote!.codigo}. No se puede anular.`);
  }
  await mover(c, { tipo: 'ANULACION', origen: r.loteId, origenes: new Map([[id, r.netoG]]), motivo: d.motivo });
  // Sin este grano la humedad promedio deja de ser cierta: hay que volver a medirla.
  await c.sql`update lotes set humedad = null where id = ${r.loteId} and estado = 'SECO'`;
  await c.sql`update recepciones set estado_pago = 'ANULADA', motivo_anulacion = ${d.motivo} where id = ${id}`;
  await registrar(c, { tipo: 'compra.anulada', entidad: 'recepcion', entidadId: id, resumen: `Anuló la compra ${r.codigo}`, datos: d });
}
