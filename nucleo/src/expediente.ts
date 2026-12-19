import { UMBRAL_POLIGONO_HA, type Geometria } from './geometria.ts';

export type FincaDeclarada = { productor: string; lugar: string; hectareas: number; geometria: Geometria };

/**
 * GeoJSON con las propiedades que reconoce el sistema de información europeo. El área de un punto
 * debe ir como número: si falta, el sistema asume 4 ha, y si llega como texto, la toma como cero.
 */
export function geojsonEuropeo(fincas: readonly FincaDeclarada[]) {
  return {
    type: 'FeatureCollection' as const,
    features: fincas.map((f) => ({
      type: 'Feature' as const,
      properties: {
        ProducerName: f.productor,
        ProducerCountry: 'EC',
        ProductionPlace: f.lugar,
        Area: Number((f.hectareas || UMBRAL_POLIGONO_HA).toFixed(2)),
      },
      geometry: f.geometria,
    })),
  };
}

/** Texto único para un mismo contenido: claves ordenadas y sin espacios. Sobre él se calcula la huella. */
export function canonico(valor: unknown): string {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor ?? null);
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  const objeto = valor as Record<string, unknown>;
  return `{${Object.keys(objeto).filter((k) => objeto[k] !== undefined).sort()
    .map((k) => `${JSON.stringify(k)}:${canonico(objeto[k])}`).join(',')}}`;
}
