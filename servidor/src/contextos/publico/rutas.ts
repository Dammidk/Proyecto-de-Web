import type { FastifyInstance } from 'fastify';
import {
  centro, escribirGuia, estaSellado, leerGuia,
  type Destino, type EstadoEmbarque, type Geometria, type GuiaEncontrada, type OrigenPublico, type ParteDelViaje, type PoliticaCompra, type ReciboPublico, type Variedad, type Viaje,
} from '@tendal/nucleo';
import type { Base, Transaccion } from '../../plataforma/base.ts';
import { freno } from '../../plataforma/freno.ts';
import { ErrorHttp, noExiste, validar } from '../../plataforma/http.ts';
import { detalleRecepcion } from '../acopio/consultas.ts';
import { cargarHitos, confirmarEntrega, DatosConfirmacion, devolverIntentoDeEntrega, gastarIntentoDeEntrega } from '../embarques/viaje.ts';

/** Dos decimales de grado son cerca de un kilómetro: muestra la zona sin señalar la casa de nadie. */
const difuminar = (n: number) => Number(n.toFixed(2));

type Expediente = {
  embarque: { codigo: string; destino: Destino; paisDestino: string; cerradoEn: string };
  organizacion: { nombre: string; canton: string };
  producto: { gramos: number };
  fincas: { canton: string; gramos: number; hectareas: number; identificacion: string; variedad: Variedad; geometria: Geometria | null }[];
};
type FilaEmbarque = Pick<Viaje, 'puertoSalida' | 'puertoDestino' | 'buque'> & {
  id: string; organizacionId: string; expediente: string; huella: string; codigoPublico: string; estado: 'CERRADO' | 'DESPACHADO' | 'ENTREGADO';
  entregadoEn: string | null; entregaConfirmadaPor: 'COMPRADOR' | 'ORGANIZACION' | null; politica: PoliticaCompra;
};

function exigirGuia(texto: string): string {
  const guia = leerGuia(texto);
  if (!guia) throw new ErrorHttp(400, 'GUIA_INVALIDA', 'Esa guía está incompleta o mal copiada. Tiene doce caracteres, como 7K3M-9QXP-4WTB.');
  return guia;
}

async function buscarEmbarque(base: Base, texto: string): Promise<FilaEmbarque> {
  const [e] = await base<FilaEmbarque[]>`
    select e.id, e.organizacion_id, e.expediente, e.huella, e.codigo_publico, e.estado, e.puerto_salida, e.puerto_destino, e.buque, e.entregado_en, e.entrega_confirmada_por, o.politica
    from embarques e join organizaciones o on o.id = e.organizacion_id where e.codigo_publico = ${exigirGuia(texto)} and e.estado in ('CERRADO', 'DESPACHADO', 'ENTREGADO')`;
  if (!e) throw noExiste('ese embarque');
  return e;
}

/** Sigue el cacao de una compra: cuánto queda en bodega y cuánto salió, y hacia dónde. Nunca dice a qué comprador. */
async function partesDe(sql: Transaccion, recepcionId: string): Promise<ParteDelViaje[]> {
  const [bodega] = await sql<{ gramos: number }[]>`select coalesce(sum(gramos), 0)::bigint as gramos from composicion_lotes where recepcion_id = ${recepcionId}`;
  const embarques = await sql<{ estado: EstadoEmbarque; paisDestino: string | null; despachadoEn: string | null; entregadoEn: string | null; gramos: number }[]>`
    select e.estado, e.pais_destino, e.despachado_en, e.entregado_en, sum(x.gramos)::bigint as gramos
    from composicion_embarques x join embarques e on e.id = x.embarque_id where x.recepcion_id = ${recepcionId} group by e.id order by e.despachado_en nulls last`;
  const total = bodega!.gramos + embarques.reduce((s, e) => s + e.gramos, 0);
  if (total === 0) return [];
  const partes = embarques.map((e): ParteDelViaje => ({
    lugar: e.estado === 'ENTREGADO' ? 'ENTREGADO' : e.estado === 'DESPACHADO' ? 'EN_CAMINO' : 'PREPARADO', parte: e.gramos / total,
    // Mientras la carga se arma, el destino todavía puede cambiar.
    paisDestino: estaSellado(e.estado) ? e.paisDestino : null, desde: e.entregadoEn ?? e.despachadoEn,
  }));
  if (bodega!.gramos > 0) partes.push({ lugar: 'BODEGA', parte: bodega!.gramos / total, paisDestino: null, desde: null });
  return partes;
}

/** Páginas que se abren con una guía o un QR, sin cuenta. Nunca incluyen nombres, cédulas ni ubicaciones exactas de terceros. */
export function rutasPublicas(app: FastifyInstance, base: Base) {
  const config = { acceso: 'PUBLICA' as const, ...freno('publica') };

  /** Una sola caja para rastrear: la guía puede ser de un embarque o del recibo de un productor. */
  app.get<{ Params: { codigo: string } }>('/api/publico/guia/:codigo', { config }, async (peticion): Promise<GuiaEncontrada> => {
    const guia = exigirGuia(peticion.params.codigo);
    const [r] = await base<{ tipo: GuiaEncontrada['tipo'] }[]>`
      select 'embarque' as tipo from embarques where codigo_publico = ${guia} and estado in ('CERRADO', 'DESPACHADO', 'ENTREGADO')
      union all select 'recibo' from recepciones where recibo = ${guia}`;
    if (!r) throw noExiste('esa guía. Si la acabas de recibir, revisa que esté completa');
    return { tipo: r.tipo, guia: escribirGuia(guia) };
  });

  app.get<{ Params: { codigo: string } }>('/api/publico/origen/:codigo', { config }, async (peticion): Promise<OrigenPublico> => {
    const e = await buscarEmbarque(base, peticion.params.codigo);
    const x = JSON.parse(e.expediente) as Expediente;
    const cantones = new Map<string, number>();
    for (const f of x.fincas) cantones.set(f.canton, (cantones.get(f.canton) ?? 0) + f.gramos);
    const zonas = new Map(x.fincas.filter((f) => f.geometria).map((f) => {
      const [lon, lat] = centro(f.geometria!);
      return [`${difuminar(lon)},${difuminar(lat)}`, [difuminar(lon), difuminar(lat)] as [number, number]];
    }));
    const hitos = e.estado === 'CERRADO' ? [] : await base.begin((sql) => cargarHitos({ sql }, e.id));
    return {
      organizacion: x.organizacion.nombre, codigo: x.embarque.codigo, huella: e.huella, cerradoEn: x.embarque.cerradoEn,
      destino: x.embarque.destino, paisDestino: x.embarque.paisDestino, gramos: x.producto.gramos, fincas: x.fincas.length,
      productores: new Set(x.fincas.map((f) => f.identificacion)).size,
      hectareas: Number(x.fincas.reduce((s, f) => s + f.hectareas, 0).toFixed(1)),
      variedades: [...new Set(x.fincas.map((f) => f.variedad))],
      cantones: [...cantones].map(([nombre, gramos]) => ({ nombre, gramos })).sort((a, b) => b.gramos - a.gramos),
      zonas: [...zonas.values()],
      guia: escribirGuia(e.codigoPublico), cantonAcopio: x.organizacion.canton, estado: e.estado,
      viaje: e.estado === 'CERRADO' ? null : {
        puertoSalida: e.puertoSalida, puertoDestino: e.puertoDestino, buque: e.buque, entregadoEn: e.entregadoEn, confirmadaPor: e.entregaConfirmadaPor,
        hitos: hitos.map(({ etapa, lugar, nota, ocurridoEn }) => ({ etapa, lugar, nota, ocurridoEn })),
      },
    };
  });

  /** El comprador confirma que recibió con el código que le entregó la organización. */
  app.post<{ Params: { codigo: string } }>('/api/publico/origen/:codigo/entrega', { config: { ...config, ...freno('adivinable') } }, async (peticion) => {
    const d = validar(DatosConfirmacion, peticion.body);
    const e = await buscarEmbarque(base, peticion.params.codigo);
    if (e.estado !== 'DESPACHADO') throw new ErrorHttp(409, 'SIN_VIAJE', e.estado === 'ENTREGADO' ? 'Esta entrega ya está confirmada.' : 'Este embarque todavía no ha salido.');
    await app.frenos.contar('errores', peticion);
    await base.begin((sql) => gastarIntentoDeEntrega(sql, e.id));
    try {
      await base.begin((sql) => confirmarEntrega({ sql, org: e.organizacionId, politica: e.politica, ahora: new Date() }, e.id, d));
    } catch (error) {
      // El intento se pierde solo si el código estaba mal, no si faltó explicar el peso.
      if (!(error instanceof ErrorHttp && error.codigo === 'DATOS_INVALIDOS')) {
        await devolverIntentoDeEntrega(base, e.id);
        await app.frenos.devolver('errores', peticion);
      }
      throw error;
    }
    await app.frenos.devolver('errores', peticion);
    return null;
  });

  app.get<{ Params: { recibo: string } }>('/api/publico/recibo/:recibo', { config }, async (peticion): Promise<ReciboPublico> => {
    const guia = exigirGuia(peticion.params.recibo);
    const [r] = await base<{ id: string; organizacionId: string; organizacion: string; canton: string }[]>`
      select r.id, r.organizacion_id, o.nombre as organizacion, o.canton from recepciones r join organizaciones o on o.id = r.organizacion_id where r.recibo = ${guia}`;
    if (!r) throw noExiste('ese recibo');
    return base.begin(async (sql) => {
      const { recibo: _r, usuario: _u, lote: _l, motivoExcesoCupo: _m, ...recepcion } = await detalleRecepcion({ sql, org: r.organizacionId }, r.id);
      return {
        organizacion: r.organizacion, canton: r.canton, productor: recepcion.productor.nombre, finca: recepcion.finca.nombre, recepcion,
        guia: escribirGuia(guia), viaje: recepcion.estadoPago === 'ANULADA' ? [] : await partesDe(sql, r.id),
      };
    });
  });
}
