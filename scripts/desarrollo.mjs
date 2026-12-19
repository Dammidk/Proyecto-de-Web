/** Levanta la API y la web juntas, con recarga al guardar. La base de datos va aparte: npm run bd. */
import { spawn } from 'node:child_process';

const procesos = [
  ['npm run dev -w servidor', { COOKIE_SEGURA: 'false' }],
  ['npm run dev -w web', {}],
].map(([orden, entorno]) => spawn(orden, { stdio: 'inherit', shell: true, env: { ...process.env, ...entorno } }));
const cerrar = () => procesos.forEach((p) => p.kill());
for (const p of procesos) p.once('exit', cerrar);
for (const senal of ['SIGINT', 'SIGTERM']) process.once(senal, cerrar);
