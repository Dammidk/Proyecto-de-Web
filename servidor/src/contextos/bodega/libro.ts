import { pesoTotal, type Composicion, type Destino, type EstadoGrano, type TipoMovimiento, type Variedad } from '@tendal/nucleo';
import { siguienteCodigo, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';

export type FilaLote = {
  id: string; codigo: string; variedad: Variedad; estado: EstadoGrano; destino: Destino; saldoG: number; humedad: number | null; ubicacion: string | null;
};

/** Bloquea los lotes siempre en el mismo orden, para que dos operaciones cruzadas no se esperen entre sí. */
export async function bloquearLotes(c: Contexto, ids: readonly string[]): Promise<FilaLote[]> {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return [];
  const filas = await c.sql<FilaLote[]>`
    select id, codigo, variedad, estado, destino, saldo_g, humedad, ubicacion from lotes
    where organizacion_id = ${c.org} and id in ${c.sql(unicos)} order by id for update`;
  if (filas.length !== unicos.length) throw noExiste('ese lote');
  return unicos.map((id) => filas.find((f) => f.id === id)!);
}

export async function abrirLote(
  c: Contexto, d: { variedad: Variedad; estado: EstadoGrano; destino: Destino; humedad: number | null; ubicacion?: string | null },
): Promise<FilaLote> {
  const codigo = await siguienteCodigo(c, 'L');
  const [f] = await c.sql<FilaLote[]>`
    insert into lotes ${c.sql({ ubicacion: null, ...d, codigo, organizacionId: c.org, creadoEn: c.ahora })}
    returning id, codigo, variedad, estado, destino, saldo_g, humedad, ubicacion`;
  return f!;
}

export async function composicionDe(c: Contexto, loteId: string): Promise<Map<string, number>> {
  const filas = await c.sql<{ recepcionId: string; gramos: number }[]>`
    select recepcion_id, gramos from composicion_lotes where lote_id = ${loteId} order by recepcion_id`;
  return new Map(filas.map((f) => [f.recepcionId, f.gramos]));
}

/**
 * Única puerta por la que la masa cambia de lugar. Escribe el movimiento con el detalle de sus orígenes
 * y ajusta los saldos. Al confirmar, la base comprueba que el saldo de cada lote coincida con su libro.
 */
export async function mover(c: Contexto, m: {
  tipo: TipoMovimiento; origen?: string; destino?: string; embarque?: string; origenes: Composicion; motivo?: string | null;
}): Promise<void> {
  const gramos = pesoTotal(m.origenes);
  if (gramos === 0) return;
  const [fila] = await c.sql<{ id: string }[]>`
    insert into movimientos (organizacion_id, tipo, lote_origen, lote_destino, embarque_id, gramos, motivo, usuario_id, creado_en)
    values (${c.org}, ${m.tipo}, ${m.origen ?? null}, ${m.destino ?? null}, ${m.embarque ?? null}, ${gramos}, ${m.motivo ?? null}, ${c.usuario.id}, ${c.ahora})
    returning id`;
  const detalle = [...m.origenes].map(([recepcionId, g]) => ({ movimientoId: fila!.id, recepcionId, gramos: g }));
  await c.sql`insert into movimiento_origenes ${c.sql(detalle)}`;
  if (m.origen) await c.sql`update lotes set saldo_g = saldo_g - ${gramos} where id = ${m.origen}`;
  if (m.destino) await c.sql`update lotes set saldo_g = saldo_g + ${gramos} where id = ${m.destino}`;
}
