import { geometriaDeGeojson, leerGeometria, normalizar, revisarPrecision, type Geometria, type GeometriaEscrita, type PosicionEscrita } from '@tendal/nucleo';

const NO_SIRVE = 'El archivo no tiene un lindero ni un punto que podamos leer. Usa GeoJSON o KML.';

/** En KML las coordenadas ya son texto: "lon,lat[,alt]" separadas por espacios. */
function leerKml(texto: string): GeometriaEscrita | null {
  const xml = new DOMParser().parseFromString(texto, 'application/xml');
  if (xml.querySelector('parsererror')) return null;
  const nodo = xml.querySelector('Polygon outerBoundaryIs coordinates') ?? xml.querySelector('LineString coordinates') ?? xml.querySelector('Point coordinates');
  const puntos = (nodo?.textContent ?? '').trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').slice(0, 2) as PosicionEscrita);
  if (puntos.length === 0 || puntos.some((p) => p.length < 2)) return null;
  return puntos.length === 1 ? { type: 'Point', coordinates: puntos[0]! } : { type: 'Polygon', coordinates: [puntos] };
}

/**
 * Lee el primer lindero de un GeoJSON o un KML. Descarta la altitud, que aquí no se usa.
 * La precisión se revisa en el texto del archivo: después de leerlo como número ya no se sabría.
 */
export function leerTrazado(texto: string): Geometria {
  const g = texto.trimStart().startsWith('<') ? leerKml(texto) : geometriaDeGeojson(texto);
  if (!g) throw new Error(NO_SIRVE);
  const problema = revisarPrecision(g);
  if (problema) throw new Error(problema.mensaje);
  const numeros = leerGeometria(g);
  const posiciones = numeros.type === 'Point' ? [numeros.coordinates] : numeros.coordinates.flat();
  if (!posiciones.every((p) => p.every(Number.isFinite))) throw new Error(NO_SIRVE);
  return normalizar(numeros);
}
