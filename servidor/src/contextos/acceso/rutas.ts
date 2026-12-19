import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { CANTONES, POLITICA_INICIAL, ReglaIncumplida, ROLES, type Rol, type UsuarioResumen } from '@tendal/nucleo';
import type { Base, Contexto } from '../../plataforma/base.ts';
import type { Configuracion } from '../../plataforma/configuracion.ts';
import { enrutador, ErrorHttp, exigirSesion, noExiste, validar } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { abrirSesion, buscarSesion, cerrarSesion, cifrarClave, claveCorrecta, COOKIE, DURACION_SESION_MS } from '../../plataforma/sesion.ts';

const correo = z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.'));
const claveNueva = z.string().min(10, 'La contraseña necesita al menos 10 caracteres.').max(200);
const nombre = z.string().trim().min(3, 'Escribe el nombre.').max(120);
const rol = z.enum(Object.keys(ROLES) as [Rol, ...Rol[]], 'Elige el rol.');

const Entrada = z.object({ correo, clave: z.string().min(1, 'Escribe tu contraseña.').max(200) });
const Organizacion = z.object({ organizacion: nombre, canton: z.enum(CANTONES, 'Elige el cantón.'), nombre, correo, clave: claveNueva });

export async function crearOrganizacion(base: Base, d: z.output<typeof Organizacion>, ahora = new Date()) {
  const claveHash = await cifrarClave(d.clave);
  return base.begin(async (sql) => {
    const [o] = await sql<{ id: string }[]>`insert into organizaciones (nombre, canton, politica) values (${d.organizacion}, ${d.canton}, ${sql.json(POLITICA_INICIAL)}) returning id`;
    const [u] = await sql<{ id: string }[]>`
      insert into usuarios (organizacion_id, nombre, correo, clave_hash, rol) values (${o!.id}, ${d.nombre}, ${d.correo}, ${claveHash}, 'GERENCIA') returning id`;
    await registrar({ sql, org: o!.id, politica: POLITICA_INICIAL, usuario: { id: u!.id, nombre: d.nombre, rol: 'GERENCIA' }, ahora },
      { tipo: 'organizacion.creada', entidad: 'organizacion', entidadId: o!.id, resumen: `Creó la organización ${d.organizacion}` });
    return { organizacionId: o!.id, usuarioId: u!.id };
  });
}

const claveTemporal = () => randomBytes(9).toString('base64url');

/** Cambia la contraseña de una persona por una temporal y cierra sus sesiones. */
export async function reponerClave(c: Contexto, id: string, desde = ''): Promise<{ claveTemporal: string }> {
  const clave = claveTemporal();
  const [u] = await c.sql<{ nombre: string }[]>`update usuarios set clave_hash = ${await cifrarClave(clave)} where id = ${id} and organizacion_id = ${c.org} returning nombre`;
  if (!u) throw noExiste('a esa persona');
  await c.sql`delete from sesiones where usuario_id = ${id}`;
  await registrar(c, { tipo: 'usuario.clave', entidad: 'usuario', entidadId: id, resumen: `Dio una contraseña nueva a ${u.nombre}${desde}` });
  return { claveTemporal: clave };
}

export function rutasAcceso(app: FastifyInstance, base: Base, config: Configuracion) {
  const ruta = enrutador(app, base);
  const freno = { acceso: 'PUBLICA' as const, rateLimit: { max: 10, timeWindow: '1 minute' } };
  const entregarCookie = (respuesta: FastifyReply, valor: string) =>
    respuesta.setCookie(COOKIE, valor, { httpOnly: true, secure: config.COOKIE_SEGURA, sameSite: 'strict', path: '/', maxAge: DURACION_SESION_MS / 1000 });

  app.get('/api/estado', { config: { acceso: 'PUBLICA' } }, async () => ({ registroAbierto: config.REGISTRO_ABIERTO }));

  app.post('/api/entrar', { config: freno }, async (peticion, respuesta) => {
    const d = validar(Entrada, peticion.body);
    const [u] = await base<{ id: string; claveHash: string }[]>`select id, clave_hash from usuarios where lower(correo) = ${d.correo} and activo`;
    if (!(await claveCorrecta(d.clave, u?.claveHash))) throw new ErrorHttp(401, 'ACCESO_INCORRECTO', 'El correo o la contraseña no coinciden.');
    const valor = await abrirSesion(base, u!.id);
    entregarCookie(respuesta, valor);
    return buscarSesion(base, valor);
  });

  app.post('/api/organizaciones', { config: freno }, async (peticion, respuesta) => {
    if (!config.REGISTRO_ABIERTO) throw new ErrorHttp(403, 'REGISTRO_CERRADO', 'Esta instalación no admite organizaciones nuevas.');
    const { usuarioId } = await crearOrganizacion(base, validar(Organizacion, peticion.body));
    const valor = await abrirSesion(base, usuarioId);
    entregarCookie(respuesta, valor).code(201);
    return buscarSesion(base, valor);
  });

  app.post('/api/salir', { config: { acceso: 'PUBLICA' } }, async (peticion, respuesta) => {
    await cerrarSesion(base, peticion.cookies[COOKIE]);
    respuesta.clearCookie(COOKIE, { path: '/' }).code(204);
  });

  app.get('/api/sesion', { config: { acceso: 'CUALQUIERA' } }, async (peticion) => exigirSesion(base, peticion));

  const CambioClave = z.object({ actual: z.string().min(1, 'Escribe tu contraseña actual.'), nueva: claveNueva });
  ruta('POST', '/api/clave', { accion: 'CUALQUIERA', cuerpo: CambioClave }, async (c, { cuerpo }) => {
    const [u] = await c.sql<{ claveHash: string }[]>`select clave_hash from usuarios where id = ${c.usuario.id} for update`;
    if (!(await claveCorrecta(cuerpo.actual, u?.claveHash))) throw new ErrorHttp(400, 'CLAVE_INCORRECTA', 'La contraseña actual no coincide.', { actual: 'No coincide.' });
    await c.sql`update usuarios set clave_hash = ${await cifrarClave(cuerpo.nueva)} where id = ${c.usuario.id}`;
    await c.sql`delete from sesiones where usuario_id = ${c.usuario.id}`;
    await registrar(c, { tipo: 'usuario.clave', entidad: 'usuario', entidadId: c.usuario.id, resumen: 'Cambió su contraseña' });
  });

  const accion = 'ajustes.usuarios' as const;
  ruta('GET', '/api/usuarios', { accion }, (c) => c.sql<UsuarioResumen[]>`
    select id, nombre, correo, rol, activo from usuarios where organizacion_id = ${c.org} order by activo desc, nombre`);

  ruta('POST', '/api/usuarios', { accion, cuerpo: z.object({ nombre, correo, rol }), estado: 201 }, async (c, { cuerpo }) => {
    const clave = claveTemporal();
    const [u] = await c.sql<{ id: string }[]>`insert into usuarios ${c.sql({ ...cuerpo, organizacionId: c.org, claveHash: await cifrarClave(clave) })} returning id`;
    await registrar(c, { tipo: 'usuario.creado', entidad: 'usuario', entidadId: u!.id, resumen: `Dio acceso a ${cuerpo.nombre} como ${ROLES[cuerpo.rol]}`, datos: cuerpo });
    return { id: u!.id, claveTemporal: clave };
  });

  ruta('POST', '/api/usuarios/:id/clave', { accion }, async (c, { parametros }) => {
    const id = parametros.id!;
    if (id === c.usuario.id) throw new ReglaIncumplida('PROPIA_CLAVE', 'La tuya se cambia en Mi contraseña.');
    return reponerClave(c, id);
  });

  ruta('PUT', '/api/usuarios/:id', { accion, cuerpo: z.object({ nombre, rol, activo: z.boolean() }) }, async (c, { cuerpo, parametros }) => {
    const id = parametros.id!;
    if (id === c.usuario.id && (!cuerpo.activo || cuerpo.rol !== 'GERENCIA')) {
      throw new ReglaIncumplida('PROPIO_ACCESO', 'No puedes quitarte tu propio acceso de gerencia. Pídeselo a otra persona con ese rol.');
    }
    const [u] = await c.sql`update usuarios set ${c.sql(cuerpo)} where id = ${id} and organizacion_id = ${c.org} returning id`;
    if (!u) throw noExiste('a esa persona');
    if (!cuerpo.activo) await c.sql`delete from sesiones where usuario_id = ${id}`;
    await registrar(c, { tipo: 'usuario.editado', entidad: 'usuario', entidadId: id, resumen: `${cuerpo.activo ? 'Actualizó' : 'Desactivó'} el acceso de ${cuerpo.nombre}`, datos: cuerpo });
  });
}
