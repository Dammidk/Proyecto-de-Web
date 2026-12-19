import { z } from 'zod';

const interruptor = z.enum(['true', 'false']).transform((v) => v === 'true');

const Esquema = z.object({
  BASE_DE_DATOS: z.url().default('postgres://tendal:tendal@127.0.0.1:5544/tendal'),
  PUERTO: z.coerce.number().int().positive().default(4100),
  /** La cookie de sesión solo viaja por HTTPS. Se apaga únicamente para probar en local sin certificado. */
  COOKIE_SEGURA: interruptor.default(true),
  /** Cifra los secretos del segundo factor. Vive fuera de la base de datos. Cambiarla obliga a todos a activarlo de nuevo. */
  CLAVE_DE_CIFRADO: z.string().min(32, 'Necesita al menos 32 caracteres.').optional(),
  /** Permite que cualquiera cree una organización desde la pantalla de entrada. */
  REGISTRO_ABIERTO: interruptor.default(false),
  /** Cuántos proxies propios hay delante. Con 0 no se cree en las cabeceras X-Forwarded-*. */
  PROXIES_DE_CONFIANZA: z.coerce.number().int().min(0).max(5).default(0),
  CARPETA_WEB: z.string().optional(),
  NIVEL_DE_LOG: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
});

export type Configuracion = z.infer<typeof Esquema>;

export function leerConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  const limpio = Object.fromEntries(Object.entries(entorno).filter(([, v]) => v !== ''));
  const resultado = Esquema.safeParse(limpio);
  if (!resultado.success) throw new Error(`Configuración inválida:\n${z.prettifyError(resultado.error)}`);
  return resultado.data;
}
