import type { Habilitacion, Requisito } from './habilitacion.ts';

/**
 * Circuitos de destino del cacao y lo que cada uno exige a su origen.
 *
 * Hoy son dos: la Unión Europea, que exige los cuatro requisitos del Reglamento (UE) 2023/1115, y el mercado nacional,
 * que no exige ninguno. La segregación de lotes, la carga de embarques, su revisión y el rastreo leen esta tabla.
 * Un destino nuevo, como Colombia o Perú, se agrega aquí con su norma y lo que pide; si pide algo que no es uno de
 * estos requisitos, ese requisito se agrega primero en la habilitación de la finca.
 */
export const DESTINOS = {
  UE: { nombre: 'Unión Europea', circuito: 'circuito europeo', norma: 'Reglamento (UE) 2023/1115', exige: ['UBICACION', 'BOSQUE', 'TENENCIA', 'LINDEROS'] },
  NACIONAL: { nombre: 'Mercado nacional', circuito: 'circuito nacional', norma: null, exige: [] },
} as const satisfies Record<string, { nombre: string; circuito: string; norma: string | null; exige: readonly Requisito[] }>;

export type Destino = keyof typeof DESTINOS;
export const CLAVES_DESTINO = Object.keys(DESTINOS) as [Destino, ...Destino[]];

const exigencias = (d: Destino): readonly Requisito[] => DESTINOS[d].exige;

/** Si el destino pide algo al origen. Entonces sus lotes solo reciben cacao de fincas que lo cumplen. */
export const exigeOrigen = (d: Destino): boolean => exigencias(d).length > 0;

/** Si una finca puede abastecer ese destino: no le falta nada de lo que él exige. Al mercado nacional puede ir cualquiera. */
export const aptaPara = (d: Destino, h: Habilitacion): boolean => !h.motivos.some((m) => exigencias(d).includes(m.requisito));

/** Lo que un destino revisa al cerrar un embarque: sus requisitos, en el orden en que se piden. */
export const requisitosDe = (d: Destino): readonly Requisito[] => exigencias(d);
