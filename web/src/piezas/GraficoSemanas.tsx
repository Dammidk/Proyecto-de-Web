import { useLayoutEffect, useRef, useState } from 'react';
import type { Panorama } from '@tendal/nucleo';
import { fechaCorta, masa, toneladas } from '../formato.ts';
import { Boton } from './basicas.tsx';

const ALTO = 220, PIE = 26, IZQ = 42, TECHO = 10;
const pasoBonito = (maximo: number) => {
  const bruto = maximo / 4, base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
};
/** Barra con el extremo de arriba redondeado y la base recta. */
const barra = (x: number, y: number, w: number, h: number, r: number) => {
  const c = Math.min(r, h, w / 2);
  return `M${x} ${y + h}V${y + c}q0 ${-c} ${c} ${-c}h${w - 2 * c}q${c} 0 ${c} ${c}V${y + h}z`;
};

export function GraficoSemanas({ semanas }: { semanas: Panorama['semanas'] }) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(640);
  const [foco, setFoco] = useState<number | null>(null);
  const [tabla, setTabla] = useState(false);
  useLayoutEffect(() => {
    const vigia = new ResizeObserver(([e]) => setAncho(Math.max(280, e!.contentRect.width)));
    if (caja.current) vigia.observe(caja.current);
    return () => vigia.disconnect();
  }, [tabla]);
  const maximo = Math.max(1_000_000, ...semanas.map((s) => s.verificado + s.sinVerificar));
  const paso = pasoBonito(maximo);
  const tope = Math.ceil(maximo / paso) * paso;
  const y = (g: number) => TECHO + (ALTO - TECHO - PIE) * (1 - g / tope);
  const banda = (ancho - IZQ) / semanas.length;
  const grosor = Math.min(24, banda * 0.62);
  const activa = foco === null ? null : semanas[foco]!;
  const cadaCuantas = banda < 46 ? 3 : banda < 60 ? 2 : 1;

  return (
    <figure className="grafico">
      <figcaption className="grafico-cabeza">
        <div className="grafico-leyenda"><span><i style={{ background: 'var(--serie-1)' }} />Con origen verificado</span><span><i style={{ background: 'var(--serie-2)' }} />Sin verificar</span></div>
        <Boton tono="ligero" chico onClick={() => setTabla(!tabla)}>{tabla ? 'Ver gráfico' : 'Ver tabla'}</Boton>
      </figcaption>
      {tabla ? (
        <div className="tabla-marco"><table className="tabla"><thead><tr><th>Semana del</th><th className="derecha">Verificado</th><th className="derecha">Sin verificar</th><th className="derecha">Total</th></tr></thead>
          <tbody>{semanas.map((s) => <tr key={s.desde}><td>{fechaCorta(s.desde)}</td><td className="derecha">{masa(s.verificado)}</td><td className="derecha">{masa(s.sinVerificar)}</td><td className="derecha">{masa(s.verificado + s.sinVerificar)}</td></tr>)}</tbody></table></div>
      ) : (
        <div ref={caja} className="grafico-plano" onMouseLeave={() => setFoco(null)}>
          <svg width={ancho} height={ALTO} role="img" aria-label={`Cacao recibido por semana, en grano seco. La semana más alta recibió ${toneladas(maximo)}.`}>
            {Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso).map((g) => (
              <g key={g}><line x1={IZQ} x2={ancho} y1={y(g)} y2={y(g)} className={g === 0 ? 'eje' : 'rejilla'} /><text x={IZQ - 8} y={y(g) + 4} textAnchor="end">{g === 0 ? '0' : toneladas(g)}</text></g>
            ))}
            {semanas.map((s, i) => {
              const x = IZQ + banda * i + (banda - grosor) / 2;
              const a = y(0) - y(s.verificado), b = y(0) - y(s.sinVerificar);
              const hueco = a > 0 && b > 0 ? 2 : 0;
              return (
                <g key={s.desde} opacity={foco === null || foco === i ? 1 : 0.45}>
                  {a > 0 && <path d={barra(x, y(0) - a, grosor, a, b > 0 ? 0 : 4)} fill="var(--serie-1)" />}
                  {b > 0 && <path d={barra(x, y(0) - a - hueco - b, grosor, b, 4)} fill="var(--serie-2)" />}
                  {(semanas.length - 1 - i) % cadaCuantas === 0 && <text x={x + grosor / 2} y={ALTO - 6} textAnchor="middle">{fechaCorta(s.desde)}</text>}
                  <rect x={IZQ + banda * i} y={0} width={banda} height={ALTO} fill="transparent" onMouseEnter={() => setFoco(i)} onClick={() => setFoco(i)} />
                </g>
              );
            })}
          </svg>
          {activa && (
            <div className="grafico-globo" style={{ left: Math.min(ancho - 190, Math.max(0, IZQ + banda * (foco! + 0.5) - 95)) }}>
              <strong>Semana del {fechaCorta(activa.desde)}</strong>
              <span><i style={{ background: 'var(--serie-1)' }} />Verificado<b>{masa(activa.verificado)}</b></span>
              <span><i style={{ background: 'var(--serie-2)' }} />Sin verificar<b>{masa(activa.sinVerificar)}</b></span>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
