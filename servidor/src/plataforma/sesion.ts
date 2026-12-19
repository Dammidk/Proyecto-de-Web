import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { SesionActual } from '@tendal/nucleo';
import type { Base } from './base.ts';
import { huellaDe } from './registro.ts';

export const COOKIE = 'tendal_sesion';
export const DURACION_SESION_MS = 12 * 60 * 60 * 1000;
export type Sesion = SesionActual;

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
export async function abrirSesion(sql: Pick<Base, never> & Base, usuarioId: string): Promise<string> {
  const valor = randomBytes(32).toString('base64url');
  await sql`delete from sesiones where expira_en < now()`;
  await sql`insert into sesiones (huella, usuario_id, expira_en) values (${huellaDe(valor)}, ${usuarioId}, ${new Date(Date.now() + DURACION_SESION_MS)})`;
  return valor;
}

export async function cerrarSesion(sql: Base, valor: string | undefined): Promise<void> {
  if (valor) await sql`delete from sesiones where huella = ${huellaDe(valor)}`;
}

export async function buscarSesion(sql: Base, valor: string | undefined): Promise<Sesion | null> {
  if (!valor) return null;
  const [f] = await sql<(Sesion['usuario'] & { orgId: string; organizacion: string; canton: string; politica: Sesion['politica'] })[]>`
    select u.id, u.nombre, u.correo, u.rol, o.id as org_id, o.nombre as organizacion, o.canton, o.politica
    from sesiones s join usuarios u on u.id = s.usuario_id join organizaciones o on o.id = u.organizacion_id
    where s.huella = ${huellaDe(valor)} and s.expira_en > now() and u.activo`;
  if (!f) return null;
  return {
    usuario: { id: f.id, nombre: f.nombre, correo: f.correo, rol: f.rol },
    organizacion: { id: f.orgId, nombre: f.organizacion, canton: f.canton },
    politica: f.politica,
  };
}
