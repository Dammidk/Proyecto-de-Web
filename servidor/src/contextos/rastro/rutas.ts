import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DESTINOS, exigeOrigen, masa, type Destino, type NodoRastro, type Rastro } from '@tendal/nucleo';
import type { Base, Contexto } from '../../plataforma/base.ts';
import { enrutador, ErrorHttp } from '../../plataforma/http.ts';
import { cargarFincas } from '../origen/consultas.ts';

type Raiz = { id: string; tipo: 'finca' | 'lote' | 'embarque'; recepciones: string[] };

/** Identifica el código y reúne las compras cuyo cacao hay que seguir. */
async function ubicar(c: Contexto, codigo: string): Promise<Raiz> {
  const { sql, org } = c;
  const ids = (filas: readonly { id: string }[]) => filas.map((f) => f.id);
  const serie = codigo[0];
  if (serie === 'F') {
    const [f] = await sql<{ id: string }[]>`select id from fincas where organizacion_id = ${org} and codigo = ${codigo}`;
    if (f) return { id: f.id, tipo: 'finca', recepciones: ids(await sql<{ id: string }[]>`select id from recepciones where finca_id = ${f.id} and estado_pago <> 'ANULADA'`) };
  } else if (serie === 'R') {
    const [r] = await sql<{ id: string; fincaId: string }[]>`select id, finca_id from recepciones where organizacion_id = ${org} and codigo = ${codigo} and estado_pago <> 'ANULADA'`;
    if (r) return { id: r.fincaId, tipo: 'finca', recepciones: [r.id] };
  } else if (serie === 'L') {
    const [l] = await sql<{ id: string }[]>`select id from lotes where organizacion_id = ${org} and codigo = ${codigo}`;
    if (l) return { id: l.id, tipo: 'lote', recepciones: ids(await sql<{ id: string }[]>`
      select distinct r.id from movimientos m join movimiento_origenes o on o.movimiento_id = m.id join recepciones r on r.id = o.recepcion_id
      where m.lote_destino = ${l.id} and r.estado_pago <> 'ANULADA'`) };
  } else if (serie === 'E') {
    const [e] = await sql<{ id: string }[]>`select id from embarques where organizacion_id = ${org} and codigo = ${codigo}`;
    if (e) return { id: e.id, tipo: 'embarque', recepciones: ids(await sql<{ id: string }[]>`select distinct recepcion_id as id from composicion_embarques where embarque_id = ${e.id}`) };
  }
  throw new ErrorHttp(404, 'CODIGO_DESCONOCIDO', `No hay nada con el código ${codigo}. Prueba con uno como F-0001, L-0001, R-0001 o E-0001.`);
}

/** Sigue el cacao en ambos sentidos y devuelve solo el camino que pasa por la raíz. */
export async function seguirRastro(c: Contexto, codigo: string): Promise<Rastro> {
  const raiz = await ubicar(c, codigo);
  type Enlace = { de: string; a: string; gramos: number };
  const tramos = raiz.recepciones.length === 0 ? [] : await c.sql<Enlace[]>`
    select de, a, sum(gramos)::bigint as gramos from (
      select case when m.tipo = 'RECEPCION' then r.finca_id when m.tipo = 'RETIRO_EMBARQUE' then m.lote_destino else m.lote_origen end as de,
        case when m.embarque_id is not null then m.embarque_id else m.lote_destino end as a,
        case when m.tipo = 'RETIRO_EMBARQUE' then -o.gramos else o.gramos end as gramos
      from movimiento_origenes o join movimientos m on m.id = o.movimiento_id join recepciones r on r.id = o.recepcion_id
      where o.recepcion_id in ${c.sql(raiz.recepciones)} and m.tipo not in ('ANULACION', 'MERMA', 'MERMA_SECADO')
    ) t group by de, a having sum(gramos) > 0`;

  const alcanzar = (sentido: (e: Enlace) => [string, string]) => {
    const vistos = new Set([raiz.id]);
    for (const actual of vistos) for (const e of tramos) {
      const [desde, hacia] = sentido(e);
      if (desde === actual) vistos.add(hacia);
    }
    return vistos;
  };
  const visibles = new Set([...alcanzar((e) => [e.de, e.a]), ...alcanzar((e) => [e.a, e.de])]);
  const enlaces = tramos.filter((e) => visibles.has(e.de) && visibles.has(e.a));

  // Cada nodo va una columna después del más lejano de los que lo alimentan.
  const nivel = new Map<string, number>([...visibles].map((id) => [id, 0]));
  for (let cambio = true, vueltas = 0; cambio && vueltas <= visibles.size; vueltas++) {
    cambio = false;
    for (const e of enlaces) {
      const minimo = nivel.get(e.de)! + 1;
      if (nivel.get(e.a)! < minimo) { nivel.set(e.a, minimo); cambio = true; }
    }
  }
  return { raiz: raiz.id, enlaces, nodos: await describir(c, [...visibles], nivel, enlaces) };
}

async function describir(c: Contexto, ids: string[], nivel: Map<string, number>, enlaces: Rastro['enlaces']): Promise<NodoRastro[]> {
  const paso = (id: string) => {
    const suma = (lista: Rastro['enlaces']) => lista.reduce((s, e) => s + e.gramos, 0);
    return Math.max(suma(enlaces.filter((e) => e.a === id)), suma(enlaces.filter((e) => e.de === id)));
  };
  const fincas = await cargarFincas(c, { ids });
  const alertas = new Map(fincas.filter((f) => f.habilitacion.estado !== 'HABILITADA').map((f) => [f.id, f.habilitacion.motivos[0]!.mensaje]));
  const lotes = await c.sql<{ id: string; codigo: string; estado: string; destino: Destino; saldoG: number }[]>`
    select id, codigo, estado, destino, saldo_g from lotes where organizacion_id = ${c.org} and id in ${c.sql(ids)}`;
  const embarques = await c.sql<{ id: string; codigo: string; estado: string; destino: Destino; comprador: string | null }[]>`
    select id, codigo, estado, destino, comprador from embarques where organizacion_id = ${c.org} and id in ${c.sql(ids)}`;

  // Una finca no habilitada contamina todo lo que toca aguas abajo dentro de un circuito que exige origen.
  const tocados = new Set(alertas.keys());
  for (const actual of tocados) for (const e of enlaces) if (e.de === actual) tocados.add(e.a);
  const contagio = (id: string, destino: Destino) => (exigeOrigen(destino) && tocados.has(id) ? 'Contiene cacao de una finca que no está habilitada.' : null);

  return [
    ...fincas.map((f): NodoRastro => ({ id: f.id, tipo: 'finca', codigo: f.codigo, nombre: f.nombre, detalle: f.productor.nombre, gramos: paso(f.id), alerta: alertas.get(f.id) ?? null, nivel: nivel.get(f.id)! })),
    ...lotes.map((l): NodoRastro => ({
      id: l.id, tipo: 'lote', codigo: l.codigo, nombre: l.estado === 'BABA' ? 'Cacao en baba' : 'Cacao seco',
      detalle: l.saldoG > 0 ? `${masa(l.saldoG)} en bodega` : 'Ya salió todo',
      gramos: paso(l.id), alerta: contagio(l.id, l.destino), nivel: nivel.get(l.id)!,
    })),
    ...embarques.map((e): NodoRastro => ({
      id: e.id, tipo: 'embarque', codigo: e.codigo, nombre: e.comprador ?? 'Sin comprador', detalle: DESTINOS[e.destino].nombre,
      gramos: paso(e.id), alerta: contagio(e.id, e.destino), nivel: nivel.get(e.id)!,
    })),
  ];
}

export function rutasRastro(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);
  const Consulta = z.object({ codigo: z.string().trim().toUpperCase().regex(/^[FRLE]-?\d{1,7}$/, 'Escribe un código como F-0001, L-0001, R-0001 o E-0001.')
    .transform((v) => `${v[0]}-${v.replace(/\D/g, '').padStart(4, '0')}`) });
  ruta('GET', '/api/rastro', { accion: 'CUALQUIERA', consulta: Consulta, limite: 'pesadas' }, (c, { consulta }) => seguirRastro(c, consulta.codigo));
}
