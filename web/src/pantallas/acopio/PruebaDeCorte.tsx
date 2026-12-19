import { Minus, Plus } from 'lucide-react';
import { clasificar, GRANOS_PRUEBA_DE_CORTE, type AnalisisCalidad } from '@tendal/nucleo';
import { Sello } from '../../piezas/basicas.tsx';

export const CATEGORIAS = [
  { clave: 'fermentados', nombre: 'Fermentados', pista: 'Café, agrietado por dentro' },
  { clave: 'violetas', nombre: 'Violetas', pista: 'Le faltó fermentación' },
  { clave: 'pizarrosos', nombre: 'Pizarrosos', pista: 'Gris y compacto, sin fermentar' },
  { clave: 'mohosos', nombre: 'Mohosos', pista: 'Con moho en el interior' },
] as const;
export type ClaveCorte = (typeof CATEGORIAS)[number]['clave'];
export type Conteo = Record<ClaveCorte, number>;

/** Tabla de corte: cien granos abiertos por la mitad, pintados según lo que se va contando. */
export function TablaDeCorte({ conteo }: { conteo: Conteo }) {
  const granos: string[] = CATEGORIAS.flatMap((c) => Array<string>(Math.max(0, Math.min(100, Math.round(conteo[c.clave])))).fill(c.clave)).slice(0, GRANOS_PRUEBA_DE_CORTE);
  while (granos.length < GRANOS_PRUEBA_DE_CORTE) granos.push('libre');
  return (
    <svg className="corte" viewBox="0 0 300 236" role="img" aria-label={`Tabla de corte: ${CATEGORIAS.map((c) => `${conteo[c.clave]} ${c.nombre.toLowerCase()}`).join(', ')}`}>
      <defs>
        <g id="grano"><path d="M3 10C3 4.500 8 1.500 14 2.200S25 6 25 11 20 19.500 13 19 3 15.500 3 10z" /><path className="corte-veta" d="M6 10.500c3-1.800 5 .8 8-.6s5-.6 8 .6M10 6c1.600 1.600 1.200 3 2.600 4.300M16.500 15.800c.2-2.200 1.600-3.200 1-5.200" /></g>
      </defs>
      {granos.map((g, i) => <use key={i} href="#grano" className={`grano grano-${g}`} x={4 + (i % 10) * 29.600} y={2 + Math.floor(i / 10) * 23.400} />)}
    </svg>
  );
}

export function PruebaDeCorte({ conteo, alCambiar, error }: { conteo: Conteo; alCambiar: (c: Conteo) => void; error?: string | undefined }) {
  const contados = CATEGORIAS.reduce((s, c) => s + conteo[c.clave], 0);
  const faltan = GRANOS_PRUEBA_DE_CORTE - contados;
  const poner = (clave: ClaveCorte, n: number) => alCambiar({ ...conteo, [clave]: Math.max(0, Math.min(100, Number.isFinite(n) ? Math.round(n) : 0)) });
  return (
    <div className="prueba">
      <TablaDeCorte conteo={conteo} />
      <div className="prueba-conteo">
        {CATEGORIAS.map((c) => (
          <div key={c.clave} className="contador">
            <svg viewBox="0 0 28 22" aria-hidden><use href="#grano" className={`grano grano-${c.clave}`} /></svg>
            <label htmlFor={`corte-${c.clave}`}>{c.nombre}<small>{c.pista}</small></label>
            <div className="contador-botones">
              <button type="button" aria-label={`Quitar uno de ${c.nombre.toLowerCase()}`} disabled={conteo[c.clave] === 0} onClick={() => poner(c.clave, conteo[c.clave] - 1)}><Minus aria-hidden size={17} /></button>
              <input id={`corte-${c.clave}`} name={`analisis.${c.clave}`} inputMode="numeric" value={conteo[c.clave]} onFocus={(e) => e.target.select()} onChange={(e) => poner(c.clave, Number(e.target.value.replace(/\D/g, '')))} aria-invalid={error ? true : undefined} />
              <button type="button" aria-label={`Agregar uno a ${c.nombre.toLowerCase()}`} disabled={faltan <= 0} onClick={() => poner(c.clave, conteo[c.clave] + 1)}><Plus aria-hidden size={17} /></button>
            </div>
          </div>
        ))}
        <p className={`menor ${faltan < 0 ? 'campo-error' : 'suave'}`} aria-live="polite">
          {faltan > 0 ? `Llevas ${contados} de ${GRANOS_PRUEBA_DE_CORTE} granos.` : faltan === 0 ? 'Los 100 granos están contados.' : `Te pasaste por ${-faltan}. La prueba se hace sobre ${GRANOS_PRUEBA_DE_CORTE} granos.`}
        </p>
        {error && faltan >= 0 && <p className="campo-error">{error}</p>}
      </div>
    </div>
  );
}

export function ResultadoGrado({ analisis }: { analisis: AnalisisCalidad }) {
  const { grado, limitantes } = clasificar(analisis);
  return (
    <div className="resultado-grado">
      <Sello tono={grado === 1 || grado === 2 ? 'verde' : grado === 3 ? 'ambar' : 'rojo'} relleno>{grado ? `Grado ${grado}` : 'No alcanza ningún grado'}</Sello>
      <span className="menor suave">{limitantes.length > 0 ? `${grado === 1 ? '' : grado ? `Para subir al grado ${grado - 1}: ` : 'Lo impide: '}${limitantes.join(', ')}.` : 'Cumple todos los límites de la NTE INEN 176.'}</span>
    </div>
  );
}
