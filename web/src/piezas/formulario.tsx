import { Eye, EyeOff, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ErrorApi, useAccion } from '../api.ts';
import { avisar } from './avisos.tsx';
import { Boton, Nota } from './basicas.tsx';

type Enlazado = { nombre: string; valor: string; alCambiar: (v: string) => void; error?: string | undefined };
type Comun = Partial<Enlazado> & { etiqueta: string; ayuda?: ReactNode; opcional?: boolean };

/** Estado de un formulario: valores, errores por campo y el problema general que devuelva el servidor. */
export function useFormulario<V extends object>(inicial: V) {
  const [valores, setValores] = useState(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [problema, setProblema] = useState<string | null>(null);
  const [fallos, setFallos] = useState(0);
  const formulario = useRef<HTMLFormElement>(null);
  const poner = (cambios: Partial<V>) => {
    setValores((v) => ({ ...v, ...cambios }));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => ![k, ...k.split('.')].some((parte) => parte in cambios))));
    setProblema(null);
  };
  const mostrar = (error: unknown) => {
    const detalles = error instanceof ErrorApi ? error.detalles : null;
    const campos = (error instanceof ErrorApi && error.codigo === 'DATOS_INVALIDOS' ? detalles : (detalles as { campos?: object } | null)?.campos ?? {}) as Record<string, string>;
    setErrores(campos);
    const visibles = Object.keys(campos).filter((c) => formulario.current?.elements.namedItem(c));
    setProblema(visibles.length > 0 ? null : error instanceof Error ? error.message : 'No se pudo guardar.');
    setFallos((n) => n + 1);
  };
  // Después de pintar los errores, el foco va al primero.
  useEffect(() => { if (fallos > 0) formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus(); }, [fallos]);
  /** `ruta` es el nombre del dato en la API cuando va anidado, por ejemplo `analisis.humedad`. */
  const campo = (nombre: keyof V & string, ruta: string = nombre): Enlazado => ({
    nombre: ruta, valor: String(valores[nombre] ?? ''), alCambiar: (v) => poner({ [nombre]: v } as unknown as Partial<V>), error: errores[ruta],
  });
  return { valores, poner, errores, setErrores, problema, setProblema, mostrar, campo, ref: formulario };
}
export type Formulario<V extends object> = ReturnType<typeof useFormulario<V>>;

function Marco({ id, etiqueta, opcional, ayuda, error, children }: Comun & { id: string; children: ReactNode }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}{opcional && <span className="opcional"> (opcional)</span>}</label>
      {children}
      {error ? <span id={`${id}-nota`} className="campo-error">{error}</span> : ayuda && <span id={`${id}-nota`} className="campo-ayuda">{ayuda}</span>}
    </div>
  );
}
const atributos = (id: string, p: Comun) => ({
  id, name: p.nombre, value: p.valor ?? '', className: 'entrada', 'aria-invalid': p.error ? true : undefined, 'aria-describedby': p.error || p.ayuda ? `${id}-nota` : undefined,
});

export function CampoTexto({ tipo = 'text', sufijo, numerico, autoComplete, placeholder, maxLength, max, min, ...p }: Comun & {
  tipo?: 'text' | 'email' | 'password' | 'tel' | 'date' | 'datetime-local' | 'search'; sufijo?: string; numerico?: boolean; autoComplete?: string; placeholder?: string; maxLength?: number; max?: string; min?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secreta = tipo === 'password';
  const entrada = (
    <input {...atributos(id, p)} type={secreta && visible ? 'text' : tipo} {...(numerico ? { inputMode: 'decimal' } : {})} autoComplete={autoComplete ?? 'off'} placeholder={placeholder} maxLength={maxLength} max={max} min={min}
      onChange={(e) => p.alCambiar?.(e.target.value)} />
  );
  if (secreta) {
    return (
      <Marco id={id} {...p}><span className="con-ojo">{entrada}
        <button type="button" aria-label={visible ? 'Ocultar la contraseña' : 'Ver la contraseña'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff aria-hidden size={19} /> : <Eye aria-hidden size={19} />}</button>
      </span></Marco>
    );
  }
  return <Marco id={id} {...p}>{sufijo ? <span className="con-sufijo">{entrada}<span aria-hidden>{sufijo}</span></span> : entrada}</Marco>;
}
export function CampoArea(p: Comun & { maxLength?: number }) {
  const id = useId();
  return <Marco id={id} {...p}><textarea {...atributos(id, p)} maxLength={p.maxLength} onChange={(e) => p.alCambiar?.(e.target.value)} /></Marco>;
}
export function CampoLista({ opciones, vacia, ...p }: Comun & { opciones: readonly (readonly [valor: string, texto: string])[]; vacia?: string }) {
  const id = useId();
  return (
    <Marco id={id} {...p}>
      <select {...atributos(id, p)} onChange={(e) => p.alCambiar?.(e.target.value)}>
        {vacia !== undefined && <option value="">{vacia}</option>}
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </Marco>
  );
}
export function CampoOpciones<T extends string>({ opciones, ...p }: Comun & { opciones: readonly { valor: T; texto: string; detalle?: string; inactiva?: boolean }[] }) {
  const id = useId();
  return (
    <fieldset className="campo">
      <legend>{p.etiqueta}</legend>
      <div className="opciones">
        {opciones.map((o) => (
          <label key={o.valor} className="opcion">
            <input type="radio" name={p.nombre ?? id} value={o.valor} checked={p.valor === o.valor} disabled={o.inactiva} aria-invalid={p.error ? true : undefined} onChange={() => p.alCambiar?.(o.valor)} />
            <span>{o.texto}{o.detalle && <small>{o.detalle}</small>}</span>
          </label>
        ))}
      </div>
      {p.error ? <span className="campo-error">{p.error}</span> : p.ayuda && <span className="campo-ayuda">{p.ayuda}</span>}
    </fieldset>
  );
}

export function Ventana({ titulo, alCerrar, children }: { titulo: string; alCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (ref.current?.open) return;
    ref.current?.showModal();
    // Con teclado se empieza en el primer campo. En el teléfono no: taparía media ventana.
    const campo = matchMedia('(pointer: fine)').matches ? ref.current?.querySelector<HTMLElement>('.ventana-cuerpo :is(input, select, textarea)') : null;
    // Sin campos se empieza en el título. El navegador elegiría «Cerrar», y un Enter de más borraría un código que se muestra una sola vez.
    (campo ?? ref.current?.querySelector<HTMLElement>('h2'))?.focus();
  }, []);
  return (
    <dialog ref={ref} className="ventana" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); alCerrar(); }}>
      <div className="ventana-cabeza"><h2 id={id} tabIndex={-1}>{titulo}</h2><button type="button" className="cerrar" aria-label="Cerrar" onClick={alCerrar}><X aria-hidden size={20} /></button></div>
      {children}
    </dialog>
  );
}

/** Ventana con un formulario: envía, marca los campos con error y avisa cuando termina. */
export function VentanaFormulario<V extends object, S>({ titulo, alCerrar, inicial, enviar, boton, exito, alTerminar, peligro, children }: {
  titulo: string; alCerrar: () => void; inicial: V; enviar: (valores: V) => Promise<S>; boton: string; exito?: string;
  alTerminar?: (salida: S) => void; peligro?: boolean; children: (f: Formulario<V>) => ReactNode;
}) {
  const f = useFormulario(inicial);
  const accion = useAccion(enviar, (salida) => { if (exito) avisar(exito); alCerrar(); alTerminar?.(salida); });
  const mandar = (e: FormEvent) => { e.preventDefault(); accion.mutate(f.valores, { onError: f.mostrar }); };
  return (
    <Ventana titulo={titulo} alCerrar={alCerrar}>
      <form ref={f.ref} onSubmit={mandar} noValidate>
        <div className="ventana-cuerpo">
          {children(f)}
          {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
        </div>
        <div className="ventana-pie">
          <Boton onClick={alCerrar}>Volver</Boton>
          <Boton type="submit" tono={peligro ? 'peligro' : 'principal'} ocupado={accion.isPending}>{accion.isPending ? 'Guardando…' : boton}</Boton>
        </div>
      </form>
    </Ventana>
  );
}
