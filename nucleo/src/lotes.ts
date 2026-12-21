import { HUMEDAD_MAXIMA } from './calidad.ts';
import { exigeOrigen, type Destino } from './destinos.ts';
import { ReglaIncumplida } from './errores.ts';
import { kg } from './formato.ts';
import { repartir, type Gramos } from './masa.ts';
import type { EstadoGrano, PoliticaCompra } from './precio.ts';

/** Gramos que aporta cada recepción a un lote. Es la respuesta a "¿de quién es este cacao?". */
export type Composicion = ReadonlyMap<string, Gramos>;

export const pesoTotal = (c: Composicion): Gramos => [...c.values()].reduce((a, b) => a + b, 0);

/** Saca una parte del lote. Al ser grano mezclado, cada origen aporta en proporción a su presencia. */
export function extraer(lote: Composicion, gramos: Gramos): { sale: Map<string, Gramos>; queda: Map<string, Gramos> } {
  const total = pesoTotal(lote);
  if (!Number.isInteger(gramos) || gramos <= 0) throw new ReglaIncumplida('PESO_INVALIDO', 'Indica un peso mayor que cero.');
  if (gramos > total) throw new ReglaIncumplida('SALDO_INSUFICIENTE', `El lote tiene ${kg(total)} y se piden ${kg(gramos)}.`);
  const origenes = [...lote.entries()];
  const partes = repartir(gramos, origenes.map(([, g]) => g));
  const sale = new Map<string, Gramos>();
  const queda = new Map<string, Gramos>();
  origenes.forEach(([origen, tenia], i) => {
    const parte = partes[i]!;
    if (parte > 0) sale.set(origen, parte);
    if (tenia - parte > 0) queda.set(origen, tenia - parte);
  });
  return { sale, queda };
}

export function mezclar(lotes: readonly Composicion[]): Map<string, Gramos> {
  const total = new Map<string, Gramos>();
  for (const lote of lotes) for (const [origen, g] of lote) total.set(origen, (total.get(origen) ?? 0) + g);
  return total;
}

/** Pasados estos días en baba, el grano se sobrefermenta. */
export const DIAS_MAXIMOS_EN_BABA = 8;

export type EtapaLote = 'BABA' | 'POR_SECAR' | 'LISTO_UE' | 'LISTO_NACIONAL';
export type SituacionLote = { estado: EstadoGrano; destino: Destino; humedad: number | null; fincasSinHabilitar: number };

/**
 * Un lote de un destino exigente con una finca que ya no cumple lo que ese destino pide queda retenido: no se exporta
 * ni se junta con otros. fincasSinHabilitar cuenta esas fincas.
 */
export const estaRetenido = (l: Pick<SituacionLote, 'destino' | 'fincasSinHabilitar'>) => exigeOrigen(l.destino) && l.fincasSinHabilitar > 0;

export function etapaDeLote(l: SituacionLote): EtapaLote {
  if (l.estado === 'BABA') return 'BABA';
  if (l.humedad === null || l.humedad > HUMEDAD_MAXIMA) return 'POR_SECAR';
  return l.destino === 'UE' && !estaRetenido(l) ? 'LISTO_UE' : 'LISTO_NACIONAL';
}

export type DatosMezcla = SituacionLote & { codigo: string };

/**
 * Comprueba que unos lotes se puedan juntar. El reglamento europeo no acepta el balance de masas
 * con grano no conforme: un solo saco sin origen demostrado deja fuera a toda la mezcla, y eso no se deshace.
 */
export function comprobarMezcla(lotes: readonly DatosMezcla[]): void {
  if (lotes.length < 2) throw new ReglaIncumplida('MEZCLA_INCOMPLETA', 'Elige al menos dos lotes para mezclar.');
  if (new Set(lotes.map((l) => l.estado)).size > 1) {
    throw new ReglaIncumplida('MEZCLA_ESTADOS', 'No se puede mezclar cacao en baba con cacao seco.');
  }
  if (new Set(lotes.map((l) => l.destino)).size > 1) {
    const nacionales = lotes.filter((l) => l.destino === 'NACIONAL').map((l) => l.codigo).join(', ');
    throw new ReglaIncumplida('MEZCLA_DESTINOS',
      `Mezclar con ${nacionales} dejaría todo el cacao fuera de la Unión Europea. Si es lo que quieres, pasa primero los demás lotes a mercado nacional.`);
  }
  const retenidos = lotes.filter(estaRetenido).map((l) => l.codigo);
  if (retenidos.length > 0) {
    throw new ReglaIncumplida('MEZCLA_RETENIDA',
      `${retenidos.join(', ')} tiene cacao de una finca que dejó de estar habilitada. Mezclarlo dejaría también a los demás fuera de la Unión Europea.`);
  }
}

/** Humedad del conjunto, ponderada por peso. Es desconocida si falta en algún lote. */
export function humedadConjunta(lotes: readonly { gramos: Gramos; humedad: number | null }[]): number | null {
  const total = lotes.reduce((s, l) => s + l.gramos, 0);
  if (total === 0 || lotes.some((l) => l.humedad === null)) return null;
  return Number((lotes.reduce((s, l) => s + l.gramos * l.humedad!, 0) / total).toFixed(2));
}

const TOLERANCIA_RESECADO = 0.03;

/**
 * Secar quita agua, nunca agrega cacao. El peso que sale debe ser creíble: en baba, dentro del
 * rendimiento configurado; si ya era seco, cerca de lo que predice la humedad perdida.
 */
export function secar(
  lote: Composicion,
  entrada: { estado: EstadoGrano; humedad: number | null },
  salida: { gramos: Gramos; humedad: number },
  politica: PoliticaCompra,
): { composicion: Map<string, Gramos>; merma: Map<string, Gramos>; rendimiento: number } {
  const total = pesoTotal(lote);
  if (total === 0) throw new ReglaIncumplida('LOTE_AGOTADO', 'El lote ya no tiene cacao.');
  if (salida.gramos >= total) throw new ReglaIncumplida('SECADO_SIN_MERMA', `Entraron ${kg(total)}. Al secar, el peso tiene que bajar.`);
  const rendimiento = salida.gramos / total;
  if (entrada.estado === 'BABA') {
    const { minimo, maximo } = politica.rendimientoSecado;
    if (rendimiento < minimo || rendimiento > maximo) {
      throw new ReglaIncumplida('RENDIMIENTO_NO_CREIBLE',
        `De ${kg(total)} en baba se esperan entre ${kg(Math.round(total * minimo))} y ${kg(Math.round(total * maximo))} secos. Revisa el peso.`);
    }
  } else {
    if (entrada.humedad === null || salida.humedad >= entrada.humedad) {
      throw new ReglaIncumplida('HUMEDAD_NO_BAJA', 'La humedad final debe ser menor que la inicial.');
    }
    const esperado = (total * (100 - entrada.humedad)) / (100 - salida.humedad);
    if (Math.abs(salida.gramos - esperado) / total > TOLERANCIA_RESECADO) {
      throw new ReglaIncumplida('RENDIMIENTO_NO_CREIBLE',
        `Al bajar de ${entrada.humedad} % a ${salida.humedad} % de humedad deberían quedar unos ${kg(Math.round(esperado))}. Revisa el peso o la humedad.`);
    }
  }
  const { sale: composicion, queda: merma } = extraer(lote, salida.gramos);
  return { composicion, merma, rendimiento };
}

export const listoParaEmbarcar = (estado: EstadoGrano, humedad: number | null): boolean =>
  estado === 'SECO' && humedad !== null && humedad <= HUMEDAD_MAXIMA;
