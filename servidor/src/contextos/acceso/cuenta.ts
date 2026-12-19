/** Lo que cada persona maneja de su propio acceso. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigeSegundoFactor, ReglaIncumplida, type MiCuenta } from '@tendal/nucleo';
import type { Base, Contexto } from '../../plataforma/base.ts';
import type { Configuracion } from '../../plataforma/configuracion.ts';
import { direccionParaTelefono, huellaRespaldo, nuevoSecreto, nuevosRespaldos, type Cofre } from '../../plataforma/factor.ts';
import { enrutador, ErrorHttp, noExiste } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { abrirSesion, cifrarClave, claveCorrecta, procedencia } from '../../plataforma/sesion.ts';
import { claveNueva, exigirClaveFuerte, gastarCodigo, quitarFactor } from './casos.ts';
import { cargarAccesos, cargarSesiones } from './consultas.ts';
import { entregarCookie } from './ingreso.ts';

const accion = 'CUALQUIERA' as const;
const clave = z.string().min(1, 'Escribe tu contraseña.').max(200);
const codigo = z.string().trim().regex(/^\d{3}\s?\d{3}$/, 'Escribe los seis números.');
const malDato = (campo: string, mensaje: string) => new ErrorHttp(400, 'DATOS_INVALIDOS', mensaje, { [campo]: mensaje });

async function exigirClaveActual(c: Contexto, valor: string, campo: string) {
  const [u] = await c.sql<{ claveHash: string }[]>`select clave_hash from usuarios where id = ${c.usuario.id} for update`;
  if (!(await claveCorrecta(valor, u?.claveHash))) throw malDato(campo, 'No coincide con tu contraseña actual.');
}
async function entregarRespaldos(c: Contexto) {
  const respaldos = nuevosRespaldos();
  await c.sql`update usuarios set codigos_respaldo = ${respaldos.map(huellaRespaldo)} where id = ${c.usuario.id}`;
  return { respaldos };
}
const anotar = (c: Contexto, tipo: string, resumen: string) => registrar(c, { tipo, entidad: 'usuario', entidadId: c.usuario.id, resumen });

export function rutasCuenta(app: FastifyInstance, base: Base, config: Configuracion, cofre: Cofre) {
  const ruta = enrutador(app, base);

  ruta('GET', '/api/mi-cuenta', { accion }, async (c, { sesion }): Promise<MiCuenta> => {
    const [u] = await c.sql<Pick<MiCuenta, 'factorActivo' | 'respaldos' | 'accesoHasta'>[]>`
      select totp_activo as factor_activo, cardinality(codigos_respaldo) as respaldos, acceso_hasta from usuarios where id = ${c.usuario.id}`;
    return {
      ...u!, factorExigido: exigeSegundoFactor(sesion.organizacion.segundoFactor, c.usuario.rol),
      sesiones: await cargarSesiones(c, c.usuario.id, sesion.sesionId), accesos: await cargarAccesos(c, c.usuario.id),
    };
  });

  const CambioClave = z.object({ actual: clave, nueva: claveNueva });
  ruta('POST', '/api/mi-cuenta/clave', { accion, cuerpo: CambioClave, limite: 'clave', durante: ['CAMBIAR_CLAVE'] }, async (c, { cuerpo, sesion, peticion, respuesta }) => {
    await exigirClaveActual(c, cuerpo.actual, 'actual');
    if (cuerpo.nueva === cuerpo.actual) throw malDato('nueva', 'Debe ser distinta de la actual.');
    exigirClaveFuerte(cuerpo.nueva, sesion.usuario, 'nueva');
    const [u] = await c.sql<{ totpActivo: boolean }[]>`
      update usuarios set clave_hash = ${await cifrarClave(cuerpo.nueva)}, clave_temporal_vence = null where id = ${c.usuario.id} returning totp_activo`;
    // Se cierra todo lo abierto con la contraseña anterior y se sigue con una sesión nueva en este equipo.
    await c.sql`delete from sesiones where usuario_id = ${c.usuario.id}`;
    await anotar(c, 'usuario.clave', 'Cambió su contraseña');
    entregarCookie(respuesta, await abrirSesion(c.sql, c.usuario.id, procedencia(peticion), u!.totpActivo ? 'VERIFICADO' : 'SIN_FACTOR'), config.COOKIE_SEGURA);
  });

  // Segundo factor: se prepara un secreto, se confirma con un código del teléfono y recién ahí se exige.
  ruta('POST', '/api/mi-cuenta/factor', { accion, durante: ['ACTIVAR_FACTOR'] }, async (c, { sesion }) => {
    const secreto = nuevoSecreto();
    const [u] = await c.sql`
      update usuarios set totp_secreto = ${cofre.cerrar(secreto, c.usuario.id)}, totp_ultimo_paso = 0 where id = ${c.usuario.id} and not totp_activo returning id`;
    if (!u) throw new ReglaIncumplida('FACTOR_ACTIVO', 'Ya tienes activo el código del teléfono. Para cambiar de teléfono, quítalo primero.');
    return { secreto, direccion: direccionParaTelefono(secreto, sesion.usuario.correo) };
  });
  ruta('POST', '/api/mi-cuenta/factor/confirmacion', { accion, cuerpo: z.object({ codigo }), limite: 'clave', durante: ['ACTIVAR_FACTOR'] }, async (c, { cuerpo, sesion }) => {
    const [u] = await c.sql`select 1 from usuarios where id = ${c.usuario.id} and not totp_activo and totp_secreto is not null for update`;
    if (!u) throw new ReglaIncumplida('SIN_PREPARAR', 'Escanea primero el código con tu teléfono.');
    if (!(await gastarCodigo(c.sql, cofre, c.usuario.id, cuerpo.codigo))) throw malDato('codigo', 'No coincide. Espera el siguiente código y revisa la hora del teléfono.');
    await c.sql`update usuarios set totp_activo = true where id = ${c.usuario.id}`;
    await c.sql`update sesiones set factor_verificado = true where id = ${sesion.sesionId}`;
    await c.sql`delete from sesiones where usuario_id = ${c.usuario.id} and id <> ${sesion.sesionId}`;
    await anotar(c, 'usuario.factor', 'Activó el código de su teléfono');
    return entregarRespaldos(c);
  });
  ruta('POST', '/api/mi-cuenta/factor/respaldos', { accion, cuerpo: z.object({ clave }), limite: 'clave' }, async (c, { cuerpo }) => {
    await exigirClaveActual(c, cuerpo.clave, 'clave');
    const [u] = await c.sql`select 1 from usuarios where id = ${c.usuario.id} and totp_activo`;
    if (!u) throw new ReglaIncumplida('SIN_FACTOR', 'Activa primero el código del teléfono.');
    await anotar(c, 'usuario.factor', 'Generó nuevos códigos de respaldo');
    return entregarRespaldos(c);
  });
  ruta('POST', '/api/mi-cuenta/factor/baja', { accion, cuerpo: z.object({ clave }), limite: 'clave' }, async (c, { cuerpo }) => {
    await exigirClaveActual(c, cuerpo.clave, 'clave');
    await quitarFactor(c.sql, c.usuario.id);
    // Si la organización lo exige, la sesión pasa a pedir que se active en el teléfono nuevo.
    await anotar(c, 'usuario.factor', 'Quitó el código de su teléfono');
  });

  ruta('DELETE', '/api/mi-cuenta/sesiones', { accion }, async (c, { sesion }) => {
    await c.sql`delete from sesiones where usuario_id = ${c.usuario.id} and id <> ${sesion.sesionId}`;
  });
  ruta('DELETE', '/api/mi-cuenta/sesiones/:id', { accion }, async (c, { parametros }) => {
    const [s] = await c.sql`delete from sesiones where id = ${parametros.id!} and usuario_id = ${c.usuario.id} returning id`;
    if (!s) throw noExiste('esa sesión');
  });
}
