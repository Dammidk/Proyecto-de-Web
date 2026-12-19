import { X } from 'lucide-react';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { coincide } from '../formato.ts';

export type OpcionBuscador = { id: string; texto: string; detalle?: string; busca?: string; marca?: ReactNode };

/** Campo para elegir uno entre muchos escribiendo parte de su nombre. Se maneja completo con el teclado. */
export function Buscador({ etiqueta, opciones, valor, alElegir, ayuda, error, placeholder = 'Escribe para buscar' }: {
  etiqueta: string; opciones: readonly OpcionBuscador[]; valor: string; alElegir: (id: string) => void; ayuda?: ReactNode; error?: string | undefined; placeholder?: string;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const elegida = opciones.find((o) => o.id === valor);
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(0);
  const visibles = useMemo(() => opciones.filter((o) => coincide(texto, o.texto, o.detalle ?? '', o.busca ?? '')).slice(0, 40), [opciones, texto]);
  const elegir = (o: OpcionBuscador | undefined) => { if (o) { alElegir(o.id); setTexto(''); setAbierto(false); } };
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="buscador">
        {elegida ? (
          <div className="buscador-elegida"><span><strong>{elegida.texto}</strong>{elegida.detalle && <small>{elegida.detalle}</small>}</span>{elegida.marca}
            <button type="button" className="cerrar" aria-label={`Cambiar ${etiqueta.toLowerCase()}`} onClick={() => { alElegir(''); setTimeout(() => entrada.current?.focus()); }}><X aria-hidden size={18} /></button></div>
        ) : (
          <input ref={entrada} id={id} className="entrada" role="combobox" aria-expanded={abierto} aria-controls={`${id}-lista`} aria-autocomplete="list" aria-invalid={error ? true : undefined}
            aria-activedescendant={abierto && visibles[activa] ? `${id}-${visibles[activa].id}` : undefined} autoComplete="off" placeholder={placeholder} value={texto}
            onChange={(e) => { setTexto(e.target.value); setAbierto(true); setActiva(0); }} onFocus={() => setAbierto(true)} onBlur={() => setAbierto(false)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAbierto(true); setActiva((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + visibles.length) % Math.max(1, visibles.length)); }
              else if (e.key === 'Enter' && abierto) { e.preventDefault(); elegir(visibles[activa]); }
              else if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); setAbierto(false); }
            }} />
        )}
        {abierto && !elegida && (
          <ul className="buscador-lista" id={`${id}-lista`} role="listbox" aria-label={etiqueta}>
            {visibles.length === 0 ? <li className="suave">Nada coincide con «{texto}»</li> : visibles.map((o, i) => (
              <li key={o.id} id={`${id}-${o.id}`} role="option" aria-selected={i === activa} onMouseEnter={() => setActiva(i)} onMouseDown={(e) => { e.preventDefault(); elegir(o); }}>
                <span><strong>{o.texto}</strong>{o.detalle && <small>{o.detalle}</small>}</span>{o.marca}
              </li>
            ))}
          </ul>
        )}
      </div>
      {error ? <span className="campo-error">{error}</span> : ayuda && <span className="campo-ayuda">{ayuda}</span>}
    </div>
  );
}
