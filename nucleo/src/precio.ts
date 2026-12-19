import type { Grado } from './calidad.ts';
import type { Gramos } from './masa.ts';

export type EstadoGrano = 'BABA' | 'SECO';

/** Reglas de compra que cada organización ajusta a su realidad. Los montos van en centavos por quintal. */
export type PoliticaCompra = {
  gramosPorQuintal: number;
  humedadBase: number;
  toleranciaMaterialExtrano: number;
  ajustePorGrado: { grado1: number; grado2: number; grado3: number; fueraDeNorma: number };
  premioOrigenVerificado: number;
  factorBabaSeco: number;
  rendimientoSecado: { minimo: number; maximo: number };
  cupoKilosPorHectarea: { NACIONAL: number; CCN51: number; MIXTO: number };
};

/** Punto de partida editable: valores de referencia que cada organización debe calibrar con su técnico. */
export const POLITICA_INICIAL: PoliticaCompra = {
  gramosPorQuintal: 45359,
  humedadBase: 7,
  toleranciaMaterialExtrano: 0.75,
  ajustePorGrado: { grado1: 500, grado2: 0, grado3: -500, fueraDeNorma: -1500 },
  premioOrigenVerificado: 300,
  factorBabaSeco: 0.38,
  rendimientoSecado: { minimo: 0.3, maximo: 0.45 },
  cupoKilosPorHectarea: { NACIONAL: 1000, CCN51: 2000, MIXTO: 1500 },
};

export type DatosLiquidacion = {
  estado: EstadoGrano;
  brutoGramos: Gramos;
  taraGramos: Gramos;
  humedad: number | null;
  materialExtrano: number | null;
  /** undefined: no se hizo análisis. null: se hizo y no alcanzó ningún grado. */
  grado: Grado | null | undefined;
  origenVerificado: boolean;
  precioBaseCentavos: number;
};

export type Liquidacion = {
  netoGramos: Gramos;
  descuentoHumedadGramos: Gramos;
  descuentoMaterialGramos: Gramos;
  pagadoGramos: Gramos;
  ajusteGradoCentavos: number;
  premioOrigenCentavos: number;
  precioFinalCentavos: number;
  totalCentavos: number;
};

/**
 * Calcula cuánto se paga. El descuento por humedad no es un castigo: lleva el peso al que tendría
 * el mismo grano con la humedad base, igualando la materia seca que se compra.
 */
export function liquidar(d: DatosLiquidacion, politica: PoliticaCompra): Liquidacion {
  const netoGramos = d.brutoGramos - d.taraGramos;
  const seco = d.estado === 'SECO';
  const humedad = d.humedad ?? politica.humedadBase;
  const descuentoHumedadGramos = seco && humedad > politica.humedadBase
    ? Math.round(netoGramos * (1 - (100 - humedad) / (100 - politica.humedadBase)))
    : 0;
  const exceso = Math.max(0, (d.materialExtrano ?? 0) - politica.toleranciaMaterialExtrano);
  const descuentoMaterialGramos = Math.round((netoGramos - descuentoHumedadGramos) * (exceso / 100));
  const pagadoGramos = netoGramos - descuentoHumedadGramos - descuentoMaterialGramos;

  const g = politica.ajustePorGrado;
  const ajusteGradoCentavos = !seco || d.grado === undefined ? 0
    : d.grado === 1 ? g.grado1 : d.grado === 2 ? g.grado2 : d.grado === 3 ? g.grado3 : g.fueraDeNorma;
  const premioOrigenCentavos = d.origenVerificado ? politica.premioOrigenVerificado : 0;
  const precioFinalCentavos = Math.max(0, d.precioBaseCentavos + ajusteGradoCentavos + premioOrigenCentavos);
  return {
    netoGramos, descuentoHumedadGramos, descuentoMaterialGramos, pagadoGramos,
    ajusteGradoCentavos, premioOrigenCentavos, precioFinalCentavos,
    totalCentavos: Math.round((pagadoGramos * precioFinalCentavos) / politica.gramosPorQuintal),
  };
}
