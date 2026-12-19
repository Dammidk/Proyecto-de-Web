/**
 * Clasificación de granos de cacao según la Tabla 1 de la NTE INEN 176 (sexta revisión, 2021-02).
 * La prueba de corte se hace sobre 100 granos, así que el conteo y el porcentaje coinciden.
 */
export type Grado = 1 | 2 | 3;

export type AnalisisCalidad = {
  humedad: number;
  fermentados: number;
  violetas: number;
  pizarrosos: number;
  mohosos: number;
  defectuosos: number;
  materialExtrano: number;
  infestado: boolean;
};

type Limites = Record<'fermentados' | 'violetas' | 'pizarrosos' | 'mohosos' | 'defectuosos', number>;

export const HUMEDAD_MAXIMA = 7;
export const MATERIAL_EXTRANO_MAXIMO = 0.75;
export const GRANOS_PRUEBA_DE_CORTE = 100;

export const LIMITES_POR_GRADO: Record<Grado, Limites> = {
  1: { fermentados: 75, violetas: 15, pizarrosos: 9, mohosos: 1, defectuosos: 0.5 },
  2: { fermentados: 65, violetas: 21, pizarrosos: 12, mohosos: 2, defectuosos: 1 },
  3: { fermentados: 53, violetas: 25, pizarrosos: 18, mohosos: 4, defectuosos: 3 },
};

export type Clasificacion = {
  /** Grado alcanzado, o null si no llega ni al grado 3. */
  grado: Grado | null;
  /** Qué impidió alcanzar el grado inmediatamente superior. */
  limitantes: string[];
};

function faltas(a: AnalisisCalidad, grado: Grado): string[] {
  const limites = LIMITES_POR_GRADO[grado];
  return (Object.keys(limites) as (keyof Limites)[]).flatMap((campo) => {
    const limite = limites[campo];
    if (campo === 'fermentados') {
      return a.fermentados < limite ? [`${campo} ${a[campo]} % (mínimo ${limite} %)`] : [];
    }
    return a[campo] > limite ? [`${campo} ${a[campo]} % (máximo ${limite} %)`] : [];
  });
}

/**
 * El grado depende solo del grano. La humedad y el material extraño se corrigen en el centro
 * de acopio (secando y limpiando), por eso ajustan el peso pagado y no el grado.
 */
export function clasificar(a: AnalisisCalidad): Clasificacion {
  if (a.infestado) return { grado: null, limitantes: ['grano infestado'] };
  let limitantes: string[] = [];
  for (const grado of [1, 2, 3] as const) {
    const actuales = faltas(a, grado);
    if (actuales.length === 0) return { grado, limitantes };
    limitantes = actuales;
  }
  return { grado: null, limitantes };
}

/** Cada grano cortado cae en una sola clase: por eso los límites de cada grado suman 100 en la norma. */
export function revisarConteo(a: Pick<AnalisisCalidad, 'fermentados' | 'violetas' | 'pizarrosos' | 'mohosos'>): string | null {
  const suma = a.fermentados + a.violetas + a.pizarrosos + a.mohosos;
  return Math.abs(suma - GRANOS_PRUEBA_DE_CORTE) < 0.001 ? null : `La prueba de corte suma ${suma} granos y debe ser sobre ${GRANOS_PRUEBA_DE_CORTE}.`;
}
