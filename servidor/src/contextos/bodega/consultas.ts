import { aptaPara, type Destino, type LoteDetalle, type LoteResumen, type MovimientoLote, type OrigenDeLote } from '@tendal/nucleo';
import type { Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { cargarFincas } from '../origen/consultas.ts';

type FilaLote = Omit<LoteResumen, 'saldoGramos' | 'fincas' | 'fincasSinHabilitar'> & { saldoG: number };

/** Lotes con cacao, más los agotados si se piden. La aptitud sale de sus fincas actuales, no de una marca guardada. */
export async function cargarLotes(c: Contexto, filtro: { id?: string; agotados?: boolean } = {}): Promise<LoteResumen[]> {
  const filas = await c.sql<FilaLote[]>`
    select id, codigo, variedad, estado, destino, saldo_g, humedad, ubicacion, creado_en from lotes
    where organizacion_id = ${c.org}
      ${filtro.id ? c.sql`and id = ${filtro.id}` : filtro.agotados ? c.sql`` : c.sql`and saldo_g > 0`}
    order by creado_en desc, codigo desc ${filtro.agotados ? c.sql`limit 500` : c.sql``}`;
  if (filas.length === 0) return [];
  const cuentas = await contarFincas(c, filas.map((f) => f.id));
  return filas.map(({ saldoG, ...f }) => ({ ...f, saldoGramos: saldoG, ...cuentas(f.id, f.destino) }));
}

/** Cuántas fincas aportan a cada lote y cuántas de ellas no cumplen hoy lo que exige el destino del lote. */
export async function contarFincas(c: Contexto, lotes: readonly string[]) {
  const pares = lotes.length === 0 ? [] : await c.sql<{ loteId: string; fincaId: string }[]>`
    select distinct x.lote_id, r.finca_id from composicion_lotes x join recepciones r on r.id = x.recepcion_id where x.lote_id in ${c.sql([...lotes])}`;
  const fincas = await cargarFincas(c, { ids: [...new Set(pares.map((f) => f.fincaId))] });
  const habilitacion = new Map(fincas.map((f) => [f.id, f.habilitacion]));
  const porLote = Map.groupBy(pares, (p) => p.loteId);
  return (loteId: string, destino: Destino) => {
    const suyas = porLote.get(loteId) ?? [];
    return { fincas: suyas.length, fincasSinHabilitar: suyas.filter((x) => !aptaPara(destino, habilitacion.get(x.fincaId)!)).length };
  };
}

/** De qué fincas viene una cantidad de cacao, de mayor a menor aporte. */
export async function agruparPorFinca(c: Contexto, partes: readonly { fincaId: string; gramos: number }[]) {
  const total = new Map<string, number>();
  for (const p of partes) total.set(p.fincaId, (total.get(p.fincaId) ?? 0) + p.gramos);
  const fincas = await cargarFincas(c, { ids: [...total.keys()] });
  return fincas
    .map((finca) => ({ finca, gramos: total.get(finca.id)! }))
    .sort((a, b) => b.gramos - a.gramos);
}

export async function detalleLote(c: Contexto, id: string): Promise<LoteDetalle> {
  const [lote] = await cargarLotes(c, { id });
  if (!lote) throw noExiste('ese lote');
  const partes = await c.sql<{ fincaId: string; gramos: number }[]>`
    select r.finca_id, x.gramos from composicion_lotes x join recepciones r on r.id = x.recepcion_id where x.lote_id = ${id}`;
  const origenes: OrigenDeLote[] = (await agruparPorFinca(c, partes)).map(({ finca, gramos }) => ({
    finca: { id: finca.id, codigo: finca.codigo, nombre: finca.nombre }, productor: finca.productor.nombre, gramos, estado: finca.habilitacion.estado,
  }));
  const movimientos = await c.sql<(Omit<MovimientoLote, 'otro'> & { loteId: string | null; lote: string | null; embarqueId: string | null; embarque: string | null; recepcionId: string | null; recepcion: string | null })[]>`
    select m.id, m.tipo, m.gramos, m.lote_destino = ${id} as entra, m.motivo, u.nombre as usuario, m.creado_en,
      l.id as lote_id, l.codigo as lote, e.id as embarque_id, e.codigo as embarque, r.id as recepcion_id, r.codigo as recepcion
    from movimientos m join usuarios u on u.id = m.usuario_id
      left join embarques e on e.id = m.embarque_id
      left join lotes l on l.id = case when m.lote_destino = ${id} then m.lote_origen else m.lote_destino end
      left join movimiento_origenes o on o.movimiento_id = m.id and m.tipo in ('RECEPCION', 'ANULACION')
      left join recepciones r on r.id = o.recepcion_id
    where m.organizacion_id = ${c.org} and ${id} in (m.lote_origen, m.lote_destino) order by m.orden desc`;
  return {
    ...lote, origenes,
    movimientos: movimientos.map(({ loteId, lote: codigoLote, embarqueId, embarque, recepcionId, recepcion, ...m }) => ({
      ...m, entra: m.entra ?? false,
      otro: embarqueId ? { tipo: 'embarque', id: embarqueId, codigo: embarque! }
        : recepcionId ? { tipo: 'recepcion', id: recepcionId, codigo: recepcion! }
          : loteId ? { tipo: 'lote', id: loteId, codigo: codigoLote! } : null,
    })),
  };
}
