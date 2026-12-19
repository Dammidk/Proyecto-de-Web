/** PostgreSQL para desarrollo, sin instalar nada. Guarda los datos en .datos/ y se detiene con Ctrl+C. */
import { existsSync } from 'node:fs';
import EmbeddedPostgres from 'embedded-postgres';

const carpeta = new URL('../.datos/postgres', import.meta.url);
const ruta = decodeURIComponent(carpeta.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const puerto = Number(process.env.PUERTO_BD ?? 5544);
const pg = new EmbeddedPostgres({
  databaseDir: ruta, user: 'tendal', password: 'tendal', port: puerto, persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: (e) => console.error(String(e)),
});
const nueva = !existsSync(`${ruta}/PG_VERSION`);
if (nueva) await pg.initialise();
await pg.start();
if (nueva) for (const nombre of ['tendal', 'tendal_pruebas']) await pg.createDatabase(nombre);
console.log(`PostgreSQL listo en 127.0.0.1:${puerto}`);
for (const senal of ['SIGINT', 'SIGTERM']) process.once(senal, async () => { await pg.stop(); process.exit(0); });
setInterval(() => {}, 1 << 30);
