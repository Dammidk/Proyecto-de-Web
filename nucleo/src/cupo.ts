import { GRAMOS_POR_KILO, type Gramos } from './masa.ts';
import type { EstadoGrano, PoliticaCompra } from './precio.ts';

export type Variedad = 'NACIONAL' | 'CCN51' | 'MIXTO';

/** El año cacaotero va del 1 de octubre al 30 de septiembre. Se nombra por sus dos años: 2026-2027. */
export function campanaDe(fecha: string): { nombre: string; desde: string; hasta: string } {
  const anio = Number(fecha.slice(0, 4));
  const inicio = Number(fecha.slice(5, 7)) >= 10 ? anio : anio - 1;
  return { nombre: `${inicio}-${inicio + 1}`, desde: `${inicio}-10-01`, hasta: `${inicio + 1}-09-30` };
}

export const equivalenteSeco = (estado: EstadoGrano, gramos: Gramos, politica: PoliticaCompra): Gramos =>
  estado === 'BABA' ? Math.round(gramos * politica.factorBabaSeco) : gramos;

/** Lo máximo que una finca puede entregar de forma creíble en una campaña, en grano seco. */
export const cupoDeFinca = (hectareas: number, variedad: Variedad, politica: PoliticaCompra): Gramos =>
  Math.round(hectareas * politica.cupoKilosPorHectarea[variedad] * GRAMOS_POR_KILO);

export type NivelCupo = 'HOLGADO' | 'CERCA' | 'EXCEDIDO';
export const AVISO_DE_CUPO = 0.8;

/** Más cacao del que la finca puede producir es la señal clásica de grano ajeno con papeles prestados. */
export function evaluarCupo(entregado: Gramos, cupo: Gramos): { nivel: NivelCupo; uso: number; disponible: Gramos } {
  const uso = cupo > 0 ? entregado / cupo : entregado > 0 ? Number.MAX_SAFE_INTEGER : 0;
  return {
    uso,
    disponible: Math.max(0, cupo - entregado),
    nivel: uso > 1 ? 'EXCEDIDO' : uso >= AVISO_DE_CUPO ? 'CERCA' : 'HOLGADO',
  };
}
