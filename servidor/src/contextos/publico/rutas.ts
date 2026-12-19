import type { FastifyInstance } from 'fastify';
import { centro, type Geometria, type OrigenPublico, type ReciboPublico, type Variedad } from '@tendal/nucleo';
import type { Base } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { detalleRecepcion } from '../acopio/consultas.ts';

/** Dos decimales de grado son cerca de un kilómetro: muestra la zona sin señalar la casa de nadie. */
const difuminar = (n: number) => Number(n.toFixed(2));

type Expediente = {
  embarque: { codigo: string; destino: 'UE' | 'NACIONAL'; paisDestino: string; cerradoEn: string };
  organizacion: { nombre: string };
  producto: { gramos: number };
  fincas: { canton: string; gramos: number; hectareas: number; identificacion: string; variedad: Variedad; geometria: Geometria | null }[];
};

/** Páginas que se abren con un QR, sin cuenta. Nunca incluyen nombres, cédulas ni ubicaciones exactas de terceros. */
export function rutasPublicas(app: FastifyInstance, base: Base) {
  const config = { acceso: 'PUBLICA' as const, rateLimit: { max: 60, timeWindow: '1 minute' } };

  app.get<{ Params: { codigo: string } }>('/api/publico/origen/:codigo', { config }, async (peticion): Promise<OrigenPublico> => {
    const [e] = await base<{ expediente: string; huella: string }[]>`
      select expediente, huella from embarques where codigo_publico = ${peticion.params.codigo} and estado in ('CERRADO', 'DESPACHADO')`;
    if (!e) throw noExiste('ese embarque');
    const x = JSON.parse(e.expediente) as Expediente;
    const cantones = new Map<string, number>();
    for (const f of x.fincas) cantones.set(f.canton, (cantones.get(f.canton) ?? 0) + f.gramos);
    const zonas = new Map(x.fincas.filter((f) => f.geometria).map((f) => {
      const [lon, lat] = centro(f.geometria!);
      return [`${difuminar(lon)},${difuminar(lat)}`, [difuminar(lon), difuminar(lat)] as [number, number]];
    }));
    return {
      organizacion: x.organizacion.nombre, codigo: x.embarque.codigo, huella: e.huella, cerradoEn: x.embarque.cerradoEn,
      destino: x.embarque.destino, paisDestino: x.embarque.paisDestino, gramos: x.producto.gramos, fincas: x.fincas.length,
      productores: new Set(x.fincas.map((f) => f.identificacion)).size,
      hectareas: Number(x.fincas.reduce((s, f) => s + f.hectareas, 0).toFixed(1)),
      variedades: [...new Set(x.fincas.map((f) => f.variedad))],
      cantones: [...cantones].map(([nombre, gramos]) => ({ nombre, gramos })).sort((a, b) => b.gramos - a.gramos),
      zonas: [...zonas.values()],
    };
  });

  app.get<{ Params: { recibo: string } }>('/api/publico/recibo/:recibo', { config }, async (peticion): Promise<ReciboPublico> => {
    const [r] = await base<{ id: string; organizacionId: string; organizacion: string; canton: string }[]>`
      select r.id, r.organizacion_id, o.nombre as organizacion, o.canton from recepciones r join organizaciones o on o.id = r.organizacion_id
      where r.recibo = ${peticion.params.recibo}`;
    if (!r) throw noExiste('ese recibo');
    const { recibo: _r, usuario: _u, lote: _l, motivoExcesoCupo: _m, ...recepcion } = await base.begin((sql) => detalleRecepcion({ sql, org: r.organizacionId }, r.id));
    return { organizacion: r.organizacion, canton: r.canton, productor: recepcion.productor.nombre, finca: recepcion.finca.nombre, recepcion };
  });
}
