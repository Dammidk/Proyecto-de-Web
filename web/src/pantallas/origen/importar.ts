import { normalizar, type Geometria, type Posicion } from '@tendal/nucleo';

const NO_SIRVE = 'El archivo no tiene un lindero ni un punto que podamos leer. Usa GeoJSON o KML.';

function buscarGeometria(x: unknown): Geometria | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as { type?: string; coordinates?: unknown; geometry?: unknown; features?: unknown[]; geometries?: unknown[] };
  if (o.type === 'Polygon') return o as Geometria;
  if (o.type === 'MultiPolygon') {
    const partes = o.coordinates as Posicion[][][];
    if (partes.length > 1) throw new Error('El archivo tiene varios polígonos separados. Registra cada uno como una finca.');
    return { type: 'Polygon', coordinates: partes[0]! };
  }
  for (const hijo of [o.geometry, ...(o.features ?? []), ...(o.geometries ?? [])]) {
    const g = buscarGeometria(hijo);
    if (g) return g;
  }
  return o.type === 'Point' ? (o as Geometria) : null;
}

function leerKml(texto: string): Geometria | null {
  const xml = new DOMParser().parseFromString(texto, 'application/xml');
  if (xml.querySelector('parsererror')) return null;
  const nodo = xml.querySelector('Polygon outerBoundaryIs coordinates') ?? xml.querySelector('LineString coordinates') ?? xml.querySelector('Point coordinates');
  const puntos = (nodo?.textContent ?? '').trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').slice(0, 2).map(Number) as Posicion);
  if (puntos.length === 0) return null;
  return puntos.length === 1 ? { type: 'Point', coordinates: puntos[0]! } : { type: 'Polygon', coordinates: [puntos] };
}

/** Lee el primer lindero de un GeoJSON o un KML. Descarta la altitud, que aquí no se usa. */
export function leerTrazado(texto: string): Geometria {
  let g: Geometria | null = null;
  if (texto.trimStart().startsWith('<')) g = leerKml(texto);
  else {
    let datos: unknown;
    try { datos = JSON.parse(texto); } catch { throw new Error(NO_SIRVE); }
    g = buscarGeometria(datos);
  }
  if (!g) throw new Error(NO_SIRVE);
  const plana = (p: readonly number[]): Posicion => {
    if (p.length < 2 || !p.slice(0, 2).every(Number.isFinite)) throw new Error(NO_SIRVE);
    return [p[0]!, p[1]!];
  };
  return normalizar(g.type === 'Point'
    ? { type: 'Point', coordinates: plana(g.coordinates) }
    : { type: 'Polygon', coordinates: g.coordinates.map((a) => a.map(plana)) });
}
