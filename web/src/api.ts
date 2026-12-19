import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { puede, type Accion, type SesionActual } from '@tendal/nucleo';

export class ErrorApi extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly detalles: unknown;
  constructor(estado: number, codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';

export async function pedir<T = null>(metodo: Metodo, ruta: string, cuerpo?: unknown, senal?: AbortSignal): Promise<T> {
  const archivo = cuerpo instanceof Blob;
  let r: Response;
  try {
    r = await fetch(ruta, {
      method: metodo, credentials: 'same-origin', signal: senal ?? null,
      ...(cuerpo === undefined ? {} : {
        headers: { 'content-type': archivo ? 'application/octet-stream' : 'application/json' },
        body: archivo ? cuerpo : JSON.stringify(cuerpo),
      }),
    });
  } catch (error) {
    if (senal?.aborted) throw error;
    throw new ErrorApi(0, 'SIN_CONEXION', 'No hay conexión con el servidor. Revisa el internet y vuelve a intentar.');
  }
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new ErrorApi(r.status, datos?.codigo ?? 'ERROR', datos?.mensaje ?? 'El servidor no respondió como se esperaba.', datos?.detalles);
  return datos as T;
}

export const CLAVE_SESION = ['/api/sesion'];

/** La sesión puede terminar, o empezar a pedir un paso, en medio de cualquier tarea: el marco lleva a la entrada. */
const revisarSesion = (error: unknown) => {
  if (!(error instanceof ErrorApi)) return;
  if (error.codigo === 'SIN_SESION') cliente.setQueryData(CLAVE_SESION, null);
  if (error.codigo === 'PASO_PENDIENTE') void cliente.invalidateQueries({ queryKey: CLAVE_SESION });
};
export const cliente = new QueryClient({
  queryCache: new QueryCache({ onError: (error, consulta) => { if (consulta.queryKey[0] !== CLAVE_SESION[0]) revisarSesion(error); } }),
  mutationCache: new MutationCache({ onError: revisarSesion }),
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (veces, error) => veces < 2 && !(error instanceof ErrorApi && error.estado >= 400 && error.estado < 500),
    },
  },
});

/**
 * Cambia de persona: olvida todo lo que vio la anterior y anuncia la sesión nueva.
 * La consulta de la sesión se actualiza, no se borra: si se borra, las pantallas que la observan no se enteran del cambio.
 */
export function cambiarSesion(nueva: SesionActual | null) {
  cliente.removeQueries({ predicate: (c) => c.queryKey[0] !== CLAVE_SESION[0] });
  void cliente.cancelQueries({ queryKey: CLAVE_SESION });
  cliente.setQueryData(CLAVE_SESION, nueva);
}

/** Datos del servidor. La propia ruta es la clave: dos pantallas que piden lo mismo comparten la respuesta. */
export const useDatos = <T>(ruta: string | null): UseQueryResult<T, ErrorApi> =>
  useQuery<T, ErrorApi>({ queryKey: [ruta], queryFn: ({ signal }) => pedir<T>('GET', ruta!, undefined, signal), enabled: ruta !== null });

/** Una operación que cambia datos. Masa, cupos y estados están enlazados, así que después se refresca todo. */
export function useAccion<E, S = null>(hacer: (entrada: E) => Promise<S>, alTerminar?: (salida: S, entrada: E) => void) {
  const consultas = useQueryClient();
  return useMutation<S, ErrorApi, E>({
    mutationFn: hacer,
    onSuccess: (salida, entrada) => {
      void consultas.invalidateQueries();
      alTerminar?.(salida, entrada);
    },
  });
}

export const useSesion = () => useQuery<SesionActual | null, ErrorApi>({
  queryKey: CLAVE_SESION, staleTime: 5 * 60_000,
  queryFn: () => pedir<SesionActual>('GET', '/api/sesion').catch((e: ErrorApi) => {
    if (e.estado === 401) return null;
    throw e;
  }),
});

/** Dentro del marco siempre hay sesión: el marco no se dibuja sin ella. */
export function useActual() {
  const { data } = useSesion();
  return { sesion: data!, permite: (accion: Accion) => puede(data!.usuario.rol, accion) };
}
