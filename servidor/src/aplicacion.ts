import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import estaticos from '@fastify/static';
import fastify from 'fastify';
import { rutasAcceso } from './contextos/acceso/rutas.ts';
import { rutasAcopio } from './contextos/acopio/rutas.ts';
import { rutasAjustes } from './contextos/ajustes/rutas.ts';
import { rutasBodega } from './contextos/bodega/rutas.ts';
import { rutasEmbarques } from './contextos/embarques/rutas.ts';
import { rutasOrigen } from './contextos/origen/rutas.ts';
import { rutasPanorama } from './contextos/panorama/rutas.ts';
import { rutasPublicas } from './contextos/publico/rutas.ts';
import { rutasRastro } from './contextos/rastro/rutas.ts';
import type { Base } from './plataforma/base.ts';
import type { Configuracion } from './plataforma/configuracion.ts';
import { instalarFrenos } from './plataforma/freno.ts';
import { ErrorHttp, exigirAccesoDeclarado, instalarErrores } from './plataforma/http.ts';
import { nombreDeCookie } from './plataforma/sesion.ts';

const MAPAS = ['https://server.arcgisonline.com', 'https://tile.openstreetmap.org'];
const CINCO_MB = 5 * 1024 * 1024;

export async function crearAplicacion(base: Base, config: Configuracion) {
  if (config.COOKIE_SEGURA && !config.CLAVE_DE_CIFRADO) throw new Error('Configuración inválida: en producción define CLAVE_DE_CIFRADO (mira .env.example).');
  const app = fastify({
    logger: { level: config.NIVEL_DE_LOG, redact: ['req.headers.cookie', 'req.headers.authorization'] },
    genReqId: () => randomUUID().slice(0, 8),
    trustProxy: (_direccion: string, salto: number) => salto < config.PROXIES_DE_CONFIANZA,
    bodyLimit: 1024 * 1024,
    // Quien envía a cuentagotas no ocupa el servidor para siempre. Alcanza para 5 MB con mala señal.
    requestTimeout: 2 * 60_000,
  });
  instalarErrores(app);
  exigirAccesoDeclarado(app);
  app.decorate('cookieDeSesion', nombreDeCookie(config.COOKIE_SEGURA));

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"], objectSrc: ["'none'"],
        imgSrc: ["'self'", 'data:', ...MAPAS], styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'"], connectSrc: ["'self'"], fontSrc: ["'self'", 'data:'],
      },
    },
    // Los servidores de mapas exigen saber de qué sitio viene la petición.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: config.COOKIE_SEGURA,
  });
  // El mapa usa la ubicación si la persona lo pide. Nada más del equipo hace falta.
  app.addHook('onRequest', async (_peticion, respuesta) => { respuesta.header('permissions-policy', 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()'); });
  await app.register(cookie);
  await instalarFrenos(app);

  // La cookie ya es SameSite=Strict; además se rechaza toda escritura que venga de otro sitio.
  app.addHook('onRequest', async (peticion) => {
    if (peticion.method === 'GET' || peticion.method === 'HEAD') return;
    const origen = peticion.headers.origin;
    if (origen && URL.parse(origen)?.host !== peticion.host) throw new ErrorHttp(403, 'ORIGEN_AJENO', 'La petición viene de otro sitio.');
  });
  app.addHook('onSend', async (peticion, respuesta) => {
    if (peticion.url.startsWith('/api/') && !respuesta.hasHeader('cache-control')) respuesta.header('cache-control', 'no-store');
  });
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: CINCO_MB }, (_p, cuerpo, listo) => listo(null, cuerpo));

  app.get('/api/salud', { logLevel: 'warn', config: { acceso: 'PUBLICA', rateLimit: false } }, async () => {
    await base`select 1`;
    return { estado: 'bien' };
  });
  rutasAcceso(app, base, config);
  rutasPanorama(app, base);
  rutasOrigen(app, base);
  rutasAcopio(app, base);
  rutasBodega(app, base);
  rutasEmbarques(app, base);
  rutasRastro(app, base);
  rutasAjustes(app, base);
  rutasPublicas(app, base);

  // Las direcciones que no existen no pasan por los límites de las rutas: aquí se cuentan también.
  const contada = { preHandler: app.rateLimit() };
  const noEncontrada = () => new ErrorHttp(404, 'NO_EXISTE', 'Esa dirección no existe.');
  if (config.CARPETA_WEB) {
    await app.register(estaticos, {
      root: resolve(config.CARPETA_WEB), wildcard: false,
      setHeaders: (r, ruta) => { r.header('cache-control', /[\\/]assets[\\/]/.test(ruta) ? 'public, max-age=31536000, immutable' : 'no-cache'); },
    });
    app.setNotFoundHandler(contada, (peticion, respuesta) => {
      if (peticion.method !== 'GET' || peticion.url.startsWith('/api/') || /\.\w+$/.test(peticion.url.split('?')[0]!)) throw noEncontrada();
      return respuesta.sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler(contada, () => { throw noEncontrada(); });
  }
  return app;
}
