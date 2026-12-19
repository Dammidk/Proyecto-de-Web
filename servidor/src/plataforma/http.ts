import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { puede, ReglaIncumplida, type Accion, type PasoPendiente } from '@tendal/nucleo';
import type { Base, Contexto } from './base.ts';
import { LimiteAlcanzado, type PorPersona } from './freno.ts';
import { buscarSesion, type Sesion } from './sesion.ts';

export class ErrorHttp extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly detalles: unknown;
  constructor(estado: number, codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}
export const noExiste = (que: string) => new ErrorHttp(404, 'NO_EXISTE', `No encontramos ${que}.`);

type Entrada<C extends z.ZodType, Q extends z.ZodType> = {
  cuerpo: z.output<C>;
  consulta: z.output<Q>;
  parametros: Record<string, string>;
  peticion: FastifyRequest;
  respuesta: FastifyReply;
  sesion: Sesion;
};
/** CUALQUIERA: basta con tener sesión. PUBLICA: se abre sin cuenta. */
export type Acceso = Accion | 'CUALQUIERA' | 'PUBLICA';
export type RutaConAcceso = { metodo: string; url: string; acceso: Acceso };
declare module 'fastify' {
  interface FastifyContextConfig { acceso?: Acceso }
  interface FastifyInstance { accesos: RutaConAcceso[]; cookieDeSesion: string }
}
type Opciones<C extends z.ZodType, Q extends z.ZodType> = {
  accion: Accion | 'CUALQUIERA'; cuerpo?: C; consulta?: Q; estado?: number;
  /** Si no se indica, lo que cambia datos cuenta como «cambios» y lo que solo mira, en el límite general. */
  limite?: PorPersona;
  /** Pasos pendientes con los que la ruta también funciona. Las demás esperan a que no falte nada. */
  durante?: readonly PasoPendiente[];
};

/** Lo que no se declara, no se abre: una ruta de la API sin acceso definido impide que el servidor arranque. */
export function exigirAccesoDeclarado(app: FastifyInstance) {
  app.decorate('accesos', []);
  app.addHook('onRoute', (r) => {
    if (!r.url.startsWith('/api/') || r.method === 'HEAD') return;
    const acceso = r.config?.acceso;
    if (!acceso) throw new Error(`La ruta ${String(r.method)} ${r.url} no declara quién puede usarla.`);
    app.accesos.push({ metodo: String(r.method), url: r.url, acceso });
  });
}

const UUID = z.uuid();

/** Registra rutas que exigen sesión. Cada petición corre en una transacción con su organización ya fijada. */
export function enrutador(app: FastifyInstance, base: Base) {
  return function ruta<C extends z.ZodType = z.ZodUndefined, Q extends z.ZodType = z.ZodUndefined>(
    metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    opciones: Opciones<C, Q>,
    caso: (c: Contexto, entrada: Entrada<C, Q>) => Promise<unknown>,
  ) {
    const limite = opciones.limite ?? (metodo === 'GET' ? null : 'cambios');
    app.route({
      method: metodo,
      url,
      config: { acceso: opciones.accion },
      handler: async (peticion, respuesta) => {
        const sesion = await exigirSesion(base, peticion);
        peticion.persona = sesion.usuario.id;
        if (limite) await app.frenos.contar(limite, peticion);
        if (sesion.paso && !opciones.durante?.includes(sesion.paso)) {
          throw new ErrorHttp(403, 'PASO_PENDIENTE', 'Antes de seguir, termina de asegurar tu acceso.', { paso: sesion.paso });
        }
        if (opciones.accion !== 'CUALQUIERA' && !puede(sesion.usuario.rol, opciones.accion)) {
          throw new ErrorHttp(403, 'SIN_PERMISO', 'Tu rol no permite hacer esto. Pídeselo a gerencia.');
        }
        const parametros = peticion.params as Record<string, string>;
        for (const [nombre, valor] of Object.entries(parametros)) {
          if (nombre.toLowerCase().endsWith('id') && !UUID.safeParse(valor).success) throw noExiste('lo que buscas');
        }
        const entrada = {
          cuerpo: (opciones.cuerpo ? validar(opciones.cuerpo, peticion.body) : undefined) as z.output<C>,
          consulta: (opciones.consulta ? validar(opciones.consulta, peticion.query) : undefined) as z.output<Q>,
          parametros, peticion, respuesta, sesion,
        };
        const resultado = await base.begin((sql) =>
          caso({ sql, org: sesion.organizacion.id, politica: sesion.politica, usuario: sesion.usuario, ahora: new Date() }, entrada));
        if (respuesta.sent) return respuesta;
        if (opciones.estado) respuesta.code(opciones.estado);
        return resultado ?? null;
      },
    });
  };
}

export async function exigirSesion(base: Base, peticion: FastifyRequest): Promise<Sesion> {
  const sesion = await buscarSesion(base, peticion.cookies[peticion.server.cookieDeSesion]);
  if (!sesion) throw new ErrorHttp(401, 'SIN_SESION', 'Tu sesión terminó. Vuelve a entrar.');
  return sesion;
}

export function validar<T extends z.ZodType>(esquema: T, valor: unknown): z.output<T> {
  const r = esquema.safeParse(valor);
  if (r.success) return r.data;
  const campos: Record<string, string> = {};
  for (const p of r.error.issues) campos[p.path.join('.') || 'general'] ??= p.message;
  throw new ErrorHttp(400, 'DATOS_INVALIDOS', Object.values(campos)[0] ?? 'Revisa los datos.', campos);
}

/** Traduce cualquier fallo a una respuesta uniforme, sin filtrar detalles internos. */
export function instalarErrores(app: FastifyInstance) {
  app.setErrorHandler((error: Error & { statusCode?: number; code?: string; constraint_name?: string }, peticion, respuesta) => {
    const responder = (estado: number, codigo: string, mensaje: string, detalles?: unknown) =>
      respuesta.code(estado).send({ codigo, mensaje, detalles, peticion: peticion.id });
    if (error instanceof ErrorHttp) return responder(error.estado, error.codigo, error.message, error.detalles);
    if (error instanceof ReglaIncumplida) return responder(422, error.codigo, error.message, error.detalles);
    if (error instanceof LimiteAlcanzado) {
      peticion.log.warn({ ip: peticion.ip, limite: error.limite }, 'límite alcanzado');
      respuesta.header('retry-after', error.segundos);
      return responder(429, 'DEMASIADOS_INTENTOS', error.message, { segundos: error.segundos });
    }
    if (error.code === '57014') {
      peticion.log.error(error);
      return responder(503, 'TARDO_DEMASIADO', 'Esto tardó más de lo normal y lo detuvimos. No se guardó nada: vuelve a intentar.');
    }
    if (error.code === '23505') return responder(409, 'YA_EXISTE', 'Ya hay un registro con esos datos.');
    if (error.statusCode === 413) return responder(413, 'ARCHIVO_GRANDE', 'El archivo supera los 5 MB.');
    if (error.statusCode && error.statusCode < 500) return responder(error.statusCode, 'PETICION_INVALIDA', 'No pudimos leer la petición.');
    peticion.log.error(error);
    return responder(500, 'ERROR_INTERNO', `Algo falló de nuestro lado. Si se repite, comparte este código: ${peticion.id}.`);
  });
}
