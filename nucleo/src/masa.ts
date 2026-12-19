/**
 * Masa en gramos enteros.
 *
 * Todo el cacao del sistema se cuenta en gramos enteros para que las sumas sean exactas:
 * repartir, mezclar y volver a sumar debe devolver siempre la misma cantidad.
 */
export type Gramos = number;

export const GRAMOS_POR_KILO = 1000;

export const aGramos = (kilos: number): Gramos => Math.round(kilos * GRAMOS_POR_KILO);
export const aKilos = (gramos: Gramos): number => gramos / GRAMOS_POR_KILO;

/**
 * Reparte un total entero en proporción a unos pesos, sin perder ni inventar un gramo.
 * Usa el método de restos mayores: el sobrante va a quienes más cerca quedaron del entero siguiente.
 */
export function repartir(total: Gramos, pesos: readonly number[]): Gramos[] {
  if (!Number.isInteger(total) || total < 0) throw new RangeError('El total debe ser un entero no negativo');
  const suma = pesos.reduce((a, b) => a + b, 0);
  if (suma <= 0) {
    if (total === 0) return pesos.map(() => 0);
    throw new RangeError('No se puede repartir masa sin orígenes');
  }
  const exactos = pesos.map((p) => (total * p) / suma);
  const partes = exactos.map(Math.floor);
  let faltan = total - partes.reduce((a, b) => a + b, 0);
  const orden = exactos
    .map((valor, i) => ({ i, resto: valor - Math.floor(valor) }))
    .sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of orden) {
    if (faltan === 0) break;
    partes[i]! += 1;
    faltan -= 1;
  }
  return partes;
}
