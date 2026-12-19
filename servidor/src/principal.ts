import { crearAplicacion } from './aplicacion.ts';
import { conectar } from './plataforma/base.ts';
import { leerConfiguracion } from './plataforma/configuracion.ts';
import { migrar } from './plataforma/migrar.ts';

const config = leerConfiguracion();
const base = conectar(config.BASE_DE_DATOS);
await migrar(base);
const app = await crearAplicacion(base, config);
await app.listen({ port: config.PUERTO, host: '0.0.0.0' });

// Termina las peticiones en curso antes de soltar la base: un despliegue no corta una compra a la mitad.
for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(senal, async () => {
    await app.close();
    await base.end({ timeout: 5 });
    process.exit(0);
  });
}
