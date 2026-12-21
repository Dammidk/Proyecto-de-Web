/**
 * Coordenadas como texto.
 *
 * El reglamento europeo pide al menos seis decimales. En un número de JSON, -79.400000 y -79.4 son lo mismo: los ceros
 * finales se pierden y no hay forma de saber cuántos decimales se midieron. Por eso las coordenadas llegan como texto,
 * se cuentan ahí, y al exportarlas se escriben siempre con seis decimales exactos.
 */
import { ReglaIncumplida } from './errores.ts';
import { DECIMALES_COORDENADA, type Geometria, type Posicion, type ProblemaTrazado } from './geometria.ts';

export type PosicionEscrita = [lon: string, lat: string];
export type GeometriaEscrita = { type: 'Point'; coordinates: PosicionEscrita } | { type: 'Polygon'; coordinates: PosicionEscrita[][] };

/** Grados decimales: un signo opcional, hasta tres cifras enteras y los decimales que haya. */
export const PATRON_COORDENADA = /^-?\d{1,3}(\.\d+)?$/;

const textos = (g: GeometriaEscrita): string[] => (g.type === 'Point' ? [...g.coordinates] : g.coordinates.flat(2));
const decimales = (texto: string) => texto.split('.')[1]?.length ?? 0;

/** Cada coordenada necesita seis decimales o más, unos 11 cm. Se cuentan en el texto tal como se midió. */
export function revisarPrecision(g: GeometriaEscrita): ProblemaTrazado | null {
  const cortas = textos(g).filter((t) => decimales(t) < DECIMALES_COORDENADA);
  if (cortas.length === 0) return null;
  const cuantas = cortas.length === 1 ? 'Una coordenada tiene' : `${cortas.length} coordenadas tienen`;
  return {
    codigo: 'POCA_PRECISION',
    mensaje: `${cuantas} menos de ${DECIMALES_COORDENADA} decimales, como ${cortas[0]}. El reglamento europeo pide al menos ${DECIMALES_COORDENADA}. Vuelve a tomarlas con el GPS o márcalas en el mapa.`,
  };
}

export function leerGeometria(g: GeometriaEscrita): Geometria {
  const leer = ([lon, lat]: PosicionEscrita): Posicion => [Number(lon), Number(lat)];
  return g.type === 'Point' ? { type: 'Point', coordinates: leer(g.coordinates) } : { type: 'Polygon', coordinates: g.coordinates.map((a) => a.map(leer)) };
}

const fija = (n: number) => n.toFixed(DECIMALES_COORDENADA);

/** Para enviar una geometría medida en el mapa o con el GPS, que ya trae más decimales de los que hacen falta. */
export function escribirGeometria(g: Geometria): GeometriaEscrita {
  const escribir = ([lon, lat]: Posicion): PosicionEscrita => [fija(lon), fija(lat)];
  return g.type === 'Point' ? { type: 'Point', coordinates: escribir(g.coordinates) } : { type: 'Polygon', coordinates: g.coordinates.map((a) => a.map(escribir)) };
}

/** La geometría en JSON con seis decimales exactos, ceros finales incluidos. Las claves van en orden alfabético, como en el texto canónico. */
export function geometriaEnJson(g: Geometria): string {
  const posicion = ([lon, lat]: Posicion) => `[${fija(lon)},${fija(lat)}]`;
  const coordenadas = g.type === 'Point' ? posicion(g.coordinates) : `[${g.coordinates.map((a) => `[${a.map(posicion).join(',')}]`).join(',')}]`;
  return `{"coordinates":${coordenadas},"type":"${g.type}"}`;
}

/** Pone entre comillas cada número del JSON, para que al leerlo se conserve cuántos decimales trae. */
function numerosComoTexto(json: string): string {
  const numero = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  let salida = '';
  for (let i = 0; i < json.length; i++) {
    const c = json[i]!;
    if (c === '"') {
      // Un texto se copia entero, con sus escapes: lo que tenga adentro no es un número.
      let fin = i + 1;
      while (fin < json.length && json[fin] !== '"') fin += json[fin] === '\\' ? 2 : 1;
      salida += json.slice(i, fin + 1);
      i = fin;
      continue;
    }
    numero.lastIndex = i;
    const m = numero.exec(json);
    if (m) {
      salida += `"${m[0]}"`;
      i += m[0].length - 1;
    } else salida += c;
  }
  return salida;
}

/**
 * Lee el primer punto o lindero de un GeoJSON (geometría, Feature o FeatureCollection) con sus coordenadas como texto.
 * Descarta la altitud. Si el archivo no se puede leer o no trae ninguno, devuelve null.
 */
export function geometriaDeGeojson(texto: string): GeometriaEscrita | null {
  let datos: unknown;
  try { datos = JSON.parse(numerosComoTexto(texto)); } catch { return null; }
  const plana = (p: unknown): PosicionEscrita | null =>
    Array.isArray(p) && p.length >= 2 && typeof p[0] === 'string' && typeof p[1] === 'string' ? [p[0], p[1]] : null;
  const anillo = (a: unknown): PosicionEscrita[] | null => {
    if (!Array.isArray(a)) return null;
    const puntos = a.map(plana);
    return puntos.every((p) => p !== null) ? (puntos as PosicionEscrita[]) : null;
  };
  const buscar = (x: unknown): GeometriaEscrita | null => {
    if (typeof x !== 'object' || x === null) return null;
    const o = x as { type?: string; coordinates?: unknown; geometry?: unknown; features?: unknown[]; geometries?: unknown[] };
    if (o.type === 'Polygon' || o.type === 'MultiPolygon') {
      const partes = (o.type === 'Polygon' ? [o.coordinates] : o.coordinates) as unknown[];
      if (!Array.isArray(partes) || partes.length === 0) return null;
      if (partes.length > 1) throw new ReglaIncumplida('VARIOS_POLIGONOS', 'El archivo tiene varios polígonos separados. Registra cada uno como una finca.');
      const anillos = Array.isArray(partes[0]) ? partes[0].map(anillo) : [];
      return anillos.length > 0 && anillos.every((a) => a !== null) ? { type: 'Polygon', coordinates: anillos as PosicionEscrita[][] } : null;
    }
    for (const hijo of [o.geometry, ...(o.features ?? []), ...(o.geometries ?? [])]) {
      const g = buscar(hijo);
      if (g) return g;
    }
    const punto = o.type === 'Point' ? plana(o.coordinates) : null;
    return punto ? { type: 'Point', coordinates: punto } : null;
  };
  return buscar(datos);
}
