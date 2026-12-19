/** Última salida cuando nadie de Gerencia puede entrar: se ejecuta en el servidor, junto a la base de datos. */
import { pathToFileURL } from 'node:url';
import type { PoliticaCompra, Rol } from '@tendal/nucleo';
import { conectar, type Base } from '../../plataforma/base.ts';
import { leerConfiguracion } from '../../plataforma/configuracion.ts';
import { quitarFactor, reponerClave } from './casos.ts';

export async function rescatar(base: Base, correo: string): Promise<{ claveTemporal: string } | null> {
  return base.begin(async (sql) => {
    const [u] = await sql<{ id: string; org: string; rol: Rol; politica: PoliticaCompra }[]>`
      select u.id, u.rol, o.id as org, o.politica from usuarios u join organizaciones o on o.id = u.organizacion_id
      where lower(u.correo) = ${correo.trim().toLowerCase()} and u.activo`;
    if (!u) return null;
    // Quien llega hasta aquí pudo perder también el teléfono.
    await quitarFactor(sql, u.id);
    return reponerClave({ sql, org: u.org, politica: u.politica, ahora: new Date(), usuario: { id: u.id, nombre: 'Administración del servidor', rol: u.rol } }, u.id, ' desde el servidor');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const correo = process.argv[2];
  if (!correo) { console.error('Indica el correo: npm run rescatar -- persona@ejemplo.ec'); process.exit(1); }
  const base = conectar(leerConfiguracion().BASE_DE_DATOS, 1);
  const r = await rescatar(base, correo);
  console.log(r ? `Contraseña temporal: ${r.claveTemporal}\nVence en 72 horas y hay que cambiarla al entrar. Si usaba el código del teléfono, quedó desactivado.` : 'No hay una persona activa con ese correo.');
  await base.end();
  process.exitCode = r ? 0 : 1;
}
