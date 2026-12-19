import type {
  AnalisisCalidad, EstadoGrano, EstadoPago, Grado, MetodoPago, Precio, RecepcionDetalle, RecepcionResumen, Variedad,
} from '@tendal/nucleo';
import { hoy, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';

type Fila = {
  id: string; codigo: string; fecha: string; creadaEn: string; estadoGrano: EstadoGrano; sacos: number;
  brutoG: number; taraG: number; netoG: number; analisis: AnalisisCalidad | null; grado: Grado | null; origenVerificado: boolean;
  precioBaseCentavos: number; ajusteGradoCentavos: number; premioOrigenCentavos: number; precioFinalCentavos: number;
  descuentoHumedadG: number; descuentoMaterialG: number; pagadoG: number; totalCentavos: number;
  motivoExcesoCupo: string | null; estadoPago: EstadoPago; metodoPago: MetodoPago | null; referenciaPago: string | null;
  pagadaEn: string | null; motivoAnulacion: string | null; recibo: string; usuario: string;
  fincaId: string; fincaCodigo: string; finca: string; variedad: Variedad; productorId: string; productor: string; loteId: string; lote: string;
};

export type FiltroRecepciones = {
  id?: string; fincaId?: string; productorId?: string; desde?: string; hasta?: string; estadoPago?: EstadoPago; limite?: number;
};

async function leer(c: Pick<Contexto, 'sql' | 'org'>, f: FiltroRecepciones): Promise<Fila[]> {
  const { sql } = c;
  return sql<Fila[]>`
    select r.*, u.nombre as usuario, f.codigo as finca_codigo, f.nombre as finca, f.variedad,
      p.id as productor_id, p.nombre as productor, l.codigo as lote
    from recepciones r join fincas f on f.id = r.finca_id join productores p on p.id = f.productor_id
      join lotes l on l.id = r.lote_id join usuarios u on u.id = r.usuario_id
    where r.organizacion_id = ${c.org}
      ${f.id ? sql`and r.id = ${f.id}` : sql``}
      ${f.fincaId ? sql`and r.finca_id = ${f.fincaId}` : sql``}
      ${f.productorId ? sql`and p.id = ${f.productorId}` : sql``}
      ${f.desde ? sql`and r.fecha >= ${f.desde}` : sql``}
      ${f.hasta ? sql`and r.fecha <= ${f.hasta}` : sql``}
      ${f.estadoPago ? sql`and r.estado_pago = ${f.estadoPago}` : sql``}
    order by r.fecha desc, r.creada_en desc limit ${f.limite ?? 300}`;
}

const aResumen = (r: Fila): RecepcionResumen => ({
  id: r.id, codigo: r.codigo, fecha: r.fecha, creadaEn: r.creadaEn,
  finca: { id: r.fincaId, codigo: r.fincaCodigo, nombre: r.finca },
  productor: { id: r.productorId, nombre: r.productor },
  lote: { id: r.loteId, codigo: r.lote },
  estadoGrano: r.estadoGrano, netoGramos: r.netoG, grado: r.grado, conAnalisis: r.analisis !== null,
  totalCentavos: r.totalCentavos, estadoPago: r.estadoPago, origenVerificado: r.origenVerificado,
});

export const cargarRecepciones = async (c: Pick<Contexto, 'sql' | 'org'>, filtro: FiltroRecepciones) => (await leer(c, filtro)).map(aResumen);

export async function detalleRecepcion(c: Pick<Contexto, 'sql' | 'org'>, id: string): Promise<RecepcionDetalle> {
  const [r] = await leer(c, { id });
  if (!r) throw noExiste('esa compra');
  return {
    ...aResumen(r),
    sacos: r.sacos, brutoGramos: r.brutoG, taraGramos: r.taraG, analisis: r.analisis, variedad: r.variedad,
    precioBaseCentavos: r.precioBaseCentavos,
    liquidacion: {
      netoGramos: r.netoG, descuentoHumedadGramos: r.descuentoHumedadG, descuentoMaterialGramos: r.descuentoMaterialG,
      pagadoGramos: r.pagadoG, ajusteGradoCentavos: r.ajusteGradoCentavos, premioOrigenCentavos: r.premioOrigenCentavos,
      precioFinalCentavos: r.precioFinalCentavos, totalCentavos: r.totalCentavos,
    },
    motivoExcesoCupo: r.motivoExcesoCupo, metodoPago: r.metodoPago, referenciaPago: r.referenciaPago,
    pagadaEn: r.pagadaEn, motivoAnulacion: r.motivoAnulacion, recibo: r.recibo, usuario: r.usuario,
  };
}

/** El precio que rige en una fecha para cada variedad y estado del grano. */
export const preciosVigentes = (c: Pick<Contexto, 'sql' | 'org' | 'ahora'>, fecha = hoy(c.ahora)) => c.sql<Precio[]>`
  select distinct on (variedad, estado) id, variedad, estado, centavos_quintal, desde
  from precios where organizacion_id = ${c.org} and desde <= ${fecha}
  order by variedad, estado, desde desc`;
