/** Cuánto se puede pedir y en cuánto tiempo. Todos los límites están aquí, para poder leerlos y cambiarlos juntos. */
import limite from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

export const LIMITES = {
  /** Todo lo que llega desde una dirección de internet, incluidas las páginas y las direcciones que no existen. */
  general: { max: 600, timeWindow: MINUTO },
  /** Guías y recibos que se abren sin cuenta. */
  publica: { max: 60, timeWindow: MINUTO },
  /** Lo que se puede adivinar probando: contraseñas y códigos. */
  adivinable: { max: 10, timeWindow: MINUTO },
  /** Crear organizaciones, si la instalación lo permite. */
  organizaciones: { max: 10, timeWindow: HORA },
  /** Contraseñas y códigos equivocados desde una dirección, sin importar contra qué cuenta. Frena a quien prueba despacio. */
  errores: { max: 30, timeWindow: HORA },
  /** Lo que pide la contraseña actual con la sesión ya abierta. Por persona: cambiar de red no da más oportunidades. */
  clave: { max: 10, timeWindow: 15 * MINUTO },
  /** Todo lo que guarda o borra. Nadie llena dos formularios por segundo; un programa con una sesión robada, sí. */
  cambios: { max: 120, timeWindow: MINUTO },
  /** Lo que obliga a leer mucho: expedientes, linderos, adjuntos, rastreo y verificación del historial. */
  pesadas: { max: 30, timeWindow: MINUTO },
} as const;
export type Limite = keyof typeof LIMITES;

/** Dice cuánto falta, para que nadie tenga que adivinar cuándo volver a probar. */
export class LimiteAlcanzado extends Error {
  readonly limite: Limite;
  readonly segundos: number;
  constructor(limite: Limite, faltaMs: number) {
    const minutos = Math.max(1, Math.ceil(faltaMs / MINUTO));
    super(`Son demasiados intentos seguidos. Espera ${minutos === 1 ? 'un minuto' : `${minutos} minutos`} y vuelve a probar.`);
    this.limite = limite;
    this.segundos = Math.max(1, Math.ceil(faltaMs / 1000));
  }
}

/** Cuántas direcciones distintas se recuerdan por límite. */
const MEMORIA = 20_000;

/** Para la configuración de una ruta: la frena por dirección de internet. */
export const freno = (cual: Limite) => ({
  rateLimit: { ...LIMITES[cual], cache: MEMORIA, errorResponseBuilder: (_peticion: unknown, { ttl }: { ttl: number }) => new LimiteAlcanzado(cual, ttl) },
});

/** Límites que se cuentan dentro de un caso, cuando ya se sabe algo más que la dirección. */
type Contado = 'errores' | PorPersona;
/** Los que llevan la cuenta de una persona con sesión, no de una dirección: en una oficina todos comparten la misma. */
export type PorPersona = 'clave' | 'cambios' | 'pesadas';
export type Frenos = {
  /** Gasta un turno, o falla si no quedan. Se llama antes de comprobar nada, para que probar a la vez no dé más oportunidades. */
  contar(cual: Contado, peticion: FastifyRequest): Promise<void>;
  /** Devuelve el turno: no era un error. */
  devolver(cual: Contado, peticion: FastifyRequest): Promise<void>;
};
declare module 'fastify' {
  interface FastifyInstance { frenos: Frenos }
  /** Quién pide, cuando ya se comprobó su sesión. */
  interface FastifyRequest { persona: string }
}

export async function instalarFrenos(app: FastifyInstance) {
  await app.register(limite, { global: true, ...freno('general').rateLimit });
  app.decorateRequest('persona', '');
  const porPersona = (cual: PorPersona) => app.createRateLimit({ ...freno(cual).rateLimit, keyGenerator: (p) => p.persona });
  const contadores = { errores: app.createRateLimit(freno('errores').rateLimit), clave: porPersona('clave'), cambios: porPersona('cambios'), pesadas: porPersona('pesadas') };
  app.decorate('frenos', {
    async contar(cual, peticion) {
      const r = await contadores[cual](peticion);
      if (!r.isAllowed && r.isExceeded) throw new LimiteAlcanzado(cual, r.ttl);
    },
    async devolver(cual, peticion) { await contadores[cual](peticion, { refund: true }); },
  } satisfies Frenos);
}
