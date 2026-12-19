/** Segundo factor: códigos de seis dígitos que cambian cada 30 segundos (RFC 6238), de respaldo y su custodia. */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt } from 'node:crypto';
import { huellaDe } from './registro.ts';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASO_MS = 30_000;

export function aBase32(datos: Buffer): string {
  let bits = '';
  for (const b of datos) bits += b.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) ?? []).map((g) => BASE32[parseInt(g.padEnd(5, '0'), 2)]).join('');
}
function deBase32(texto: string): Buffer {
  const bits = [...texto].map((l) => BASE32.indexOf(l).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

export const nuevoSecreto = () => aBase32(randomBytes(20));
export const pasoDe = (momento: Date) => Math.floor(momento.getTime() / PASO_MS);

export function codigoEn(secreto: string, paso: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const h = createHmac('sha1', deBase32(secreto)).update(contador).digest();
  const inicio = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * Devuelve el paso que corresponde al código, o null. Tolera un teléfono atrasado o adelantado 30 segundos.
 * Solo acepta pasos posteriores al último usado: un código visto por encima del hombro ya no sirve.
 */
export function pasoDelCodigo(secreto: string, codigo: string, momento: Date, ultimoUsado: number): number | null {
  const actual = pasoDe(momento);
  return [actual - 1, actual, actual + 1].find((p) => p > ultimoUsado && codigoEn(secreto, p) === codigo) ?? null;
}

/** Dirección que el teléfono lee en el código QR. */
export const direccionParaTelefono = (secreto: string, correo: string) =>
  `otpauth://totp/${encodeURIComponent(`Tendal:${correo}`)}?secret=${secreto}&issuer=Tendal&algorithm=SHA1&digits=6&period=30`;

/** Para cuando se pierde el teléfono. Se muestran una vez; la base guarda solo su huella y cada uno sirve una vez. */
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const nuevosRespaldos = () => Array.from({ length: 10 }, () => {
  const t = Array.from({ length: 10 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
  return `${t.slice(0, 5)}-${t.slice(5)}`;
});
export const huellaRespaldo = (codigo: string) => huellaDe(codigo.toLowerCase().replace(/[^a-z0-9]/g, ''));

/**
 * El secreto se guarda cifrado con una clave que vive fuera de la base: quien robe una copia de respaldo
 * no puede generar códigos. La persona entra en el sello, así que un secreto no se puede trasladar a otra.
 */
export function cofre(claveMaestra: string) {
  const clave = Buffer.from(hkdfSync('sha256', claveMaestra, '', 'tendal/segundo-factor', 32));
  return {
    cerrar(texto: string, persona: string): string {
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', clave, iv).setAAD(Buffer.from(persona));
      const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
      return ['v1', iv, c.getAuthTag(), cifrado].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('$');
    },
    abrir(sellado: string, persona: string): string {
      const [, iv, sello, cifrado] = sellado.split('$').map((p) => Buffer.from(p, 'base64url'));
      const d = createDecipheriv('aes-256-gcm', clave, iv!, { authTagLength: 16 }).setAAD(Buffer.from(persona)).setAuthTag(sello!);
      return Buffer.concat([d.update(cifrado!), d.final()]).toString('utf8');
    },
  };
}
export type Cofre = ReturnType<typeof cofre>;
