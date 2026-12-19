import type { Gramos } from './masa.ts';

/** Cómo se escriben las cantidades en español del Ecuador, igual en pantalla, en el historial y en los mensajes. */
const numeroDe = (minimo: number, maximo = minimo) => new Intl.NumberFormat('es-EC', { minimumFractionDigits: minimo, maximumFractionDigits: maximo });
const uno = numeroDe(1), dos = numeroDe(2), entero = numeroDe(0), hasta2 = numeroDe(0, 2);

export const kg = (g: Gramos) => `${uno.format(g / 1000)} kg`;
export const toneladas = (g: Gramos) => `${uno.format(g / 1_000_000)} t`;
/** Toneladas para cantidades grandes y kilos para las pequeñas. */
export const masa = (g: Gramos) => (g >= 1_000_000 ? toneladas(g) : `${entero.format(g / 1000)} kg`);
export const dinero = (centavos: number) => `${centavos < 0 ? '-' : ''}$${dos.format(Math.abs(centavos) / 100)}`;
export const decimal = (n: number) => hasta2.format(n);
export const cifra = (n: number) => entero.format(n);
export const hectareas = (n: number) => `${dos.format(n)} ha`;
export const porciento = (fraccion: number) => `${entero.format(fraccion * 100)} %`;
