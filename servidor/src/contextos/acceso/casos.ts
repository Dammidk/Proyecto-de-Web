import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { CANTONES, CLAVE_MINIMA, POLITICA_INICIAL, revisarClave, type ResultadoAcceso } from '@tendal/nucleo';
import type { Base, Contexto, Transaccion } from '../../plataforma/base.ts';
import { huellaRespaldo, pasoDelCodigo, type Cofre } from '../../plataforma/factor.ts';
import { ErrorHttp, noExiste } from '../../plataforma/http.ts';
import { registrar } from '../../plataforma/registro.ts';
import { cifrarClave, type Procedencia } from '../../plataforma/sesion.ts';

export const correo = z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.'));
export const claveNueva = z.string().min(CLAVE_MINIMA, `La contraseña necesita al menos ${CLAVE_MINIMA} caracteres.`).max(200);
export const nombre = z.string().trim().min(3, 'Escribe el nombre.').max(120);

/** Falla si la contraseña es débil o usa datos de la propia persona. */
export function exigirClaveFuerte(clave: string, persona: { nombre: string; correo: string }, campo: string) {
  const problema = revisarClave(clave, persona);
  if (problema) throw new ErrorHttp(400, 'DATOS_INVALIDOS', problema, { [campo]: problema });
}

export const Organizacion = z.object({ organizacion: nombre, canton: z.enum(CANTONES, 'Elige el cantón.'), nombre, correo, clave: claveNueva });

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

// Contraseñas temporales --------------------------------------------------------------------

const HORAS_TEMPORAL = 72;
export async function claveTemporal(ahora: Date) {
  const clave = randomBytes(9).toString('base64url');
  return { clave, guardar: { claveHash: await cifrarClave(clave), claveTemporalVence: new Date(ahora.getTime() + HORAS_TEMPORAL * 3_600_000) } };
}

/** Cambia la contraseña de una persona por una temporal, le quita la pausa y cierra sus sesiones. */
export async function reponerClave(c: Contexto, id: string, desde = ''): Promise<{ claveTemporal: string }> {
  const { clave, guardar } = await claveTemporal(c.ahora);
  const [u] = await c.sql<{ nombre: string }[]>`
    update usuarios set ${c.sql({ ...guardar, intentosFallidos: 0, bloqueadoHasta: null })} where id = ${id} and organizacion_id = ${c.org} returning nombre`;
  if (!u) throw noExiste('a esa persona');
  await c.sql`delete from sesiones where usuario_id = ${id}`;
  await registrar(c, { tipo: 'usuario.clave', entidad: 'usuario', entidadId: id, resumen: `Dio una contraseña temporal a ${u.nombre}${desde}` });
  return { claveTemporal: clave };
}

// Intentos de entrar ------------------------------------------------------------------------

export const INTENTOS = 5;
export const PAUSA_MINUTOS = 15;

/**
 * Cuenta el intento antes de comprobarlo. Así, cien intentos simultáneos gastan los mismos cinco turnos que
 * cien intentos seguidos. Devuelve false si la cuenta está en pausa.
 */
export async function tomarTurno(sql: Base | Transaccion, usuarioId: string): Promise<boolean> {
  const filas = await sql`
    update usuarios set
      intentos_fallidos = case when bloqueado_hasta is null then intentos_fallidos + 1 else 1 end,
      bloqueado_hasta = case when bloqueado_hasta is null and intentos_fallidos + 1 >= ${INTENTOS} then now() + make_interval(mins => ${PAUSA_MINUTOS}) end
    where id = ${usuarioId} and (bloqueado_hasta is null or bloqueado_hasta <= now()) returning id`;
  return filas.length > 0;
}
/** La contraseña era correcta pero falta el código: se devuelve ese turno, no los que ya se gastaron. */
export const devolverTurno = (sql: Base | Transaccion, usuarioId: string) =>
  sql`update usuarios set intentos_fallidos = greatest(intentos_fallidos - 1, 0), bloqueado_hasta = null where id = ${usuarioId}`;
export const entradaLograda = (sql: Base | Transaccion, usuarioId: string) =>
  sql`update usuarios set intentos_fallidos = 0, bloqueado_hasta = null, ultimo_ingreso = now() where id = ${usuarioId}`;

const DIAS_DE_ACCESOS = 180;
export async function anotarAcceso(sql: Base | Transaccion, u: { id: string; organizacionId: string }, resultado: ResultadoAcceso, de: Procedencia) {
  await sql`delete from accesos where ocurrido_en < now() - make_interval(days => ${DIAS_DE_ACCESOS})`;
  await sql`insert into accesos (organizacion_id, usuario_id, resultado, ip, agente) values (${u.organizacionId}, ${u.id}, ${resultado}, ${de.ip}, ${de.agente})`;
}

/** Si cambió CLAVE_DE_CIFRADO, los secretos guardados ya no se pueden leer. Se dice cómo seguir en vez de fallar sin explicación. */
function abrirSecreto(cofre: Cofre, sellado: string, usuarioId: string): string {
  try { return cofre.abrir(sellado, usuarioId); } catch {
    throw new ErrorHttp(409, 'TELEFONO_DESVINCULADO', 'Tu teléfono dejó de estar vinculado. Entra con un código de respaldo, o pide a Gerencia que quite el código de tu teléfono.');
  }
}

/** Comprueba un código del teléfono o uno de respaldo, y lo gasta en el mismo paso para que no sirva dos veces. */
export async function gastarCodigo(sql: Base | Transaccion, cofre: Cofre, usuarioId: string, codigo: string): Promise<boolean> {
  const [u] = await sql<{ totpSecreto: string | null; totpUltimoPaso: number }[]>`select totp_secreto, totp_ultimo_paso from usuarios where id = ${usuarioId}`;
  if (!u?.totpSecreto) return false;
  const digitos = codigo.replace(/\s/g, '');
  if (/^\d{6}$/.test(digitos)) {
    const paso = pasoDelCodigo(abrirSecreto(cofre, u.totpSecreto, usuarioId), digitos, new Date(), u.totpUltimoPaso);
    if (paso === null) return false;
    return (await sql`update usuarios set totp_ultimo_paso = ${paso} where id = ${usuarioId} and totp_ultimo_paso < ${paso} returning id`).length > 0;
  }
  const huella = huellaRespaldo(codigo);
  return (await sql`
    update usuarios set codigos_respaldo = array_remove(codigos_respaldo, ${huella})
    where id = ${usuarioId} and ${huella} = any(codigos_respaldo) returning id`).length > 0;
}

export const quitarFactor = (sql: Base | Transaccion, usuarioId: string) =>
  sql`update usuarios set totp_activo = false, totp_secreto = null, totp_ultimo_paso = 0, codigos_respaldo = '{}' where id = ${usuarioId}`;
