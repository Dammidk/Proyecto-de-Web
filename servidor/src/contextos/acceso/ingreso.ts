/** La puerta: entrar, escribir el código y salir. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { ResultadoAcceso, SesionActual } from '@tendal/nucleo';
import { hoy, type Base } from '../../plataforma/base.ts';
import type { Configuracion } from '../../plataforma/configuracion.ts';
import type { Cofre } from '../../plataforma/factor.ts';
import { freno } from '../../plataforma/freno.ts';
import { ErrorHttp, exigirSesion, validar } from '../../plataforma/http.ts';
import { abrirSesion, buscarSesion, cerrarSesion, claveCorrecta, DURACION_SESION_MS, procedencia, type Sesion } from '../../plataforma/sesion.ts';
import {
  anotarAcceso, correo, crearOrganizacion, devolverTurno, entradaLograda, exigirClaveFuerte, gastarCodigo, INTENTOS, Organizacion, PAUSA_MINUTOS, tomarTurno,
} from './casos.ts';

const Entrada = z.object({ correo, clave: z.string().min(1, 'Escribe tu contraseña.').max(200) });
const Codigo = z.object({ codigo: z.string().trim().min(6, 'Escribe los seis números.').max(20) });
/** El mismo texto para un correo que no existe, una contraseña errada y una cuenta en pausa: ninguno revela nada. */
const incorrecto = (que: string) => new ErrorHttp(401, 'ACCESO_INCORRECTO', `${que} Después de ${INTENTOS} intentos, la cuenta descansa ${PAUSA_MINUTOS} minutos.`);

export const entregarCookie = (respuesta: FastifyReply, valor: string, segura: boolean) =>
  respuesta.setCookie(respuesta.server.cookieDeSesion, valor, { httpOnly: true, secure: segura, sameSite: 'strict', path: '/', maxAge: DURACION_SESION_MS / 1000 });

const paraLaWeb = ({ sesionId: _, ...sesion }: Sesion): SesionActual => sesion;

type Cuenta = { id: string; organizacionId: string; claveHash: string; totpActivo: boolean; claveTemporalVence: string | null; accesoHasta: string | null };

export function rutasIngreso(app: FastifyInstance, base: Base, config: Configuracion, cofre: Cofre) {
  const publica = { acceso: 'PUBLICA' as const };
  const responder = async (respuesta: FastifyReply, valor: string) => {
    entregarCookie(respuesta, valor, config.COOKIE_SEGURA);
    return paraLaWeb((await buscarSesion(base, valor))!);
  };

  app.get('/api/estado', { config: publica }, async () => ({ registroAbierto: config.REGISTRO_ABIERTO }));

  app.post('/api/entrar', { config: { ...publica, ...freno('adivinable') } }, async (peticion, respuesta) => {
    const d = validar(Entrada, peticion.body);
    const de = procedencia(peticion);
    await app.frenos.contar('errores', peticion);
    const [u] = await base<Cuenta[]>`
      select id, organizacion_id, clave_hash, totp_activo, clave_temporal_vence, acceso_hasta from usuarios where lower(correo) = ${d.correo} and activo`;
    const turno = u ? await tomarTurno(base, u.id) : false;
    const correcta = await claveCorrecta(d.clave, u?.claveHash);
    const rechazar = async (resultado: ResultadoAcceso, error: ErrorHttp) => { await anotarAcceso(base, u!, resultado, de); return error; };
    if (!u) throw incorrecto('El correo o la contraseña no coinciden.');
    if (!turno || !correcta) throw await rechazar(turno ? 'CLAVE_ERRADA' : 'EN_PAUSA', incorrecto('El correo o la contraseña no coinciden.'));
    // Desde aquí la persona demostró su contraseña: se le puede decir qué pasa con su acceso.
    await app.frenos.devolver('errores', peticion);
    if (u.claveTemporalVence && new Date(u.claveTemporalVence) < new Date()) {
      throw await rechazar('TEMPORAL_VENCIDA', new ErrorHttp(403, 'TEMPORAL_VENCIDA', 'Tu contraseña temporal venció. Pide otra a Gerencia.'));
    }
    if (u.accesoHasta && u.accesoHasta < hoy()) {
      throw await rechazar('ACCESO_TERMINADO', new ErrorHttp(403, 'ACCESO_TERMINADO', 'Tu acceso terminó en la fecha acordada. Si todavía lo necesitas, pídelo a Gerencia.'));
    }
    await cerrarSesion(base, peticion.cookies[app.cookieDeSesion]);
    if (u.totpActivo) {
      await devolverTurno(base, u.id);
      return responder(respuesta, await abrirSesion(base, u.id, de, 'FALTA'));
    }
    await entradaLograda(base, u.id);
    await anotarAcceso(base, u, 'ENTRO', de);
    return responder(respuesta, await abrirSesion(base, u.id, de));
  });

  app.post('/api/entrar/codigo', { config: { acceso: 'CUALQUIERA', ...freno('adivinable') } }, async (peticion, respuesta) => {
    const sesion = await exigirSesion(base, peticion);
    const { codigo } = validar(Codigo, peticion.body);
    if (sesion.paso !== 'CODIGO') throw new ErrorHttp(409, 'SIN_CODIGO_PENDIENTE', 'Esta sesión no espera un código.');
    const cuenta = { id: sesion.usuario.id, organizacionId: sesion.organizacion.id };
    const de = procedencia(peticion);
    await app.frenos.contar('errores', peticion);
    const turno = await tomarTurno(base, cuenta.id);
    if (!turno || !(await gastarCodigo(base, cofre, cuenta.id, codigo))) {
      await anotarAcceso(base, cuenta, turno ? 'CODIGO_ERRADO' : 'EN_PAUSA', de);
      throw incorrecto('El código no es correcto o ya se usó.');
    }
    await app.frenos.devolver('errores', peticion);
    await entradaLograda(base, cuenta.id);
    await anotarAcceso(base, cuenta, 'ENTRO', de);
    // La sesión provisional se cambia por otra: el valor que existía antes del código deja de servir.
    await cerrarSesion(base, peticion.cookies[app.cookieDeSesion]);
    return responder(respuesta, await abrirSesion(base, cuenta.id, de, 'VERIFICADO'));
  });

  app.post('/api/organizaciones', { config: { ...publica, ...freno('organizaciones') } }, async (peticion, respuesta) => {
    if (!config.REGISTRO_ABIERTO) throw new ErrorHttp(403, 'REGISTRO_CERRADO', 'Esta instalación no admite organizaciones nuevas.');
    const d = validar(Organizacion, peticion.body);
    exigirClaveFuerte(d.clave, d, 'clave');
    const { usuarioId, organizacionId } = await crearOrganizacion(base, d);
    const de = procedencia(peticion);
    await entradaLograda(base, usuarioId);
    await anotarAcceso(base, { id: usuarioId, organizacionId }, 'ENTRO', de);
    respuesta.code(201);
    return responder(respuesta, await abrirSesion(base, usuarioId, de));
  });

  app.post('/api/salir', { config: publica }, async (peticion, respuesta) => {
    await cerrarSesion(base, peticion.cookies[app.cookieDeSesion]);
    respuesta.clearCookie(app.cookieDeSesion, { path: '/', secure: config.COOKIE_SEGURA }).code(204);
  });

  app.get('/api/sesion', { config: { acceso: 'CUALQUIERA' } }, async (peticion) => paraLaWeb(await exigirSesion(base, peticion)));
}
