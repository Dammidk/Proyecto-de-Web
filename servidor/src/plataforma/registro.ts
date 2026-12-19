import { createHash } from 'node:crypto';
import { canonico, type VerificacionRegistro } from '@tendal/nucleo';
import type { Contexto } from './base.ts';

export const huellaDe = (contenido: string | Buffer): string => createHash('sha256').update(contenido).digest('hex');
const GENESIS = '0'.repeat(64);

type Fila = {
  secuencia: number; tipo: string; entidad: string; entidadId: string; resumen: string; datos: unknown;
  usuarioId: string; usuario: string; ocurridoEn: string; huellaPrevia: string; huella: string;
};

const sellar = (f: Omit<Fila, 'huella'>) => huellaDe(canonico({
  secuencia: f.secuencia, tipo: f.tipo, entidad: f.entidad, entidadId: f.entidadId, resumen: f.resumen, datos: f.datos,
  usuarioId: f.usuarioId, usuario: f.usuario, ocurridoEn: f.ocurridoEn, huellaPrevia: f.huellaPrevia,
}));

export type Evento = { tipo: string; entidad: string; entidadId: string; resumen: string; datos?: Record<string, unknown> };

/**
 * Agrega un hecho al historial dentro de la misma transacción que lo produce: o quedan los dos, o ninguno.
 * El contador de la organización sirve de turno, así que dos hechos simultáneos nunca comparten eslabón.
 */
export async function registrar(c: Contexto, e: Evento): Promise<void> {
  const [turno] = await c.sql<{ valor: number }[]>`
    insert into contadores (organizacion_id, serie, valor) values (${c.org}, 'registro', 1)
    on conflict (organizacion_id, serie) do update set valor = contadores.valor + 1 returning valor`;
  const secuencia = turno!.valor;
  const [previo] = await c.sql<{ huella: string }[]>`
    select huella from eventos where organizacion_id = ${c.org} and secuencia = ${secuencia - 1}`;
  const fila = {
    secuencia, tipo: e.tipo, entidad: e.entidad, entidadId: e.entidadId, resumen: e.resumen,
    // Pasar por JSON deja los datos tal como los devolverá la base al verificar.
    datos: JSON.parse(JSON.stringify(e.datos ?? {})),
    usuarioId: c.usuario.id, usuario: c.usuario.nombre, ocurridoEn: c.ahora.toISOString(),
    huellaPrevia: previo?.huella ?? GENESIS,
  };
  await c.sql`
    insert into eventos (organizacion_id, secuencia, tipo, entidad, entidad_id, resumen, datos, usuario_id, usuario, ocurrido_en, huella_previa, huella)
    values (${c.org}, ${secuencia}, ${fila.tipo}, ${fila.entidad}, ${fila.entidadId}, ${fila.resumen}, ${c.sql.json(fila.datos)},
      ${fila.usuarioId}, ${fila.usuario}, ${fila.ocurridoEn}, ${fila.huellaPrevia}, ${sellar(fila)})`;
}

/** Recalcula la cadena completa y señala el primer eslabón que no cuadra. */
export async function verificarRegistro(c: Pick<Contexto, 'sql' | 'org'>): Promise<VerificacionRegistro> {
  let previa = GENESIS;
  let esperada = 1;
  const consulta = c.sql<Fila[]>`select * from eventos where organizacion_id = ${c.org} order by secuencia`;
  for await (const filas of consulta.cursor(500)) {
    for (const f of filas) {
      if (f.secuencia !== esperada || f.huellaPrevia !== previa || sellar(f) !== f.huella) {
        return { integro: false, registros: esperada - 1, rotoEn: esperada, huella: null };
      }
      previa = f.huella;
      esperada += 1;
    }
  }
  const [turno] = await c.sql<{ valor: number }[]>`select valor from contadores where organizacion_id = ${c.org} and serie = 'registro'`;
  // Si el contador va más adelante que la cadena, alguien borró registros del final.
  if ((turno?.valor ?? 0) !== esperada - 1) return { integro: false, registros: esperada - 1, rotoEn: esperada, huella: null };
  return { integro: true, registros: esperada - 1, rotoEn: null, huella: esperada > 1 ? previa : null };
}
