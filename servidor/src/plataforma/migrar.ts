import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { conectar, type Base } from './base.ts';
import { leerConfiguracion } from './configuracion.ts';

const CARPETA = new URL('../../migraciones/', import.meta.url);
const CANDADO = 710_2026;

/** Aplica en orden los archivos SQL pendientes. Un candado evita que dos instancias migren a la vez. */
export async function migrar(base: Base): Promise<string[]> {
  const archivos = (await readdir(CARPETA)).filter((a) => a.endsWith('.sql')).sort();
  return base.begin(async (sql) => {
    // Una migración puede tardar más que una pantalla.
    await sql`set local statement_timeout = 0`;
    await sql`select pg_advisory_xact_lock(${CANDADO})`;
    await sql`create table if not exists migraciones (archivo text primary key, aplicada_en timestamptz not null default now())`;
    const aplicadas = new Set((await sql<{ archivo: string }[]>`select archivo from migraciones`).map((m) => m.archivo));
    const nuevas = archivos.filter((a) => !aplicadas.has(a));
    for (const archivo of nuevas) {
      await sql.unsafe(await readFile(new URL(archivo, CARPETA), 'utf8'));
      await sql`insert into migraciones (archivo) values (${archivo})`;
    }
    return nuevas;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = conectar(leerConfiguracion().BASE_DE_DATOS, 1);
  const nuevas = await migrar(base);
  console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(', ')}` : 'La base de datos ya está al día.');
  await base.end();
}
