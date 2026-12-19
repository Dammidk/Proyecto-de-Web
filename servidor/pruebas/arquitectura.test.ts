/** La arquitectura escrita en docs/arquitectura.md, comprobada contra el código: si alguien la rompe, esto falla. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(import.meta.dirname, '..', '..');
const archivos = (carpeta: string): string[] => readdirSync(join(raiz, carpeta), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.tsx?$/.test(f.name)).map((f) => relative(raiz, join(f.parentPath, f.name)).split(sep).join('/'));
const leer = (archivo: string) => readFileSync(join(raiz, archivo), 'utf8');
const importa = (archivo: string) => [...leer(archivo).matchAll(/from '([^']+)'/g)].map((m) => m[1]!);

describe('arquitectura', () => {
  it('el núcleo no conoce infraestructura: ni red, ni base, ni reloj', () => {
    for (const a of archivos('nucleo/src')) {
      expect(importa(a).filter((i) => !i.startsWith('./') && i !== 'polygon-clipping'), a).toEqual([]);
      expect(leer(a), `${a} lee la hora por su cuenta`).not.toMatch(/new Date\(\)|Date\.now\(|Math\.random\(|process\.|fetch\(/);
    }
  });
  it('la web solo comparte con el servidor el núcleo y la API', () => {
    for (const a of archivos('web/src')) expect(importa(a).filter((i) => /servidor|postgres|fastify|^node:/.test(i)), a).toEqual([]);
  });
  it('un contexto lee de otro por sus consultas; solo tres puertas permiten cambiar algo', () => {
    const puertas = ['bodega/libro.ts', 'origen/casos.ts', 'embarques/viaje.ts'];
    for (const a of archivos('servidor/src/contextos')) {
      const ajenos = importa(a).filter((i) => /^\.\.\/[a-z]+\//.test(i)).map((i) => i.slice(3));
      expect(ajenos.filter((i) => !i.endsWith('/consultas.ts') && !puertas.includes(i)), a).toEqual([]);
    }
  });
  it('la plataforma no conoce el negocio', () => {
    for (const a of archivos('servidor/src/plataforma')) expect(importa(a).filter((i) => i.includes('contextos/')), a).toEqual([]);
  });
  it('solo el libro de masa escribe movimientos y saldos, y solo el registro escribe el historial', () => {
    const escriben = (orden: RegExp) => archivos('servidor/src').filter((a) => orden.test(leer(a)));
    expect(escriben(/insert into (movimientos|movimiento_origenes)\b/)).toEqual(['servidor/src/contextos/bodega/libro.ts']);
    expect(escriben(/set saldo_g/)).toEqual(['servidor/src/contextos/bodega/libro.ts']);
    expect(escriben(/insert into eventos\b/)).toEqual(['servidor/src/plataforma/registro.ts']);
  });
});
