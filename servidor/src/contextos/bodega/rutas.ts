import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Base } from '../../plataforma/base.ts';
import { enrutador } from '../../plataforma/http.ts';
import * as casos from './casos.ts';
import { cargarLotes, detalleLote } from './consultas.ts';

export function rutasBodega(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);
  const accion = 'bodega.mover' as const;
  const Filtro = z.object({ agotados: z.enum(['true', 'false']).optional().transform((v) => v === 'true') });

  ruta('GET', '/api/lotes', { accion: 'CUALQUIERA', consulta: Filtro }, (c, { consulta }) => cargarLotes(c, consulta));
  ruta('GET', '/api/lotes/:id', { accion: 'CUALQUIERA' }, (c, { parametros }) => detalleLote(c, parametros.id!));
  ruta('POST', '/api/lotes/mezcla', { accion, cuerpo: casos.DatosMezcla, estado: 201 }, (c, { cuerpo }) => casos.mezclarLotes(c, cuerpo));
  ruta('POST', '/api/lotes/:id/secado', { accion, cuerpo: casos.DatosSecado, estado: 201 }, (c, { cuerpo, parametros }) => casos.secarLote(c, parametros.id!, cuerpo));
  ruta('POST', '/api/lotes/:id/division', { accion, cuerpo: casos.DatosDivision, estado: 201 }, (c, { cuerpo, parametros }) => casos.dividirLote(c, parametros.id!, cuerpo));
  ruta('POST', '/api/lotes/:id/merma', { accion, cuerpo: casos.DatosMerma }, (c, { cuerpo, parametros }) => casos.registrarMerma(c, parametros.id!, cuerpo));
  ruta('POST', '/api/lotes/:id/destino', { accion, cuerpo: casos.DatosDestino }, (c, { cuerpo, parametros }) => casos.cambiarDestino(c, parametros.id!, cuerpo));
  ruta('POST', '/api/lotes/:id/medicion', { accion, cuerpo: casos.DatosMedicion }, (c, { cuerpo, parametros }) => casos.medirLote(c, parametros.id!, cuerpo));
}
