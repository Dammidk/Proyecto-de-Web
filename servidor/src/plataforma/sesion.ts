import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { pasoPendiente, type Rol, type SegundoFactor, type SesionActual } from '@tendal/nucleo';
import { hoy, type Base, type Transaccion } from './base.ts';
import { huellaDe } from './registro.ts';

/** Con el prefijo __Host- el navegador rechaza la cookie si no llega por HTTPS o si la puso un subdominio vecino. */
export const nombreDeCookie = (segura: boolean) => (segura ? '__Host-tendal_sesion' : 'tendal_sesion');
const HORA = 60 * 60 * 1000;
export const DURACION_SESION_MS = 12 * HORA;
/** Una sesión olvidada en el equipo de la bodega se cierra sola. */
export const limiteDeActividad = () => new Date(Date.now() - 2 * HORA);
/** Con la contraseña correcta hay diez minutos para escribir el código. */
const ESPERA_DEL_CODIGO_MS = HORA / 6;
export type Sesion = SesionActual & { sesionId: string };

/** Desde dónde llega una petición. La persona lo ve en su cuenta para reconocer sus equipos. */
export type Procedencia = { ip: string; agente: string };
export const procedencia = (p: FastifyRequest): Procedencia => ({ ip: p.ip, agente: (p.headers['user-agent'] ?? 'Desconocido').slice(0, 250) });

const derivar = (clave: string, sal: Buffer, largo: number, opciones: ScryptOptions) =>
  new Promise<Buffer>((bien, mal) => scrypt(clave.normalize('NFKC'), sal, largo, opciones, (e, r) => (e ? mal(e) : bien(r))));
const COSTO = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function cifrarClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  return `scrypt$${COSTO.N}$${sal.toString('base64url')}$${(await derivar(clave, sal, 32, COSTO)).toString('base64url')}`;
}

/** Sin usuario compara contra una clave ficticia, para que el tiempo de respuesta no revele qué correos existen. */
const FICTICIA = await cifrarClave(randomBytes(24).toString('hex'));
export async function claveCorrecta(clave: string, guardada: string | undefined): Promise<boolean> {
  const [, n, sal, hash] = (guardada ?? FICTICIA).split('$');
  const esperado = Buffer.from(hash!, 'base64url');
  const obtenido = await derivar(clave, Buffer.from(sal!, 'base64url'), esperado.length, { ...COSTO, N: Number(n) });
  return timingSafeEqual(esperado, obtenido) && guardada !== undefined;
}

/** El navegador guarda un valor aleatorio; la base solo su huella. Robar la base no sirve para entrar. */
export async function abrirSesion(sql: Base | Transaccion, usuarioId: string, de: Procedencia, factor: 'SIN_FACTOR' | 'VERIFICADO' | 'FALTA' = 'SIN_FACTOR'): Promise<string> {
  const valor = randomBytes(32).toString('base64url');
  const dura = factor === 'FALTA' ? ESPERA_DEL_CODIGO_MS : DURACION_SESION_MS;
  await sql`delete from sesiones where expira_en < now() or actividad_en < ${limiteDeActividad()}`;
  await sql`
    insert into sesiones (huella, usuario_id, ip, agente, factor_verificado, expira_en)
    values (${huellaDe(valor)}, ${usuarioId}, ${de.ip}, ${de.agente}, ${factor === 'VERIFICADO'}, ${new Date(Date.now() + dura)})`;
  return valor;
}

export async function cerrarSesion(sql: Base, valor: string | undefined): Promise<void> {
  if (valor) await sql`delete from sesiones where huella = ${huellaDe(valor)}`;
}

type FilaSesion = {
  sesionId: string; factorVerificado: boolean; inactiva: boolean;
  id: string; nombre: string; correo: string; rol: Rol; totpActivo: boolean; claveTemporal: boolean;
  orgId: string; organizacion: string; canton: string; segundoFactor: SegundoFactor; politica: SesionActual['politica'];
};
export async function buscarSesion(sql: Base, valor: string | undefined): Promise<Sesion | null> {
  if (!valor) return null;
  const [f] = await sql<FilaSesion[]>`
    select s.id as sesion_id, s.factor_verificado, s.actividad_en < now() - interval '1 minute' as inactiva,
      u.id, u.nombre, u.correo, u.rol, u.totp_activo, u.clave_temporal_vence is not null as clave_temporal,
      o.id as org_id, o.nombre as organizacion, o.canton, o.segundo_factor, o.politica
    from sesiones s join usuarios u on u.id = s.usuario_id join organizaciones o on o.id = u.organizacion_id
    where s.huella = ${huellaDe(valor)} and s.expira_en > now() and s.actividad_en > ${limiteDeActividad()}
      and u.activo and (u.acceso_hasta is null or u.acceso_hasta >= ${hoy()})`;
  if (!f) return null;
  // Basta con anotar la actividad una vez por minuto.
  if (f.inactiva) await sql`update sesiones set actividad_en = now() where id = ${f.sesionId}`;
  return {
    sesionId: f.sesionId,
    usuario: { id: f.id, nombre: f.nombre, correo: f.correo, rol: f.rol },
    organizacion: { id: f.orgId, nombre: f.organizacion, canton: f.canton, segundoFactor: f.segundoFactor },
    politica: f.politica,
    paso: pasoPendiente({ factorActivo: f.totpActivo, factorVerificado: f.factorVerificado, claveTemporal: f.claveTemporal, politica: f.segundoFactor, rol: f.rol }),
  };
}
