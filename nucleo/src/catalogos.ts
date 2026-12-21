import type { Variedad } from './cupo.ts';

export const VARIEDADES: Record<Variedad, string> = { NACIONAL: 'Nacional', CCN51: 'CCN-51', MIXTO: 'Mixto' };

export const TENENCIAS = {
  ESCRITURA: 'Escritura pública',
  ADJUDICACION: 'Adjudicación de tierras',
  ARRIENDO: 'Contrato de arriendo',
  POSESION: 'Declaración de posesión',
  COMUNAL: 'Certificado comunal',
} as const;
export type Tenencia = keyof typeof TENENCIAS;

/** El de tenencia es el que cuenta para habilitar la finca. Los demás acompañan: fotos de la visita, actas, permisos. */
export const CLASES_DOCUMENTO = { TENENCIA: 'Documento de tenencia', OTRO: 'Otro documento' } as const;
export type ClaseDocumento = keyof typeof CLASES_DOCUMENTO;

export const FUENTES_BOSQUE = {
  SATELITE: 'Imagen satelital',
  MAPA_OFICIAL: 'Mapa oficial de cobertura',
  VISITA: 'Visita a la finca',
  OTRA: 'Otra fuente',
} as const;
export type FuenteBosque = keyof typeof FUENTES_BOSQUE;

export const CANTONES = ['Atacames', 'Eloy Alfaro', 'Esmeraldas', 'Muisne', 'Quinindé', 'Rioverde', 'San Lorenzo'] as const;

export const METODOS_PAGO = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia' } as const;
export type MetodoPago = keyof typeof METODOS_PAGO;
