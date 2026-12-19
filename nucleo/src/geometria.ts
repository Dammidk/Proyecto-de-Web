import recorte from 'polygon-clipping';

/** Posición en WGS 84, en el orden del estándar GeoJSON: longitud, latitud. */
export type Posicion = [lon: number, lat: number];
export type GeometriaPunto = { type: 'Point'; coordinates: Posicion };
export type GeometriaPoligono = { type: 'Polygon'; coordinates: Posicion[][] };
export type Geometria = GeometriaPunto | GeometriaPoligono;
export type Caja = { oeste: number; sur: number; este: number; norte: number };

/** Desde esta superficie el reglamento europeo exige el polígono completo; por debajo admite un punto. */
export const UMBRAL_POLIGONO_HA = 4;
export const DECIMALES_COORDENADA = 6;
const SUPERFICIE_MINIMA_HA = 0.05;
const ECUADOR: Caja = { oeste: -92.1, sur: -5.1, este: -75.1, norte: 1.6 };

const redondear = (n: number) => Number(n.toFixed(DECIMALES_COORDENADA));
const iguales = (a: Posicion, b: Posicion) => a[0] === b[0] && a[1] === b[1];

/** Redondea a seis decimales, quita vértices repetidos y cierra el anillo. */
export function normalizar(geometria: Geometria): Geometria {
  if (geometria.type === 'Point') {
    return { type: 'Point', coordinates: [redondear(geometria.coordinates[0]), redondear(geometria.coordinates[1])] };
  }
  const anillos = geometria.coordinates.map((original) => {
    const anillo: Posicion[] = [];
    for (const [lon, lat] of original) {
      const p: Posicion = [redondear(lon), redondear(lat)];
      const anterior = anillo.at(-1);
      if (!anterior || !iguales(anterior, p)) anillo.push(p);
    }
    if (anillo.length > 1 && iguales(anillo[0]!, anillo.at(-1)!)) anillo.pop();
    if (anillo.length > 0) anillo.push([...anillo[0]!]);
    return anillo;
  });
  return { type: 'Polygon', coordinates: anillos };
}

/**
 * Superficie de un anillo en hectáreas. Proyecta alrededor del centro con los radios de curvatura
 * del elipsoide WGS 84; para el tamaño de una finca el error es despreciable.
 */
function areaAnillo(anillo: readonly Posicion[]): number {
  if (anillo.length < 4) return 0;
  const a = 6378137;
  const e2 = 0.00669437999014;
  const rad = Math.PI / 180;
  const lat0 = (anillo.reduce((s, p) => s + p[1], 0) / anillo.length) * rad;
  const [origenLon, origenLat] = anillo[0]!;
  const w = Math.sqrt(1 - e2 * Math.sin(lat0) ** 2);
  const metrosPorLon = (a / w) * Math.cos(lat0) * rad;
  const metrosPorLat = ((a * (1 - e2)) / w ** 3) * rad;
  let doble = 0;
  for (let i = 0; i < anillo.length - 1; i++) {
    const x1 = (anillo[i]![0] - origenLon) * metrosPorLon;
    const y1 = (anillo[i]![1] - origenLat) * metrosPorLat;
    const x2 = (anillo[i + 1]![0] - origenLon) * metrosPorLon;
    const y2 = (anillo[i + 1]![1] - origenLat) * metrosPorLat;
    doble += x1 * y2 - x2 * y1;
  }
  return Math.abs(doble) / 2 / 10_000;
}

export function areaHectareas(geometria: Geometria): number {
  if (geometria.type === 'Point') return 0;
  return areaAnillo(geometria.coordinates[0] ?? []);
}

const vertices = (g: Geometria): Posicion[] => (g.type === 'Point' ? [g.coordinates] : (g.coordinates[0] ?? []));

export function centro(geometria: Geometria): Posicion {
  const puntos = geometria.type === 'Point' ? [geometria.coordinates] : vertices(geometria).slice(0, -1);
  const n = puntos.length || 1;
  return [puntos.reduce((s, p) => s + p[0], 0) / n, puntos.reduce((s, p) => s + p[1], 0) / n];
}

export function caja(geometria: Geometria): Caja {
  const lons = vertices(geometria).map((p) => p[0]);
  const lats = vertices(geometria).map((p) => p[1]);
  return { oeste: Math.min(...lons), sur: Math.min(...lats), este: Math.max(...lons), norte: Math.max(...lats) };
}

const giro = (a: Posicion, b: Posicion, c: Posicion) =>
  Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

const enTramo = (a: Posicion, b: Posicion, p: Posicion) =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) &&
  Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);

function seCortan(a: Posicion, b: Posicion, c: Posicion, d: Posicion): boolean {
  const g1 = giro(a, b, c), g2 = giro(a, b, d), g3 = giro(c, d, a), g4 = giro(c, d, b);
  if (g1 !== g2 && g3 !== g4) return true;
  return (g1 === 0 && enTramo(a, b, c)) || (g2 === 0 && enTramo(a, b, d)) ||
    (g3 === 0 && enTramo(c, d, a)) || (g4 === 0 && enTramo(c, d, b));
}

/** Indica si el lindero se cruza consigo mismo (por ejemplo, dibujado en forma de ocho). */
export function seCruza(anillo: readonly Posicion[]): boolean {
  const tramos = anillo.length - 1;
  for (let i = 0; i < tramos; i++) {
    for (let j = i + 2; j < tramos; j++) {
      if (i === 0 && j === tramos - 1) continue;
      if (seCortan(anillo[i]!, anillo[i + 1]!, anillo[j]!, anillo[j + 1]!)) return true;
    }
  }
  return false;
}

export type ProblemaTrazado = { codigo: string; mensaje: string };

/** Revisa que la geometría sea aceptable para el sistema de información europeo. */
export function revisarTrazado(geometria: Geometria): ProblemaTrazado | null {
  const puntos = vertices(geometria);
  const fuera = puntos.some(([lon, lat]) =>
    !Number.isFinite(lon) || !Number.isFinite(lat) ||
    lon < ECUADOR.oeste || lon > ECUADOR.este || lat < ECUADOR.sur || lat > ECUADOR.norte);
  if (fuera) return { codigo: 'FUERA_DEL_PAIS', mensaje: 'La ubicación cae fuera del Ecuador. Revisa el orden de latitud y longitud.' };
  if (geometria.type === 'Point') return null;
  if (geometria.coordinates.length > 1) {
    return { codigo: 'CON_HUECOS', mensaje: 'El trazado tiene huecos y el sistema europeo no los admite. Divide la finca en dos trazados.' };
  }
  if (puntos.length < 4) return { codigo: 'INCOMPLETO', mensaje: 'Marca al menos tres esquinas de la finca.' };
  if (seCruza(puntos)) return { codigo: 'SE_CRUZA', mensaje: 'El lindero se cruza consigo mismo. Corrige el orden de las esquinas.' };
  if (areaHectareas(geometria) < SUPERFICIE_MINIMA_HA) {
    return { codigo: 'MUY_PEQUENA', mensaje: 'El trazado mide menos de 500 m². Revisa que las esquinas sean las de la finca.' };
  }
  return null;
}

/** Hectáreas que comparten dos fincas. Con un punto de por medio no hay superficie que comparar. */
export function hectareasComunes(a: Geometria, b: Geometria): number {
  if (a.type === 'Point' || b.type === 'Point') return 0;
  const comun = recorte.intersection([a.coordinates[0]!], [b.coordinates[0]!]);
  return comun.reduce((total, poligono) => total + areaAnillo((poligono[0] ?? []) as Posicion[]), 0);
}
