import { ReglaIncumplida } from './errores.ts';
import type { Destino } from './destinos.ts';
import type { Gramos } from './masa.ts';

/** Lo que pasa con un embarque desde que sale de la bodega hasta que el comprador lo recibe. */
export const ETAPAS_VIAJE = {
  SALIDA: 'Salió de la bodega',
  PUERTO: 'Llegó al puerto de salida',
  ZARPE: 'Zarpó',
  ARRIBO: 'Llegó al puerto de destino',
  ENTREGA: 'Entregado al comprador',
  NOVEDAD: 'Novedad',
} as const;
export type EtapaViaje = keyof typeof ETAPAS_VIAJE;
export type EtapaRuta = Exclude<EtapaViaje, 'NOVEDAD'>;

const RUTAS: Record<Destino, readonly EtapaRuta[]> = {
  UE: ['SALIDA', 'PUERTO', 'ZARPE', 'ARRIBO', 'ENTREGA'],
  NACIONAL: ['SALIDA', 'ENTREGA'],
};
export const etapasDe = (destino: Destino): readonly EtapaRuta[] => RUTAS[destino];

type HitoMinimo = { etapa: EtapaViaje; ocurridoEn: string };
const ultimaDe = (hitos: readonly HitoMinimo[]) => hitos.reduce<HitoMinimo | null>((a, h) => (!a || h.ocurridoEn >= a.ocurridoEn ? h : a), null);

/** Hasta dónde llegó. Las novedades no mueven la carga. */
export function etapaAlcanzada(destino: Destino, hitos: readonly HitoMinimo[]): EtapaRuta | null {
  return etapasDe(destino).filter((e) => hitos.some((h) => h.etapa === e)).at(-1) ?? null;
}
/** Etapas que todavía se pueden reportar. Se puede saltar una que nadie avisó, pero nunca retroceder. La entrega se registra aparte. */
export function etapasPosibles(destino: Destino, hitos: readonly HitoMinimo[]): EtapaRuta[] {
  const ruta = etapasDe(destino);
  const actual = etapaAlcanzada(destino, hitos);
  return actual === null || actual === 'ENTREGA' ? [] : ruta.slice(ruta.indexOf(actual) + 1).filter((e) => e !== 'ENTREGA');
}

export function revisarHito(d: { destino: Destino; hitos: readonly HitoMinimo[]; etapa: EtapaViaje; ocurridoEn: Date; ahora: Date }): void {
  const actual = etapaAlcanzada(d.destino, d.hitos);
  if (actual === null) throw new ReglaIncumplida('SIN_DESPACHAR', 'El embarque todavía no ha salido de la bodega.');
  if (actual === 'ENTREGA') throw new ReglaIncumplida('YA_ENTREGADO', 'El embarque ya fue entregado: el viaje terminó.');
  if (d.etapa !== 'NOVEDAD' && d.etapa !== 'ENTREGA' && !etapasPosibles(d.destino, d.hitos).includes(d.etapa)) {
    throw new ReglaIncumplida('ETAPA_FUERA_DE_ORDEN', `Esa etapa no puede ir después de "${ETAPAS_VIAJE[actual].toLowerCase()}".`);
  }
  if (d.ocurridoEn > d.ahora) throw new ReglaIncumplida('FECHA_FUTURA', 'Se reporta lo que ya pasó. Revisa la fecha.');
  const ultima = ultimaDe(d.hitos)!;
  if (d.ocurridoEn < new Date(ultima.ocurridoEn)) throw new ReglaIncumplida('FECHA_ANTERIOR', `No puede ser antes de "${ETAPAS_VIAJE[ultima.etapa].toLowerCase()}".`);
}

/** Un cacao seco puede ganar o perder algo de humedad en el mar. Más que eso necesita explicación. */
export const TOLERANCIA_ENTREGA = 0.01;
export function revisarEntrega(enviado: Gramos, recibido: Gramos, observacion: string | null): { diferencia: number } {
  const diferencia = recibido / enviado - 1;
  if (Math.abs(diferencia) > TOLERANCIA_ENTREGA && !observacion) {
    throw new ReglaIncumplida('DIFERENCIA_SIN_EXPLICAR', 'El peso recibido difiere más de 1 % del enviado. Explica la diferencia.', { campos: { observacion: 'Explica la diferencia de peso.' } });
  }
  return { diferencia };
}

/** De Ecuador a Europa, unas tres semanas. Solo orienta: nadie sigue al buque por satélite. */
export const DIAS_EN_EL_MAR = 21;
const DIA = 86_400_000;
/** Qué parte de la ruta marítima lleva, entre 0 y 1. Sin noticia del arribo nunca se da por llegado. */
export function avanceEnElMar(hitos: readonly HitoMinimo[], ahora: Date): number {
  if (hitos.some((h) => h.etapa === 'ARRIBO' || h.etapa === 'ENTREGA')) return 1;
  const zarpe = hitos.find((h) => h.etapa === 'ZARPE');
  return zarpe ? Math.min(0.95, Math.max(0, (ahora.getTime() - Date.parse(zarpe.ocurridoEn)) / DIA / DIAS_EN_EL_MAR)) : 0;
}
/** Fecha aproximada de llegada al puerto de destino, o null si no ha zarpado o ya llegó. */
export function llegadaEstimada(hitos: readonly HitoMinimo[]): string | null {
  const zarpe = hitos.find((h) => h.etapa === 'ZARPE');
  if (!zarpe || hitos.some((h) => h.etapa === 'ARRIBO' || h.etapa === 'ENTREGA')) return null;
  return new Date(Date.parse(zarpe.ocurridoEn) + DIAS_EN_EL_MAR * DIA).toISOString();
}

/** Días sin saber nada de un embarque que sigue en camino: lo que dura el cruce y un margen. */
export const DIAS_SIN_NOTICIAS = DIAS_EN_EL_MAR + 4;
