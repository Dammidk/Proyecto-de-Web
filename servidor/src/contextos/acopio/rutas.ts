import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Base } from '../../plataforma/base.ts';
import { enrutador } from '../../plataforma/http.ts';
import * as casos from './casos.ts';
import { cargarRecepciones, detalleRecepcion, preciosVigentes } from './consultas.ts';

const Filtro = z.object({
  desde: z.iso.date().optional(),
  hasta: z.iso.date().optional(),
  estadoPago: z.enum(['PENDIENTE', 'PAGADA', 'ANULADA']).optional(),
});

export function rutasAcopio(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);
  ruta('GET', '/api/precios/vigentes', { accion: 'ver.compras' }, (c) => preciosVigentes(c));
  ruta('GET', '/api/recepciones', { accion: 'ver.compras', consulta: Filtro }, (c, { consulta }) => cargarRecepciones(c, consulta));
  ruta('GET', '/api/recepciones/:id', { accion: 'ver.compras' }, (c, { parametros }) => detalleRecepcion(c, parametros.id!));
  ruta('POST', '/api/recepciones', { accion: 'acopio.recibir', cuerpo: casos.DatosRecepcion, estado: 201 }, (c, { cuerpo }) => casos.recibir(c, cuerpo));
  ruta('POST', '/api/recepciones/:id/pago', { accion: 'acopio.pagar', cuerpo: casos.DatosPago }, (c, { cuerpo, parametros }) => casos.pagar(c, parametros.id!, cuerpo));
  ruta('POST', '/api/recepciones/:id/anulacion', { accion: 'acopio.anular', cuerpo: casos.DatosAnulacion }, (c, { cuerpo, parametros }) => casos.anular(c, parametros.id!, cuerpo));
}
