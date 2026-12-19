import { useInfiniteQuery } from '@tanstack/react-query';
import type { EventoRegistro, VerificacionRegistro } from '@tendal/nucleo';
import { pedir, useDatos, type ErrorApi } from '../../api.ts';
import { cifra, fechaHora } from '../../formato.ts';
import { Boton, Cargando, Nota, useTitulo } from '../../piezas/basicas.tsx';

const POR_PAGINA = 50;

export function Historial() {
  useTitulo('Historial');
  const verificacion = useDatos<VerificacionRegistro>('/api/registro/verificacion');
  const eventos = useInfiniteQuery<EventoRegistro[], ErrorApi, EventoRegistro[], string[], number | null>({
    queryKey: ['/api/registro'], initialPageParam: null,
    queryFn: ({ pageParam }) => pedir('GET', `/api/registro${pageParam ? `?antesDe=${pageParam}` : ''}`),
    getNextPageParam: (ultima) => (ultima.length === POR_PAGINA ? ultima.at(-1)!.secuencia : undefined),
    select: (d) => d.pages.flat(),
  });
  const v = verificacion.data;
  return (
    <div className="pila">
      {v && (v.integro
        ? <Nota tono="verde" titulo="El historial está íntegro">Se comprobaron {cifra(v.registros)} registros. Cada uno lleva la huella del anterior: si alguien cambia o borra uno, la cadena se rompe y aparece aquí.</Nota>
        : <Nota tono="rojo" titulo={`El historial fue alterado en el registro ${v.rotoEn}`}>Alguien modificó la base de datos por fuera del sistema. No cierres embarques y pide una revisión técnica.</Nota>)}
      {eventos.error ? <Nota tono="rojo">{eventos.error.message}</Nota> : !eventos.data ? <Cargando /> : (
        <>
          <ol className="registro">
            {eventos.data.map((e) => (
              <li key={e.secuencia}><span className="registro-numero">{e.secuencia}</span><div><strong>{e.resumen}</strong><span className="menor suave">{e.usuario}, {fechaHora(e.ocurridoEn)}</span></div><code title={`Huella: ${e.huella}`}>{e.huella.slice(0, 10)}</code></li>
            ))}
          </ol>
          {eventos.hasNextPage && <div><Boton ocupado={eventos.isFetchingNextPage} onClick={() => void eventos.fetchNextPage()}>Ver anteriores</Boton></div>}
        </>
      )}
    </div>
  );
}
