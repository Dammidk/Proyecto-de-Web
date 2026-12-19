/** Cuánto se puede pedir y en cuánto tiempo. Todos los límites están aquí, para poder leerlos y cambiarlos juntos. */
import limite from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';

const MINUTO = 60_000;

export const LIMITES = {
  /** Todo lo que llega desde una dirección de internet, incluidas las páginas y las direcciones que no existen. */
  general: { max: 600, timeWindow: MINUTO },
  /** Guías y recibos que se abren sin cuenta. */
  publica: { max: 60, timeWindow: MINUTO },
  /** Lo que se puede adivinar probando: contraseñas y códigos. */
  adivinable: { max: 10, timeWindow: MINUTO },
} as const;
export type Limite = keyof typeof LIMITES;

/** Cuántas direcciones distintas se recuerdan por límite. */
const MEMORIA = 20_000;

/** Para la configuración de una ruta: la frena por dirección de internet. */
export const freno = (cual: Limite) => ({ rateLimit: { ...LIMITES[cual], cache: MEMORIA } });

export async function instalarFrenos(app: FastifyInstance) {
  await app.register(limite, { global: true, ...freno('general').rateLimit });
}
