/** Lo que Gerencia maneja del acceso de los demás. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigeSegundoFactor, ReglaIncumplida, ROLES, SEGUNDO_FACTOR, type Rol, type SegundoFactor } from '@tendal/nucleo';
import { hoy, type Base, type Contexto } from '../../plataforma/base.ts';
import { enrutador, ErrorHttp, noExiste } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { claveTemporal, correo, nombre, quitarFactor, reponerClave } from './casos.ts';
import { cargarEquipo, detallePersona } from './consultas.ts';

const accion = 'ajustes.usuarios' as const;
const rol = z.enum(Object.keys(ROLES) as [Rol, ...Rol[]], 'Elige el rol.');
const accesoHasta = z.union([z.literal('').transform(() => null), z.iso.date('Escribe una fecha válida.'), z.null()]).default(null);
const Persona = z.object({ nombre, correo, rol, accesoHasta });
const Cambio = z.object({ nombre, rol, activo: z.boolean(), accesoHasta });
const Seguridad = z.object({ segundoFactor: z.enum(Object.keys(SEGUNDO_FACTOR) as [SegundoFactor, ...SegundoFactor[]]) });

function exigirFechaFutura(c: Contexto, fecha: string | null) {
  if (fecha && fecha < hoy(c.ahora)) throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'La fecha de salida ya pasó.', { accesoHasta: 'Elige hoy o un día posterior.' });
}
/** Busca a la persona dentro de la organización y la reserva mientras se cambia su acceso. */
async function reservar(c: Contexto, id: string, { aUnoMismo = false } = {}) {
  if (id === c.usuario.id && !aUnoMismo) throw new ReglaIncumplida('PROPIO_ACCESO', 'Lo tuyo se cambia en Mi cuenta.');
  const [u] = await c.sql<{ nombre: string; accesoHasta: string | null }[]>`
    select nombre, acceso_hasta from usuarios where id = ${id} and organizacion_id = ${c.org} for update`;
  if (!u) throw noExiste('a esa persona');
  return u;
}
const cerrarSesiones = (c: Contexto, id: string) => c.sql`delete from sesiones where usuario_id = ${id}`;
const anotar = (c: Contexto, id: string, tipo: string, resumen: string, datos?: Record<string, unknown>) =>
  registrar(c, { tipo, entidad: 'usuario', entidadId: id, resumen, ...(datos ? { datos } : {}) });

export function rutasEquipo(app: FastifyInstance, base: Base) {
  const ruta = enrutador(app, base);

  ruta('GET', '/api/usuarios', { accion }, async (c) => (await cargarEquipo(c)).map(({ creadoEn: _, ...u }) => u));
  ruta('GET', '/api/usuarios/:id', { accion }, (c, { parametros, sesion }) => detallePersona(c, parametros.id!, sesion.sesionId));

  ruta('POST', '/api/usuarios', { accion, cuerpo: Persona, estado: 201 }, async (c, { cuerpo }) => {
    exigirFechaFutura(c, cuerpo.accesoHasta);
    const { clave, guardar } = await claveTemporal(c.ahora);
    const [u] = await c.sql<{ id: string }[]>`insert into usuarios ${c.sql({ ...cuerpo, ...guardar, organizacionId: c.org })} returning id`;
    await anotar(c, u!.id, 'usuario.creado', `Dio acceso a ${cuerpo.nombre} como ${ROLES[cuerpo.rol]}${cuerpo.accesoHasta ? ` hasta el ${cuerpo.accesoHasta}` : ''}`, cuerpo);
    return { id: u!.id, claveTemporal: clave };
  });

  ruta('PUT', '/api/usuarios/:id', { accion, cuerpo: Cambio }, async (c, { cuerpo, parametros }) => {
    const id = parametros.id!;
    if (id === c.usuario.id && (!cuerpo.activo || cuerpo.rol !== 'GERENCIA' || cuerpo.accesoHasta)) {
      throw new ReglaIncumplida('PROPIO_ACCESO', 'No puedes quitarte tu propio acceso de gerencia. Pídeselo a otra persona con ese rol.');
    }
    const antes = await reservar(c, id, { aUnoMismo: true });
    if (antes.accesoHasta !== cuerpo.accesoHasta) exigirFechaFutura(c, cuerpo.accesoHasta);
    await c.sql`update usuarios set ${c.sql(cuerpo)} where id = ${id}`;
    if (!cuerpo.activo) await cerrarSesiones(c, id);
    await anotar(c, id, 'usuario.editado', `${cuerpo.activo ? 'Actualizó' : 'Quitó'} el acceso de ${cuerpo.nombre}`, cuerpo);
  });

  ruta('POST', '/api/usuarios/:id/clave', { accion }, async (c, { parametros }) => {
    await reservar(c, parametros.id!);
    return reponerClave(c, parametros.id!);
  });
  ruta('DELETE', '/api/usuarios/:id/pausa', { accion }, async (c, { parametros }) => {
    const u = await reservar(c, parametros.id!);
    await c.sql`update usuarios set intentos_fallidos = 0, bloqueado_hasta = null where id = ${parametros.id!}`;
    await anotar(c, parametros.id!, 'usuario.pausa', `Quitó la pausa a la cuenta de ${u.nombre}`);
  });
  ruta('DELETE', '/api/usuarios/:id/factor', { accion }, async (c, { parametros }) => {
    const u = await reservar(c, parametros.id!);
    await quitarFactor(c.sql, parametros.id!);
    await cerrarSesiones(c, parametros.id!);
    await anotar(c, parametros.id!, 'usuario.factor', `Quitó el código del teléfono de ${u.nombre}`);
  });
  ruta('DELETE', '/api/usuarios/:id/sesiones', { accion }, async (c, { parametros }) => {
    const u = await reservar(c, parametros.id!);
    await cerrarSesiones(c, parametros.id!);
    await anotar(c, parametros.id!, 'usuario.sesiones', `Cerró las sesiones de ${u.nombre}`);
  });

  ruta('PUT', '/api/seguridad', { accion, cuerpo: Seguridad }, async (c, { cuerpo: { segundoFactor } }) => {
    const [yo] = await c.sql<{ totpActivo: boolean }[]>`select totp_activo from usuarios where id = ${c.usuario.id}`;
    if (exigeSegundoFactor(segundoFactor, c.usuario.rol) && !yo!.totpActivo) {
      throw new ReglaIncumplida('PRIMERO_EL_TUYO', 'Activa primero el código de tu teléfono en Mi cuenta. Así compruebas que funciona antes de exigirlo.');
    }
    await c.sql`update organizaciones set segundo_factor = ${segundoFactor} where id = ${c.org}`;
    await registrar(c, { tipo: 'seguridad.editada', entidad: 'organizacion', entidadId: c.org, resumen: `Código del teléfono: ${SEGUNDO_FACTOR[segundoFactor].toLowerCase()}`, datos: { segundoFactor } });
  });
}
