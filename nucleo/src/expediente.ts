import { geometriaEnJson } from './coordenadas.ts';
import { UMBRAL_POLIGONO_HA, type Geometria } from './geometria.ts';
import type { EstadoFinca } from './habilitacion.ts';

/**
 * Fechas de producción que pide el art. 9.1.d del reglamento, en AAAA-MM-DD. Se toman de la primera y la última compra
 * de la finca que forman parte del embarque: el cacao se cosecha todo el año y llega a la báscula días después.
 */
export type PeriodoDeProduccion = { from: string; to: string };

/** El periodo que abarca a todos los demás. Sin compras no hay periodo. */
export function periodoDeProduccion(periodos: readonly PeriodoDeProduccion[]): PeriodoDeProduccion | null {
  if (periodos.length === 0) return null;
  return { from: periodos.map((p) => p.from).sort()[0]!, to: periodos.map((p) => p.to).sort().at(-1)! };
}

export type FincaDeclarada = {
  codigo?: string; productor: string; lugar: string; hectareas: number; geometria: Geometria;
  productionPeriod?: PeriodoDeProduccion; habilitacion?: EstadoFinca;
};

/** Para quien lee el GeoJSON en Europa. */
const ELEGIBILIDAD: Record<EstadoFinca, string> = { HABILITADA: 'eligible', PENDIENTE: 'pending', BLOQUEADA: 'blocked' };

/**
 * GeoJSON con las propiedades que reconoce el sistema de información europeo, en texto: las coordenadas llevan
 * siempre seis decimales, ceros finales incluidos. El área de un punto debe ir como número: si falta, el sistema
 * asume 4 ha, y si llega como texto, la toma como cero. Los datos del embarque (partida, masa neta) no van aquí:
 * son campos del formulario de la declaración y están en el expediente.
 */
export function geojsonEuropeo(fincas: readonly FincaDeclarada[]): string {
  return canonico({
    type: 'FeatureCollection',
    features: fincas.map((f) => ({
      type: 'Feature',
      properties: {
        ProducerName: f.productor,
        ProducerCountry: 'EC',
        ProductionPlace: f.lugar,
        Area: Number((f.hectareas || UMBRAL_POLIGONO_HA).toFixed(2)),
        // El sistema europeo ignora las propiedades que no reconoce. Estas son para el importador: qué finca es,
        // cuándo se produjo su cacao (art. 9.1.d) y con qué estado salió.
        plotCode: f.codigo,
        productionPeriod: f.productionPeriod,
        eligibility: f.habilitacion && ELEGIBILIDAD[f.habilitacion],
      },
      geometry: new JsonEscrito(geometriaEnJson(f.geometria)),
    })),
  });
}

/** Un valor que ya está escrito en JSON y debe salir tal cual, como las coordenadas con sus seis decimales. */
export class JsonEscrito {
  readonly texto: string;
  constructor(texto: string) { this.texto = texto; }
}

/** Texto único para un mismo contenido: claves ordenadas y sin espacios. Sobre él se calcula la huella. */
export function canonico(valor: unknown): string {
  if (valor instanceof JsonEscrito) return valor.texto;
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor ?? null);
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  const objeto = valor as Record<string, unknown>;
  return `{${Object.keys(objeto).filter((k) => objeto[k] !== undefined).sort()
    .map((k) => `${JSON.stringify(k)}:${canonico(objeto[k])}`).join(',')}}`;
}
