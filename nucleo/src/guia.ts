/**
 * Números de guía que se pueden dictar por teléfono: doce caracteres en grupos de cuatro, como 7K3M-9QXP-4WTB.
 * No usan letras que se confunden (I, L, O, U, Z) y el último carácter comprueba a los demás, así que un error
 * al copiar se nota antes de preguntarle al servidor.
 */
const SIMBOLOS = '0123456789ABCDEFGHJKMNPQRSTVWXY';
const BASE = SIMBOLOS.length; // 31, un número primo: detecta cualquier carácter cambiado y cualquier par invertido.
const LARGO = 12;

const comprobador = (cuerpo: string) => SIMBOLOS[[...cuerpo].reduce((s, l, i) => s + SIMBOLOS.indexOf(l) * (i + 1), 0) % BASE]!;

/** `azar(n)` devuelve un entero entre 0 y n - 1. Quien llama decide de dónde sale el azar. */
const letras = (cuantas: number, azar: (n: number) => number) => Array.from({ length: cuantas }, () => SIMBOLOS[azar(BASE)]).join('');
export function nuevaGuia(azar: (n: number) => number): string {
  const cuerpo = letras(LARGO - 1, azar);
  return cuerpo + comprobador(cuerpo);
}
export const nuevoCodigoDeEntrega = (azar: (n: number) => number): string => letras(8, azar);

/** Deja solo los símbolos válidos y corrige las confusiones de siempre: O por 0, I o L por 1, Z por 2. */
export const limpiarCodigo = (texto: string): string =>
  texto.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/[^0-9A-Z]/g, '');

/** Devuelve la guía limpia, o null si está incompleta o mal copiada. */
export function leerGuia(texto: string): string | null {
  const g = limpiarCodigo(texto);
  if (g.length !== LARGO || [...g].some((l) => !SIMBOLOS.includes(l))) return null;
  return comprobador(g.slice(0, -1)) === g.at(-1) ? g : null;
}
export const escribirGuia = (g: string): string => g.match(/.{1,4}/g)?.join('-') ?? g;
