import { ReglaIncumplida } from './errores.ts';
import { UMBRAL_POLIGONO_HA } from './geometria.ts';

/** El cacao es conforme si la tierra no fue deforestada después de esta fecha (Reglamento UE 2023/1115). */
export const FECHA_DE_CORTE = '2020-12-31';
/** Solape que se atribuye a la imprecisión del GPS, como proporción de la finca más pequeña. */
export const TOLERANCIA_SOLAPE = 0.03;

export type ResultadoEvaluacion = 'SIN_DEFORESTACION' | 'CON_DEFORESTACION' | 'NO_CONCLUYENTE';
export type EstadoFinca = 'HABILITADA' | 'PENDIENTE' | 'BLOQUEADA';
export type Requisito = 'UBICACION' | 'BOSQUE' | 'TENENCIA' | 'LINDEROS';

export type DatosFinca = {
  tipoGeometria: 'Point' | 'Polygon' | null;
  hectareas: number;
  versionTrazado: number;
  tenencia: string | null;
  referenciaTenencia: string | null;
  /** Archivos adjuntos marcados como documento de tenencia. */
  documentosTenencia: number;
  evaluacion: { resultado: ResultadoEvaluacion; versionTrazado: number; fechaEvidencia: string | null } | null;
  solapes: { codigo: string; proporcion: number }[];
};

export type Motivo = { requisito: Requisito; bloquea: boolean; mensaje: string };
export type Habilitacion = { estado: EstadoFinca; motivos: Motivo[] };

/**
 * Lo que una revisión de bosque necesita para sostenerse ante un auditor: de cuándo es la imagen o la visita en que se
 * basa. Para declarar "sin deforestación", esa evidencia tiene que ser posterior a la fecha de corte.
 */
export function revisarEvidencia(r: { resultado: ResultadoEvaluacion; fechaEvidencia: string | null }, hoy: string): void {
  const error = (codigo: string, mensaje: string) => new ReglaIncumplida(codigo, mensaje, { campos: { fechaEvidencia: mensaje } });
  if (r.fechaEvidencia && r.fechaEvidencia > hoy) throw error('EVIDENCIA_FUTURA', 'La fecha de la evidencia no puede ser futura.');
  if (r.resultado !== 'SIN_DEFORESTACION') return;
  if (!r.fechaEvidencia) throw error('SIN_FECHA_DE_EVIDENCIA', 'Indica la fecha de la imagen o de la visita en que te basaste.');
  if (r.fechaEvidencia <= FECHA_DE_CORTE) {
    throw error('EVIDENCIA_ANTERIOR_AL_CORTE', 'Una imagen o una visita de antes del 31 de diciembre de 2020 no muestra lo que pasó después. Usa una más reciente.');
  }
}

/** Decide si el cacao de una finca puede ir a la Unión Europea y, si no, qué falta exactamente. */
export function evaluarFinca(f: DatosFinca): Habilitacion {
  const motivos: Motivo[] = [];
  const agregar = (requisito: Requisito, mensaje: string, bloquea = false) => motivos.push({ requisito, bloquea, mensaje });

  if (!f.tipoGeometria) agregar('UBICACION', 'Falta ubicar la finca en el mapa.');
  else if (f.tipoGeometria === 'Point' && f.hectareas >= UMBRAL_POLIGONO_HA) {
    agregar('UBICACION', `Mide ${f.hectareas.toFixed(1)} ha. Desde ${UMBRAL_POLIGONO_HA} ha se exige el lindero completo, no un punto.`);
  }

  if (!f.evaluacion) agregar('BOSQUE', 'Falta revisar si hubo deforestación después del 31 de diciembre de 2020.');
  else if (f.evaluacion.resultado === 'CON_DEFORESTACION') {
    agregar('BOSQUE', 'Se detectó deforestación posterior al 31 de diciembre de 2020.', true);
  } else if (f.evaluacion.versionTrazado !== f.versionTrazado) {
    agregar('BOSQUE', 'El lindero cambió después de la última revisión de bosque. Hay que repetirla.');
  } else if (f.evaluacion.resultado === 'NO_CONCLUYENTE') {
    agregar('BOSQUE', 'La última revisión de bosque no fue concluyente. Hace falta una visita.');
  } else if (!f.evaluacion.fechaEvidencia) {
    agregar('BOSQUE', 'La última revisión no dice de cuándo es la imagen o la visita en que se basó. Hay que repetirla.');
  }

  // El art. 9.1.h pide información verificable sobre el derecho a usar la tierra: el tipo y la referencia se declaran,
  // y el archivo permite comprobarlos.
  if (!f.tenencia) agregar('TENENCIA', 'Falta indicar qué documento respalda la tenencia: escritura, adjudicación, arriendo, posesión o certificado comunal.');
  else if (!f.referenciaTenencia?.trim()) agregar('TENENCIA', 'Falta el número o la referencia del documento de tenencia.');
  if (f.documentosTenencia === 0) agregar('TENENCIA', 'Falta adjuntar el documento de tenencia escaneado o fotografiado.');

  for (const s of f.solapes) {
    if (s.proporcion > TOLERANCIA_SOLAPE) {
      agregar('LINDEROS', `Comparte ${Math.round(s.proporcion * 100)} % de superficie con la finca ${s.codigo}.`);
    }
  }
  return {
    motivos,
    estado: motivos.some((m) => m.bloquea) ? 'BLOQUEADA' : motivos.length > 0 ? 'PENDIENTE' : 'HABILITADA',
  };
}
