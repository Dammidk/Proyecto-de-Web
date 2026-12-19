import postgres from 'postgres';
import type { PoliticaCompra, Rol } from '@tendal/nucleo';

/** Los enteros grandes caben en un number: el límite exacto equivale a nueve mil millones de toneladas. */
export function conectar(url: string, conexiones = 10) {
  return postgres(url, {
    max: conexiones,
    // Una consulta atascada, o una transacción que alguien dejó abierta, suelta su conexión en vez de detener a todos.
    connection: { application_name: 'tendal', statement_timeout: 20_000, idle_in_transaction_session_timeout: 30_000 },
    transform: { ...postgres.camel, json: false },
    onnotice: () => {},
    types: {
      entero: { to: 20, from: [20], serialize: String, parse: Number },
      decimal: { to: 1700, from: [1700], serialize: String, parse: Number },
      dia: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v },
      momento: {
        to: 1184, from: [1184],
        serialize: (v: Date | string) => new Date(v).toISOString(),
        parse: (v: string) => new Date(v).toISOString(),
      },
    },
  });
}

export type Base = ReturnType<typeof conectar>;
export type Transaccion = Parameters<Parameters<Base['begin']>[1]>[0];

/**
 * Todo caso de uso recibe este contexto: una transacción abierta, la organización y quién actúa.
 * Las consultas filtran siempre por `org`, y las claves compuestas de la base lo respaldan.
 */
export type Contexto = {
  sql: Transaccion;
  org: string;
  politica: PoliticaCompra;
  usuario: { id: string; nombre: string; rol: Rol };
  /** Momento único de la operación: todo lo que se guarda en ella lleva la misma hora. */
  ahora: Date;
};

/** Número correlativo legible por organización: F-0001, L-0002… */
export async function siguienteCodigo(c: Pick<Contexto, 'sql' | 'org'>, serie: string): Promise<string> {
  const [fila] = await c.sql<{ valor: number }[]>`
    insert into contadores (organizacion_id, serie, valor) values (${c.org}, ${serie}, 1)
    on conflict (organizacion_id, serie) do update set valor = contadores.valor + 1
    returning valor`;
  return `${serie}-${String(fila!.valor).padStart(4, '0')}`;
}

/** Fecha del día en Ecuador continental, sin depender de la zona horaria del servidor. */
export const hoy = (momento = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(momento);
