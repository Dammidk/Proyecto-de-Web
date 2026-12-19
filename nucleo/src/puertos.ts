import type { Posicion } from './geometria.ts';

/** Posiciones en longitud y latitud. Las rutas son aproximadas: sirven para orientarse en el mapa, no para navegar. */
export const LUGARES_CANTON: Record<string, Posicion> = {
  Atacames: [-79.845, 0.868], 'Eloy Alfaro': [-78.985, 1.095], Esmeraldas: [-79.653, 0.968], Muisne: [-80.018, 0.611],
  Quinindé: [-79.469, 0.33], Rioverde: [-79.412, 1.072], 'San Lorenzo': [-78.835, 1.286],
};

type PuertoSalida = { nombre: string; lugar: Posicion; salida: readonly Posicion[] };
const FRENTE_A_ESMERALDAS: Posicion = [-80.3, 1.6];
const POR_SANTA_ELENA: readonly Posicion[] = [[-80.45, -2.85], [-81.35, -2.3], [-81.3, -0.6], FRENTE_A_ESMERALDAS];
export const PUERTOS_SALIDA = {
  GUAYAQUIL: { nombre: 'Guayaquil', lugar: [-79.905, -2.28], salida: [[-79.99, -2.55], ...POR_SANTA_ELENA] },
  POSORJA: { nombre: 'Posorja', lugar: [-80.24, -2.7], salida: POR_SANTA_ELENA },
  ESMERALDAS: { nombre: 'Esmeraldas', lugar: [-79.645, 0.995], salida: [[-79.75, 1.3]] },
  MANTA: { nombre: 'Manta', lugar: [-80.725, -0.94], salida: [[-80.85, -0.5], FRENTE_A_ESMERALDAS] },
} as const satisfies Record<string, PuertoSalida>;
export type PuertoDeSalida = keyof typeof PUERTOS_SALIDA;

type PuertoLlegada = { nombre: string; pais: string; lugar: Posicion; mar: 'CANAL' | 'MEDITERRANEO'; llegada: readonly Posicion[] };
const PASO_DE_CALAIS: Posicion = [1.45, 50.98];
const CABO_DE_LA_NAO: Posicion = [0.75, 38.65];
export const PUERTOS_DESTINO = {
  AMBERES: { nombre: 'Amberes', pais: 'Bélgica', lugar: [4.3, 51.28], mar: 'CANAL', llegada: [PASO_DE_CALAIS, [2.9, 51.55], [3.5, 51.42]] },
  ROTERDAM: { nombre: 'Róterdam', pais: 'Países Bajos', lugar: [4.05, 51.96], mar: 'CANAL', llegada: [PASO_DE_CALAIS, [2.9, 51.75]] },
  AMSTERDAM: { nombre: 'Ámsterdam', pais: 'Países Bajos', lugar: [4.8, 52.41], mar: 'CANAL', llegada: [PASO_DE_CALAIS, [3.1, 51.95], [4.4, 52.47]] },
  HAMBURGO: { nombre: 'Hamburgo', pais: 'Alemania', lugar: [9.93, 53.53], mar: 'CANAL', llegada: [PASO_DE_CALAIS, [3.3, 52.6], [5.4, 53.75], [8.1, 54], [8.95, 53.86]] },
  EL_HAVRE: { nombre: 'El Havre', pais: 'Francia', lugar: [0.11, 49.47], mar: 'CANAL', llegada: [] },
  BARCELONA: { nombre: 'Barcelona', pais: 'España', lugar: [2.16, 41.34], mar: 'MEDITERRANEO', llegada: [CABO_DE_LA_NAO, [1.2, 40.2]] },
  VALENCIA: { nombre: 'Valencia', pais: 'España', lugar: [-0.31, 39.44], mar: 'MEDITERRANEO', llegada: [CABO_DE_LA_NAO] },
  GENOVA: { nombre: 'Génova', pais: 'Italia', lugar: [8.91, 44.4], mar: 'MEDITERRANEO', llegada: [CABO_DE_LA_NAO, [1.2, 40.2], [3.6, 41.8], [7.8, 43.6]] },
} as const satisfies Record<string, PuertoLlegada>;
export type PuertoDeDestino = keyof typeof PUERTOS_DESTINO;

/** Por el canal de Panamá y el paso de la Mona, entre La Española y Puerto Rico. */
const HASTA_EL_ATLANTICO: readonly Posicion[] = [[-79.9, 5.2], [-79.5, 8.3], [-79.55, 8.95], [-79.92, 9.36], [-79.95, 9.9], [-74, 14.1], [-67.9, 18.2], [-67.7, 19.4]];
const MARES: Record<PuertoLlegada['mar'], readonly Posicion[]> = {
  CANAL: [[-40, 37.5], [-14, 47.2], [-5.8, 48.95], [-2.2, 49.95]],
  MEDITERRANEO: [[-38, 31.5], [-11, 35.9], [-5.6, 35.95], [-2, 36.45]],
};

/** Divide una ruta en lo recorrido y lo que falta. El último punto de una parte es el primero de la otra. */
export function partirRuta(ruta: readonly Posicion[], fraccion: number): [hecho: Posicion[], falta: Posicion[]] {
  const largos = ruta.slice(1).map(([x, y], i) => Math.hypot((x - ruta[i]![0]) * Math.cos((y * Math.PI) / 180), y - ruta[i]![1]));
  let queda = largos.reduce((s, l) => s + l, 0) * Math.min(1, Math.max(0, fraccion));
  let i = 0;
  while (i < largos.length - 1 && queda > largos[i]!) queda -= largos[i++]!;
  const [a, b] = [ruta[i]!, ruta[i + 1]!];
  const t = largos[i]! === 0 ? 0 : Math.min(1, queda / largos[i]!);
  const corte: Posicion = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [[...ruta.slice(0, i + 1), corte], [corte, ...ruta.slice(i + 1)]];
}

export function rutaMaritima(salida: PuertoDeSalida, destino: PuertoDeDestino): Posicion[] {
  const s = PUERTOS_SALIDA[salida], d = PUERTOS_DESTINO[destino];
  return [s.lugar, ...s.salida, ...HASTA_EL_ATLANTICO, ...MARES[d.mar], ...d.llegada, d.lugar];
}
