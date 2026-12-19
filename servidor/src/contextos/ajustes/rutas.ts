import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { dinero, VARIEDADES, type EventoRegistro, type Precio } from '@tendal/nucleo';
import type { Base } from '../../plataforma/base.ts';
import { enrutador } from '../../plataforma/http.ts';
import { registrar, verificarRegistro } from '../../plataforma/registro.ts';

const centavos = z.number().int().min(-100_000).max(100_000);
const cupo = z.number().positive('El cupo debe ser mayor que cero.').max(6000, 'Más de 6000 kg por hectárea no es creíble.');
export const DatosPolitica = z.object({
  gramosPorQuintal: z.number().int().min(40_000, 'Revisa el peso del quintal.').max(60_000, 'Revisa el peso del quintal.'),
  humedadBase: z.number().min(5).max(10),
  toleranciaMaterialExtrano: z.number().min(0).max(5),
  ajustePorGrado: z.object({ grado1: centavos, grado2: centavos, grado3: centavos, fueraDeNorma: centavos }),
  premioOrigenVerificado: centavos.nonnegative(),
  factorBabaSeco: z.number().min(0.2).max(0.6),
  rendimientoSecado: z.object({ minimo: z.number().min(0.1).max(0.9), maximo: z.number().min(0.1).max(0.9) })
    .refine((r) => r.minimo < r.maximo, 'El rendimiento mínimo debe ser menor que el máximo.'),
  cupoKilosPorHectarea: z.object({ NACIONAL: cupo, CCN51: cupo, MIXTO: cupo }),
});
export const DatosPrecio = z.object({
  variedad: z.enum(['NACIONAL', 'CCN51', 'MIXTO'], 'Elige la variedad.'),
  estado: z.enum(['BABA', 'SECO'], 'Elige el estado.'),
  centavosQuintal: z.number('Escribe el precio.').int().positive('Escribe el precio.').max(10_000_000),
  desde: z.iso.date('Elige desde cuándo rige.'),
});

export function rutasAjustes(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);

  ruta('PUT', '/api/politica', { accion: 'ajustes.politica', cuerpo: DatosPolitica }, async (c, { cuerpo }) => {
    await c.sql`update organizaciones set politica = ${c.sql.json(cuerpo)} where id = ${c.org}`;
    await registrar(c, { tipo: 'politica.editada', entidad: 'organizacion', entidadId: c.org, resumen: 'Cambió la política de compra', datos: { antes: c.politica, ahora: cuerpo } });
  });

  ruta('GET', '/api/precios', { accion: 'ver.compras' }, (c) => c.sql<Precio[]>`
    select id, variedad, estado, centavos_quintal, desde from precios where organizacion_id = ${c.org} order by desde desc, variedad, estado limit 400`);
  ruta('POST', '/api/precios', { accion: 'ajustes.precios', cuerpo: DatosPrecio, estado: 201 }, async (c, { cuerpo }) => {
    const [p] = await c.sql<{ id: string }[]>`
      insert into precios ${c.sql({ ...cuerpo, organizacionId: c.org })}
      on conflict (organizacion_id, variedad, estado, desde) do update set centavos_quintal = excluded.centavos_quintal returning id`;
    await registrar(c, {
      tipo: 'precio.fijado', entidad: 'precio', entidadId: p!.id, datos: cuerpo,
      resumen: `Fijó ${VARIEDADES[cuerpo.variedad]} ${cuerpo.estado === 'BABA' ? 'en baba' : 'seco'} a ${dinero(cuerpo.centavosQuintal)} el quintal desde ${cuerpo.desde}`,
    });
  });

  const Pagina = z.object({ antesDe: z.coerce.number().int().positive().optional(), entidadId: z.uuid().optional() });
  ruta('GET', '/api/registro', { accion: 'ver.historial', consulta: Pagina }, (c, { consulta }) => c.sql<EventoRegistro[]>`
    select secuencia, tipo, entidad, entidad_id, resumen, usuario, ocurrido_en, huella from eventos
    where organizacion_id = ${c.org}
      ${consulta.antesDe ? c.sql`and secuencia < ${consulta.antesDe}` : c.sql``}
      ${consulta.entidadId ? c.sql`and entidad_id = ${consulta.entidadId}` : c.sql``}
    order by secuencia desc limit 50`);
  ruta('GET', '/api/registro/verificacion', { accion: 'ver.historial', limite: 'pesadas' }, (c) => verificarRegistro(c));
}
