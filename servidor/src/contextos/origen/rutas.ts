import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Base } from '../../plataforma/base.ts';
import { enrutador, noExiste } from '../../plataforma/http.ts';
import * as casos from './casos.ts';
import { cargarFincas, cargarProductores, detalleFinca, detalleProductor } from './consultas.ts';

export function rutasOrigen(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);
  const editar = 'origen.editar' as const;

  ruta('GET', '/api/productores', { accion: 'ver.productores' }, (c) => cargarProductores(c));
  ruta('GET', '/api/productores/:id', { accion: 'ver.productores' }, (c, { parametros }) => detalleProductor(c, parametros.id!));
  ruta('POST', '/api/productores', { accion: editar, cuerpo: casos.DatosProductor, estado: 201 }, (c, { cuerpo }) => casos.crearProductor(c, cuerpo));
  ruta('PUT', '/api/productores/:id', { accion: editar, cuerpo: casos.DatosProductor }, (c, { cuerpo, parametros }) => casos.editarProductor(c, parametros.id!, cuerpo));

  ruta('GET', '/api/fincas', { accion: 'CUALQUIERA' }, (c) => cargarFincas(c));
  ruta('GET', '/api/fincas/:id', { accion: 'CUALQUIERA' }, (c, { parametros }) => detalleFinca(c, parametros.id!));
  ruta('POST', '/api/fincas', { accion: editar, cuerpo: casos.DatosFincaNueva, estado: 201 }, (c, { cuerpo }) => casos.crearFinca(c, cuerpo));
  ruta('PUT', '/api/fincas/:id', { accion: editar, cuerpo: casos.DatosFincaEditada }, (c, { cuerpo, parametros }) => casos.editarFinca(c, parametros.id!, cuerpo));
  ruta('PUT', '/api/fincas/:id/trazado', { accion: editar, cuerpo: casos.DatosTrazado }, (c, { cuerpo, parametros }) => casos.trazarFinca(c, parametros.id!, cuerpo));
  ruta('POST', '/api/fincas/:id/revisiones', { accion: 'origen.evaluar', cuerpo: casos.DatosRevisionBosque, estado: 201 }, (c, { cuerpo, parametros }) => casos.revisarBosque(c, parametros.id!, cuerpo));

  const consultaDocumento = z.object({ nombre: z.string().min(1).max(200), clase: z.enum(['TENENCIA', 'OTRO']).default('OTRO') });
  ruta('POST', '/api/fincas/:id/documentos', { accion: editar, cuerpo: z.instanceof(Buffer, { error: 'Adjunta un PDF, JPG o PNG.' }), consulta: consultaDocumento, estado: 201 },
    (c, { cuerpo, consulta, parametros }) => casos.adjuntarDocumento(c, parametros.id!, consulta.nombre, cuerpo, consulta.clase));
  ruta('GET', '/api/documentos/:id', { accion: 'ver.documentos', limite: 'pesadas' }, async (c, { parametros, respuesta }) => {
    const [d] = await c.sql<{ nombre: string; tipoMime: string; contenido: Buffer }[]>`
      select nombre, tipo_mime, contenido from documentos where id = ${parametros.id!} and organizacion_id = ${c.org}`;
    if (!d) throw noExiste('ese documento');
    respuesta.header('content-type', d.tipoMime)
      .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(d.nombre)}`)
      .header('cache-control', 'private, no-store');
    return d.contenido;
  });
}
