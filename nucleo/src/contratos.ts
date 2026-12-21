/** Formas de los datos que viajan entre el servidor y la web. Fechas en texto ISO, masa en gramos, dinero en centavos. */
import type { PasoPendiente, ResultadoAcceso, SegundoFactor } from './acceso.ts';
import type { AnalisisCalidad, Grado } from './calidad.ts';
import type { ClaseDocumento, FuenteBosque, MetodoPago, Tenencia } from './catalogos.ts';
import type { NivelCupo, Variedad } from './cupo.ts';
import type { Comprobacion, EstadoEmbarque } from './embarque.ts';
import type { PeriodoDeProduccion } from './expediente.ts';
import type { Geometria, Posicion } from './geometria.ts';
import type { Habilitacion, ResultadoEvaluacion } from './habilitacion.ts';
import type { Destino } from './destinos.ts';
import type { Gramos } from './masa.ts';
import type { Rol } from './permisos.ts';
import type { PuertoDeDestino, PuertoDeSalida } from './puertos.ts';
import type { EtapaRuta, EtapaViaje } from './viaje.ts';
import type { EstadoGrano, Liquidacion, PoliticaCompra } from './precio.ts';

export type SesionActual = {
  usuario: { id: string; nombre: string; correo: string; rol: Rol };
  organizacion: { id: string; nombre: string; canton: string; segundoFactor: SegundoFactor };
  politica: PoliticaCompra;
  /** Lo que falta para poder trabajar: el código, una contraseña propia o activar el segundo factor. */
  paso: PasoPendiente | null;
};

export type CupoFinca = { gramos: Gramos; entregado: Gramos; uso: number; nivel: NivelCupo };

export type FincaResumen = {
  id: string;
  codigo: string;
  nombre: string;
  productor: { id: string; nombre: string; codigo: string };
  canton: string;
  sector: string;
  variedad: Variedad;
  hectareas: number;
  geometria: Geometria | null;
  habilitacion: Habilitacion;
  cupo: CupoFinca;
};

export type RevisionBosque = {
  id: string; resultado: ResultadoEvaluacion; fuente: FuenteBosque; detalle: string;
  /** Fecha de la imagen o de la visita. Las revisiones anteriores a que se pidiera no la tienen. */
  fechaEvidencia: string | null;
  versionTrazado: number; usuario: string; creadaEn: string;
};
export type DocumentoFinca = { id: string; nombre: string; clase: ClaseDocumento; tipoMime: string; bytes: number; huella: string; creadoEn: string };

export type FincaDetalle = FincaResumen & {
  anioSiembra: number | null;
  tenencia: Tenencia | null;
  referenciaTenencia: string | null;
  versionTrazado: number;
  revisiones: RevisionBosque[];
  /** Lo que llega como null es porque el rol no lo puede ver. */
  documentos: DocumentoFinca[] | null;
  vecinas: { id: string; codigo: string; hectareas: number; proporcion: number; geometria: Geometria }[];
  entregas: RecepcionResumen[] | null;
  alcance: { lotes: { id: string; codigo: string; gramos: Gramos }[]; embarques: { id: string; codigo: string; estado: EstadoEmbarque; gramos: Gramos }[] };
};

export type ProductorResumen = {
  id: string; codigo: string; identificacion: string; nombre: string; telefono: string | null;
  canton: string; sector: string; fincas: number; hectareas: number; entregadoGramos: Gramos; porPagarCentavos: number | null;
};
export type ProductorDetalle = ProductorResumen & { listaFincas: FincaResumen[]; entregas: RecepcionResumen[] | null };

export type EstadoPago = 'PENDIENTE' | 'PAGADA' | 'ANULADA';
export type RecepcionResumen = {
  id: string; codigo: string; fecha: string; creadaEn: string;
  finca: { id: string; codigo: string; nombre: string };
  productor: { id: string; nombre: string };
  lote: { id: string; codigo: string };
  estadoGrano: EstadoGrano; netoGramos: Gramos; grado: Grado | null; conAnalisis: boolean;
  totalCentavos: number; estadoPago: EstadoPago; origenVerificado: boolean;
};
export type RecepcionDetalle = RecepcionResumen & {
  sacos: number; brutoGramos: Gramos; taraGramos: Gramos; analisis: AnalisisCalidad | null;
  liquidacion: Liquidacion; precioBaseCentavos: number; variedad: Variedad;
  motivoExcesoCupo: string | null; metodoPago: MetodoPago | null; referenciaPago: string | null;
  pagadaEn: string | null; motivoAnulacion: string | null; recibo: string; usuario: string;
};

export type Precio = { id: string; variedad: Variedad; estado: EstadoGrano; centavosQuintal: number; desde: string };

export type LoteResumen = {
  id: string; codigo: string; variedad: Variedad; estado: EstadoGrano; destino: Destino;
  saldoGramos: Gramos; humedad: number | null; ubicacion: string | null; creadoEn: string;
  fincas: number; fincasSinHabilitar: number;
};
export type OrigenDeLote = { finca: { id: string; codigo: string; nombre: string }; productor: string; gramos: Gramos; estado: Habilitacion['estado'] };
export type MovimientoLote = {
  id: string; tipo: TipoMovimiento; gramos: Gramos; entra: boolean; motivo: string | null; usuario: string; creadoEn: string;
  otro: { tipo: 'lote' | 'embarque' | 'recepcion'; id: string; codigo: string } | null;
};
export type LoteDetalle = LoteResumen & { origenes: OrigenDeLote[]; movimientos: MovimientoLote[] };

export const TIPOS_MOVIMIENTO = {
  RECEPCION: 'Compra', ANULACION: 'Compra anulada', SECADO: 'Secado', MERMA_SECADO: 'Agua perdida al secar',
  MEZCLA: 'Mezcla', DIVISION: 'División', MERMA: 'Merma', EMBARQUE: 'Al embarque', RETIRO_EMBARQUE: 'Devuelto del embarque',
} as const;
export type TipoMovimiento = keyof typeof TIPOS_MOVIMIENTO;

export type EmbarqueResumen = {
  id: string; codigo: string; destino: Destino; comprador: string | null; paisDestino: string | null;
  estado: EstadoEmbarque; gramos: Gramos; fincas: number; creadoEn: string; cerradoEn: string | null; despachadoEn: string | null; entregadoEn: string | null;
  /** Hasta dónde llegó el viaje. Es null antes de despachar. */
  etapa: EtapaRuta | null;
  /** Fincas que dejaron de estar habilitadas después de cerrar el embarque. */
  fincasEnRiesgo: number;
};
export type Hito = { id: string; etapa: EtapaViaje; lugar: string | null; nota: string | null; ocurridoEn: string; registradoPor: string };
export type Entrega = { gramosRecibidos: Gramos; recibidoPor: string; observacion: string | null; confirmadaPor: 'COMPRADOR' | 'ORGANIZACION' };
export type Viaje = { puertoSalida: PuertoDeSalida | null; puertoDestino: PuertoDeDestino | null; buque: string | null; hitos: Hito[]; entrega: Entrega | null };
export type EmbarqueDetalle = EmbarqueResumen & {
  viaje: Viaje | null;
  contrato: string | null; contenedor: string | null; referenciaDds: string | null;
  huella: string | null; codigoPublico: string | null;
  lotes: { id: string; codigo: string; variedad: Variedad; gramos: Gramos; humedad: number | null }[];
  /** `periodo` va de la primera a la última compra de la finca que está en el embarque. */
  origenes: (OrigenDeLote & { hectareas: number; geometria: Geometria | null; periodo: PeriodoDeProduccion })[];
  revision: { puntos: Comprobacion[]; puedeCerrar: boolean } | null;
};

export type NodoRastro = {
  id: string; tipo: 'finca' | 'lote' | 'embarque'; codigo: string; nombre: string; detalle: string;
  gramos: Gramos; alerta: string | null; nivel: number;
};
export type Rastro = { raiz: string; nodos: NodoRastro[]; enlaces: { de: string; a: string; gramos: Gramos }[] };

export type EnCamino = Pick<EmbarqueResumen, 'id' | 'codigo' | 'destino' | 'paisDestino' | 'gramos' | 'etapa'> & { despachadoEn: string; ultimaNoticia: string };
export type Pendiente = { clave: string; titulo: string; detalle: string; cantidad: number; ruta: string; urgente: boolean };
export type Panorama = {
  campana: { nombre: string; desde: string; hasta: string };
  existencias: { baba: Gramos; porSecar: Gramos; listoUe: Gramos; listoNacional: Gramos; enEmbarques: Gramos };
  campanaTotales: { recibidoSeco: Gramos; compras: number; pagadoCentavos: number | null; despachado: Gramos };
  fincas: { habilitadas: number; pendientes: number; bloqueadas: number };
  semanas: { desde: string; verificado: Gramos; sinVerificar: Gramos }[];
  pendientes: Pendiente[];
  enCamino: EnCamino[];
  precios: Precio[] | null;
  /** Lo que ya preparó una organización nueva. Es null desde la primera compra. */
  arranque: { precios: boolean; politica: boolean; equipo: boolean; finca: boolean } | null;
};

export type EstadoAcceso = 'ACTIVO' | 'POR_ESTRENAR' | 'TEMPORAL_VENCIDA' | 'EN_PAUSA' | 'TERMINADO' | 'SIN_ACCESO';
export type UsuarioResumen = {
  id: string; nombre: string; correo: string; rol: Rol; activo: boolean; estado: EstadoAcceso;
  accesoHasta: string | null; ultimoIngreso: string | null; factorActivo: boolean; sesiones: number;
};
export type SesionAbierta = { id: string; ip: string; agente: string; creadaEn: string; actividadEn: string; actual: boolean };
export type IntentoAcceso = { resultado: ResultadoAcceso; ip: string; agente: string; ocurridoEn: string };
export type UsuarioDetalle = UsuarioResumen & { creadoEn: string; sesionesAbiertas: SesionAbierta[]; accesos: IntentoAcceso[]; actividad: EventoRegistro[] };
export type MiCuenta = {
  factorActivo: boolean; factorExigido: boolean; respaldos: number; accesoHasta: string | null;
  sesiones: SesionAbierta[]; accesos: IntentoAcceso[];
};
export type EventoRegistro = {
  secuencia: number; tipo: string; entidad: string; entidadId: string; resumen: string; usuario: string; ocurridoEn: string; huella: string;
};
export type VerificacionRegistro = { integro: boolean; registros: number; rotoEn: number | null; huella: string | null };

export type OrigenPublico = {
  organizacion: string; codigo: string; huella: string; cerradoEn: string; destino: Destino;
  paisDestino: string; gramos: Gramos; fincas: number; productores: number; hectareas: number;
  variedades: Variedad[]; cantones: { nombre: string; gramos: Gramos }[]; zonas: Posicion[];
  guia: string; cantonAcopio: string; estado: 'CERRADO' | 'DESPACHADO' | 'ENTREGADO';
  viaje: (Omit<Viaje, 'hitos' | 'entrega'> & { hitos: Omit<Hito, 'id' | 'registradoPor'>[]; entregadoEn: string | null; confirmadaPor: Entrega['confirmadaPor'] | null }) | null;
};
export type GuiaEncontrada = { tipo: 'embarque' | 'recibo'; guia: string };
/** Dónde está hoy el cacao de una compra: cada parte puede haber seguido otro camino. */
export type ParteDelViaje = { lugar: 'BODEGA' | 'PREPARADO' | 'EN_CAMINO' | 'ENTREGADO'; parte: number; paisDestino: string | null; desde: string | null };
export type ReciboPublico = {
  organizacion: string; canton: string; productor: string; finca: string; recepcion: Omit<RecepcionDetalle, 'recibo' | 'usuario' | 'lote' | 'motivoExcesoCupo'>;
  guia: string; viaje: ParteDelViaje[];
};
