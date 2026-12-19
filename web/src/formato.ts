import { cifra } from '@tendal/nucleo';
export { cifra, decimal, dinero, hectareas, kg, masa, porciento, toneladas } from '@tendal/nucleo';

const ZONA = 'America/Guayaquil';
/** Las fechas sin hora se leen a mediodía para que ninguna zona horaria las cambie de día. */
const leer = (texto: string) => new Date(texto.length === 10 ? `${texto}T12:00:00-05:00` : texto);
const formatoFecha = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-EC', { timeZone: ZONA, ...opciones });
const larga = formatoFecha({ day: 'numeric', month: 'short', year: 'numeric' });
const corta = formatoFecha({ day: 'numeric', month: 'short' });
const conHora = formatoFecha({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const isoLocal = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA });
export const fecha = (t: string) => larga.format(leer(t));
export const fechaCorta = (t: string) => corta.format(leer(t));
export const fechaHora = (t: string) => conHora.format(leer(t));
export const hoy = () => isoLocal.format(new Date());
export const diasDesde = (t: string) => Math.floor((Date.now() - leer(t).getTime()) / 86_400_000);

const relativo = new Intl.RelativeTimeFormat('es-EC', { numeric: 'auto' });
/** "hace 5 minutos", "ayer". Pasada una semana dice más la fecha. */
export function hace(t: string): string {
  const minutos = Math.round((leer(t).getTime() - Date.now()) / 60_000);
  if (Math.abs(minutos) < 1) return 'hace un momento';
  if (Math.abs(minutos) < 60) return relativo.format(minutos, 'minute');
  if (Math.abs(minutos) < 24 * 60) return relativo.format(Math.round(minutos / 60), 'hour');
  const dias = Math.round(minutos / (24 * 60));
  return Math.abs(dias) <= 7 ? relativo.format(dias, 'day') : fecha(t);
}

/** Acepta coma o punto como separador decimal. Devuelve null si no es un número. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(/\s/g, '');
  const normal = limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio;
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(normal) ? Number(normal) : null;
}
/** Para rellenar una casilla con un número guardado. */
export const escribirNumero = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
export const cuantos = (n: number, singular: string, plural = `${singular}s`) => `${cifra(n)} ${n === 1 ? singular : plural}`;

/** Búsqueda sin distinguir tildes ni mayúsculas: cada palabra debe aparecer en algún texto. */
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const coincide = (busqueda: string, ...textos: string[]) => sinTildes(busqueda).split(/\s+/).every((p) => sinTildes(textos.join(' ')).includes(p));
