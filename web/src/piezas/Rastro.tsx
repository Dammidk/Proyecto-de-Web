import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { NodoRastro, Rastro as DatosRastro } from '@tendal/nucleo';
import { masa } from '../formato.ts';

const ANCHO = 178, SEPARACION = 92, HUECO = 10, ALTO_MINIMO = 58;
const RUTAS = { finca: '/origen/fincas', lote: '/bodega', embarque: '/embarques' } as const;

type Puesto = NodoRastro & { x: number; y: number; alto: number };

/** Ordena cada columna según la posición media de sus vecinos, para que las cintas se crucen lo menos posible. */
function acomodar({ nodos, enlaces }: DatosRastro) {
  const columnas: NodoRastro[][] = [];
  for (const n of nodos) (columnas[n.nivel] ??= []).push(n);
  const niveles = columnas.filter(Boolean);
  niveles.forEach((c) => c.sort((a, b) => b.gramos - a.gramos));
  const lugar = new Map<string, number>();
  const anotar = () => niveles.forEach((c) => c.forEach((n, i) => lugar.set(n.id, (i + 0.5) / c.length)));
  anotar();
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    const haciaAdelante = vuelta % 2 === 0;
    for (const c of haciaAdelante ? niveles : [...niveles].reverse()) {
      const media = new Map(c.map((n) => {
        const vecinos = enlaces.filter((e) => (haciaAdelante ? e.a : e.de) === n.id);
        const peso = vecinos.reduce((s, e) => s + e.gramos, 0);
        return [n.id, peso > 0 ? vecinos.reduce((s, e) => s + lugar.get(haciaAdelante ? e.de : e.a)! * e.gramos, 0) / peso : lugar.get(n.id)!];
      }));
      c.sort((a, b) => media.get(a.id)! - media.get(b.id)!);
      c.forEach((n, i) => lugar.set(n.id, (i + 0.5) / c.length));
    }
  }
  const mayor = Math.max(1, ...niveles.map((c) => c.reduce((s, n) => s + n.gramos, 0)));
  const escala = 300 / mayor;
  const altos = niveles.map((c) => c.reduce((s, n) => s + Math.max(ALTO_MINIMO, n.gramos * escala) + HUECO, -HUECO));
  const alto = Math.max(...altos);
  const puestos = new Map<string, Puesto>();
  niveles.forEach((c, i) => {
    let y = (alto - altos[i]!) / 2;
    for (const n of c) {
      const suyo = Math.max(ALTO_MINIMO, n.gramos * escala);
      puestos.set(n.id, { ...n, x: i * (ANCHO + SEPARACION), y, alto: suyo });
      y += suyo + HUECO;
    }
  });
  // Cada cinta ocupa en los bordes un tramo proporcional a su peso.
  const cintas = enlaces.map((e) => ({ ...e, grosor: Math.max(2, e.gramos * escala), y1: 0, y2: 0 }));
  for (const lado of ['de', 'a'] as const) {
    const otro = lado === 'de' ? 'a' : 'de';
    for (const p of puestos.values()) {
      const suyas = cintas.filter((e) => e[lado] === p.id).sort((a, b) => puestos.get(a[otro])!.y - puestos.get(b[otro])!.y);
      let y = p.y + (p.alto - suyas.reduce((s, e) => s + e.grosor, 0)) / 2;
      for (const e of suyas) { e[lado === 'de' ? 'y1' : 'y2'] = y + e.grosor / 2; y += e.grosor; }
    }
  }
  return { puestos: [...puestos.values()], porId: puestos, cintas, alto, ancho: niveles.length * (ANCHO + SEPARACION) - SEPARACION };
}

/** El camino del cacao: de qué fincas salió, por qué lotes pasó y en qué embarques terminó. */
export function Rastro({ datos }: { datos: DatosRastro }) {
  const d = useMemo(() => acomodar(datos), [datos]);
  const [foco, setFoco] = useState<string | null>(null);
  const vivos = useMemo(() => {
    if (!foco) return null;
    const alcanzar = (desde: 'de' | 'a', hacia: 'de' | 'a') => {
      const v = new Set([foco]);
      for (const n of v) for (const e of datos.enlaces) if (e[desde] === n) v.add(e[hacia]);
      return v;
    };
    return new Set([...alcanzar('de', 'a'), ...alcanzar('a', 'de')]);
  }, [foco, datos]);
  const apagado = (...ids: string[]) => vivos !== null && !ids.every((i) => vivos.has(i));

  return (
    <div className="rastro" tabIndex={0} role="group" aria-label="Camino del cacao, de las fincas a los embarques">
      <div className="rastro-lienzo" style={{ width: d.ancho, height: d.alto }}>
        <svg width={d.ancho} height={d.alto} aria-hidden>
          {d.cintas.map((c) => {
            const x1 = d.porId.get(c.de)!.x + ANCHO, x2 = d.porId.get(c.a)!.x, medio = (x1 + x2) / 2;
            const alerta = d.porId.get(c.de)!.alerta && d.porId.get(c.a)!.alerta;
            return <path key={`${c.de}${c.a}`} d={`M${x1} ${c.y1}C${medio} ${c.y1} ${medio} ${c.y2} ${x2} ${c.y2}`} strokeWidth={c.grosor} className={`cinta${alerta ? ' cinta-alerta' : ''}${apagado(c.de, c.a) ? ' cinta-apagada' : ''}`} />;
          })}
        </svg>
        {d.puestos.map((n) => (
          <Link key={n.id} to={`${RUTAS[n.tipo]}/${n.id}`} style={{ left: n.x, top: n.y, width: ANCHO, height: n.alto }} title={n.alerta ?? undefined}
            className={`nodo nodo-${n.tipo}${n.id === datos.raiz ? ' nodo-raiz' : ''}${n.alerta ? ' nodo-alerta' : ''}${apagado(n.id) ? ' nodo-apagado' : ''}`}
            onMouseEnter={() => setFoco(n.id)} onMouseLeave={() => setFoco(null)} onFocus={() => setFoco(n.id)} onBlur={() => setFoco(null)}>
            <span className="nodo-linea"><span className="codigo">{n.codigo}</span><b>{masa(n.gramos)}</b></span>
            <span className="nodo-texto">{n.alerta && <TriangleAlert size={13} aria-label="Con alerta de origen" />}{n.tipo === 'finca' ? n.detalle : n.tipo === 'lote' ? n.detalle : n.nombre}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
