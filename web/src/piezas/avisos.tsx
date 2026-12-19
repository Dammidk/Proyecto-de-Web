import { CircleAlert, CircleCheck } from 'lucide-react';
import { useSyncExternalStore } from 'react';

type Aviso = { id: number; texto: string; error: boolean };
let avisos: readonly Aviso[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const cambiar = (nuevos: readonly Aviso[]) => { avisos = nuevos; oyentes.forEach((o) => o()); };

export function avisar(texto: string, error = false) {
  const id = siguiente++;
  cambiar([...avisos.slice(-2), { id, texto, error }]);
  setTimeout(() => cambiar(avisos.filter((a) => a.id !== id)), error ? 8000 : 4500);
}

export function Avisos() {
  const lista = useSyncExternalStore((o) => { oyentes.add(o); return () => oyentes.delete(o); }, () => avisos);
  return (
    <div className="avisos" role="status" aria-live="polite">
      {lista.map((a) => <div key={a.id} className={`aviso${a.error ? ' aviso-error' : ''}`}>{a.error ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}{a.texto}</div>)}
    </div>
  );
}
