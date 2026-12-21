/** La documentación no puede citar lo que no existe: ni pruebas, ni archivos, ni permisos distintos de los reales. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { puede, type Accion, type Rol } from '@tendal/nucleo';
import { LIMITES, type Limite } from '../src/plataforma/freno.ts';

const raiz = join(import.meta.dirname, '..', '..');
const leer = (archivo: string) => readFileSync(join(raiz, archivo), 'utf8');
/** Solo lo que forma parte del repositorio: puede haber notas personales en la misma carpeta. */
const DOCUMENTOS = [
  'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md',
  ...['negocio', 'casos-de-uso', 'arquitectura', 'seguridad', 'diseno', 'reglas-y-pruebas', 'manual', 'operacion', 'cumplimiento-eudr', 'limitaciones']
    .map((n) => `docs/${n}.md`),
  ...readdirSync(join(raiz, 'docs/decisiones')).map((n) => `docs/decisiones/${n}`),
];
/** Como GitHub: minúsculas, sin signos y con guiones en lugar de espacios. */
const ancla = (titulo: string) => titulo.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

describe('documentación', () => {
  it('todos los enlaces llevan a algo que existe', () => {
    for (const d of DOCUMENTOS) {
      for (const [, destino] of leer(d).matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
        const [archivo, seccion] = destino!.split('#');
        const ruta = archivo ? join(dirname(d), archivo) : d;
        expect(existsSync(join(raiz, ruta)), `${d} → ${destino}`).toBe(true);
        if (seccion) expect([...leer(ruta).matchAll(/^#+ (.+)$/gm)].map((m) => ancla(m[1]!)), `${d} → ${destino}`).toContain(seccion);
      }
    }
  });
  it('toda prueba citada existe', () => {
    const pruebas = ['nucleo/pruebas', 'servidor/pruebas'].flatMap((c) => readdirSync(join(raiz, c)).filter((f) => f.endsWith('.test.ts')).map((f) => leer(`${c}/${f}`))).join('\n');
    const nombres = [...pruebas.matchAll(/\bit\('([^']+)'/g)].map((m) => m[1]!);
    const citadas = [...leer('docs/reglas-y-pruebas.md').matchAll(/\b[NA] `([^`]+)`/g)].map((m) => m[1]!);
    expect(citadas.length).toBeGreaterThan(50);
    // Una cita puede abreviar el nombre: con puntos suspensivos donde sea, o cortándolo al final.
    const existe = (cita: string) => {
      const [inicio, ...resto] = cita.split('…');
      return nombres.some((n) => n.startsWith(inicio!) && n.endsWith(resto.at(-1) ?? ''));
    };
    expect(citadas.filter((c) => !existe(c))).toEqual([]);
  });
  it('toda regla citada en los casos de uso está escrita', () => {
    const escritas = new Set([...leer('docs/reglas-y-pruebas.md').matchAll(/^\| R(\d+) \|/gm)].map((m) => Number(m[1])));
    for (const [, de, a] of leer('docs/casos-de-uso.md').matchAll(/\bR(\d+)(?: a R(\d+))?/g)) {
      for (let n = Number(de); n <= Number(a ?? de); n++) expect(escritas.has(n), `R${n}`).toBe(true);
    }
  });
  it('la tabla de límites dice lo mismo que el código', () => {
    const periodo: Record<number, string> = { 60_000: 'por minuto', 900_000: 'cada 15 minutos', 3_600_000: 'por hora' };
    const filas: Record<Limite, string> = {
      general: 'Todo lo que llega', publica: 'Abrir guías y recibos', adivinable: 'Enviar una contraseña o un código', organizaciones: 'Crear organizaciones',
      errores: 'Contraseñas y códigos **equivocados**', clave: 'Operaciones que piden la contraseña actual', cambios: 'Guardar, cambiar o borrar', pesadas: 'Descargar expedientes',
    };
    const texto = leer('docs/seguridad.md').split('\n');
    for (const [cual, { max, timeWindow }] of Object.entries(LIMITES)) {
      const fila = texto.find((l) => l.startsWith(`| ${filas[cual as Limite]}`));
      expect(fila?.split('|').at(-2)?.trim(), cual).toBe(`${max} ${periodo[timeWindow]}`);
    }
  });
  it('la tabla de permisos dice lo mismo que el código', () => {
    const roles: Rol[] = ['GERENCIA', 'CAMPO', 'ACOPIO', 'CAJA', 'BODEGA', 'CONSULTA'];
    const filas: Record<string, Accion[]> = {
      'Ver compras, precios y pagos': ['ver.compras'],
      'Ver cédula y teléfono de productores': ['ver.productores'],
      'Abrir documentos de tenencia': ['ver.documentos'],
      'Descargar expedientes, ver el historial': ['ver.expediente', 'ver.historial'],
      'Registrar y evaluar fincas': ['origen.editar', 'origen.evaluar'],
      'Pesar y comprar': ['acopio.recibir'],
      Pagar: ['acopio.pagar'],
      'Mover lotes, preparar y despachar embarques, reportar el viaje': ['bodega.mover', 'embarque.preparar', 'embarque.despachar'],
      'Cerrar y anular embarques, anular compras, autorizar excesos': ['embarque.cerrar', 'acopio.anular', 'acopio.exceder-cupo'],
      'Precios, política y equipo': ['ajustes.precios', 'ajustes.politica', 'ajustes.usuarios'],
    };
    const texto = leer('docs/reglas-y-pruebas.md');
    for (const [titulo, acciones] of Object.entries(filas)) {
      const fila = texto.split('\n').find((l) => l.startsWith(`| ${titulo} |`));
      const marcas = fila!.split('|').slice(2, 8).map((c) => c.trim() === '✓');
      for (const accion of acciones) expect(roles.map((r) => puede(r, accion)), `${titulo}: ${accion}`).toEqual(marcas);
    }
  });
});
