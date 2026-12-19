/**
 * Quién puede qué. Es la única fuente: el servidor la hace cumplir, la pantalla la usa para no ofrecer
 * lo que no se puede, y la documentación y las pruebas salen de aquí.
 */
export const ROLES = {
  GERENCIA: 'Gerencia',
  CAMPO: 'Técnico de campo',
  ACOPIO: 'Acopio',
  CAJA: 'Caja',
  BODEGA: 'Bodega y despacho',
  CONSULTA: 'Consulta y auditoría',
} as const;
export type Rol = keyof typeof ROLES;

export const ACCIONES = {
  'ver.compras': 'Ver compras, precios y pagos',
  'ver.productores': 'Ver cédula y teléfono de los productores',
  'ver.documentos': 'Abrir los documentos de tenencia',
  'ver.expediente': 'Descargar expedientes de embarque',
  'ver.historial': 'Ver y verificar el historial',
  'origen.editar': 'Registrar productores, fincas y linderos',
  'origen.evaluar': 'Registrar la revisión de bosque',
  'acopio.recibir': 'Pesar y comprar cacao',
  'acopio.pagar': 'Registrar pagos a productores',
  'acopio.anular': 'Anular una compra',
  'acopio.exceder-cupo': 'Autorizar una entrega sobre el cupo',
  'bodega.mover': 'Secar, dividir, mezclar y dar de baja',
  'embarque.preparar': 'Armar la carga de un embarque',
  'embarque.cerrar': 'Cerrar, sellar o anular un embarque',
  'embarque.despachar': 'Despachar y reportar el viaje',
  'ajustes.precios': 'Fijar precios',
  'ajustes.politica': 'Cambiar la política de compra',
  'ajustes.usuarios': 'Dar, cambiar y quitar accesos',
} as const;
export type Accion = keyof typeof ACCIONES;

/** Cada rol recibe lo justo para su trabajo, también al mirar: Bodega no necesita cédulas ni Campo necesita pagos. */
const PERMISOS: Record<Rol, readonly Accion[]> = {
  GERENCIA: Object.keys(ACCIONES) as Accion[],
  CAMPO: ['ver.productores', 'ver.documentos', 'origen.editar', 'origen.evaluar'],
  ACOPIO: ['ver.compras', 'ver.productores', 'acopio.recibir'],
  CAJA: ['ver.compras', 'ver.productores', 'acopio.pagar'],
  BODEGA: ['bodega.mover', 'embarque.preparar', 'embarque.despachar'],
  CONSULTA: ['ver.compras', 'ver.productores', 'ver.documentos', 'ver.expediente', 'ver.historial'],
};
export const puede = (rol: Rol, accion: Accion): boolean => PERMISOS[rol].includes(accion);

/** Pares de tareas que, en las mismas manos, dejarían a alguien aprobarse a sí mismo. Solo Gerencia los reúne, y queda en el historial. */
export const INCOMPATIBLES: readonly { una: Accion; otra: Accion; riesgo: string }[] = [
  { una: 'acopio.recibir', otra: 'origen.evaluar', riesgo: 'Habilitar una finca para poder comprarle' },
  { una: 'acopio.recibir', otra: 'acopio.pagar', riesgo: 'Pesar de más y cobrar la diferencia' },
  { una: 'acopio.recibir', otra: 'acopio.exceder-cupo', riesgo: 'Meter cacao ajeno con papeles de una finca pequeña' },
  { una: 'embarque.preparar', otra: 'embarque.cerrar', riesgo: 'Sellar una carga que nadie más revisó' },
  { una: 'acopio.pagar', otra: 'ajustes.precios', riesgo: 'Cambiar el precio para pagar otra cosa' },
];

/** Para quién es cada rol, con las palabras de la organización. */
export const FICHA_DE_ROL: Record<Rol, { quien: string; hace: string; limite: string }> = {
  GERENCIA: {
    quien: 'Quien administra la organización y responde por ella', hace: 'Fija precios, autoriza excepciones, sella los embarques y da accesos',
    limite: 'No puede pagar una compra que registró, si hay otra persona que pueda hacerlo',
  },
  CAMPO: {
    quien: 'El técnico que visita las fincas', hace: 'Registra productores, dibuja linderos, revisa el bosque y la tenencia',
    limite: 'No compra y no ve precios ni pagos',
  },
  ACOPIO: {
    quien: 'Quien recibe el cacao en la báscula', hace: 'Pesa, analiza la calidad y liquida',
    limite: 'No paga, no evalúa fincas y no autoriza excesos de cupo',
  },
  CAJA: {
    quien: 'Quien lleva la caja o la contabilidad', hace: 'Paga las compras y registra cómo se pagaron',
    limite: 'No registra compras y no cambia precios',
  },
  BODEGA: {
    quien: 'El bodeguero y quien despacha la carga', hace: 'Seca, mezcla, arma embarques, los despacha y reporta el viaje',
    limite: 'No sella embarques y no ve cédulas, precios ni pagos',
  },
  CONSULTA: {
    quien: 'La directiva, una certificadora o un auditor externo', hace: 'Mira todo, descarga expedientes y verifica el historial',
    limite: 'No cambia nada. Conviene ponerle fecha de salida',
  },
};
