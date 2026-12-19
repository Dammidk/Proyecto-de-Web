export const ROLES = {
  GERENCIA: 'Gerencia',
  CAMPO: 'Técnico de campo',
  ACOPIO: 'Acopio',
  BODEGA: 'Bodega',
  CONSULTA: 'Consulta',
} as const;
export type Rol = keyof typeof ROLES;

export const ACCIONES = [
  'origen.editar', 'origen.evaluar',
  'acopio.recibir', 'acopio.pagar', 'acopio.anular', 'acopio.exceder-cupo',
  'bodega.mover', 'embarque.preparar', 'embarque.cerrar',
  'ajustes.precios', 'ajustes.politica', 'ajustes.usuarios',
] as const;
export type Accion = (typeof ACCIONES)[number];

/** Quien compra no evalúa las fincas y quien las evalúa no compra: nadie se aprueba a sí mismo. */
const PERMISOS: Record<Rol, readonly Accion[]> = {
  GERENCIA: ACCIONES,
  CAMPO: ['origen.editar', 'origen.evaluar'],
  ACOPIO: ['acopio.recibir', 'acopio.pagar'],
  BODEGA: ['bodega.mover', 'embarque.preparar'],
  CONSULTA: [],
};
export const puede = (rol: Rol, accion: Accion): boolean => PERMISOS[rol].includes(accion);
