import type { FastifyInstance } from 'fastify';
import { geojsonEuropeo, type EstadoFinca, type Geometria, type PeriodoDeProduccion } from '@tendal/nucleo';
import type { Base } from '../../plataforma/base.ts';
import { enrutador, noExiste } from '../../plataforma/http.ts';
import * as casos from './casos.ts';
import { cargarEmbarques, detalleEmbarque } from './consultas.ts';
import * as viaje from './viaje.ts';

export function rutasEmbarques(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);
  const preparar = 'embarque.preparar' as const;
  const cerrar = 'embarque.cerrar' as const;
  const despachar = 'embarque.despachar' as const;

  ruta('GET', '/api/embarques', { accion: 'CUALQUIERA' }, (c) => cargarEmbarques(c));
  ruta('GET', '/api/embarques/:id', { accion: 'CUALQUIERA' }, (c, { parametros }) => detalleEmbarque(c, parametros.id!));
  ruta('POST', '/api/embarques', { accion: preparar, cuerpo: casos.DatosEmbarque, estado: 201 }, (c, { cuerpo }) => casos.crearEmbarque(c, cuerpo));
  ruta('PUT', '/api/embarques/:id', { accion: preparar, cuerpo: casos.DatosEmbarqueEditado }, (c, { cuerpo, parametros }) => casos.editarEmbarque(c, parametros.id!, cuerpo));
  ruta('POST', '/api/embarques/:id/lotes', { accion: preparar, cuerpo: casos.DatosCarga }, (c, { cuerpo, parametros }) => casos.cargarLote(c, parametros.id!, cuerpo));
  ruta('DELETE', '/api/embarques/:id/lotes/:loteId', { accion: preparar }, (c, { parametros }) => casos.quitarLote(c, parametros.id!, parametros.loteId!));
  ruta('POST', '/api/embarques/:id/cierre', { accion: cerrar }, (c, { parametros }) => casos.cerrarEmbarque(c, parametros.id!));
  ruta('POST', '/api/embarques/:id/despacho', { accion: despachar, cuerpo: viaje.DatosDespacho }, (c, { cuerpo, parametros }) => viaje.despacharEmbarque(c, parametros.id!, cuerpo));
  ruta('POST', '/api/embarques/:id/hitos', { accion: despachar, cuerpo: viaje.DatosHito, estado: 201 }, (c, { cuerpo, parametros }) => viaje.reportarHito(c, parametros.id!, cuerpo));
  ruta('POST', '/api/embarques/:id/entrega', { accion: despachar, cuerpo: viaje.DatosEntrega }, (c, { cuerpo, parametros }) => viaje.registrarEntrega(c, parametros.id!, cuerpo));
  ruta('POST', '/api/embarques/:id/codigo-entrega', { accion: despachar }, (c, { parametros }) => viaje.renovarCodigo(c, parametros.id!));
  ruta('POST', '/api/embarques/:id/anulacion', { accion: cerrar, cuerpo: casos.DatosMotivo }, (c, { cuerpo, parametros }) => casos.anularEmbarque(c, parametros.id!, cuerpo));

  // Las dos descargas salen del expediente congelado, no del estado actual de las fincas.
  ruta('GET', '/api/embarques/:id/expediente', { accion: 'ver.expediente', limite: 'pesadas' }, async (c, { parametros, respuesta }) => {
    const e = await expedienteDe(c, parametros.id!);
    descarga(respuesta, `${e.codigo}-expediente.json`, 'application/json; charset=utf-8');
    return e.expediente;
  });
  ruta('GET', '/api/embarques/:id/geojson', { accion: 'ver.expediente', limite: 'pesadas' }, async (c, { parametros, respuesta }) => {
    const e = await expedienteDe(c, parametros.id!);
    const { fincas } = JSON.parse(e.expediente) as {
      fincas: {
        codigo: string; productor: string; nombre: string; sector: string; canton: string; hectareas: number; geometria: Geometria;
        productionPeriod?: PeriodoDeProduccion; habilitacion?: EstadoFinca;
      }[];
    };
    descarga(respuesta, `${e.codigo}-fincas.geojson`, 'application/geo+json; charset=utf-8');
    return geojsonEuropeo(fincas.map((f) => ({ ...f, lugar: `${f.nombre}, ${f.sector}, ${f.canton}` })));
  });
}

async function expedienteDe(c: Parameters<typeof detalleEmbarque>[0], id: string) {
  const [e] = await c.sql<{ codigo: string; expediente: string | null }[]>`select codigo, expediente from embarques where id = ${id} and organizacion_id = ${c.org}`;
  if (!e?.expediente) throw noExiste('el expediente: se genera al cerrar el embarque');
  return { codigo: e.codigo, expediente: e.expediente };
}

const descarga = (respuesta: import('fastify').FastifyReply, nombre: string, tipo: string) =>
  respuesta.header('content-type', tipo).header('content-disposition', `attachment; filename="${nombre}"`).header('cache-control', 'private, no-store');
