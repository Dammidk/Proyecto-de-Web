import { HUMEDAD_MAXIMA } from './calidad.ts';
import type { Habilitacion, Requisito } from './habilitacion.ts';
import { requisitosDe, type Destino } from './destinos.ts';
import type { Gramos } from './masa.ts';

export type EstadoEmbarque = 'BORRADOR' | 'CERRADO' | 'DESPACHADO' | 'ENTREGADO' | 'ANULADO';

const SIGUIENTES: Record<EstadoEmbarque, readonly EstadoEmbarque[]> = {
  BORRADOR: ['CERRADO', 'ANULADO'],
  CERRADO: ['DESPACHADO', 'ANULADO'],
  DESPACHADO: ['ENTREGADO'],
  ENTREGADO: [],
  ANULADO: [],
};
export const puedePasar = (de: EstadoEmbarque, a: EstadoEmbarque): boolean => SIGUIENTES[de].includes(a);

/** Desde el cierre, el expediente y el origen quedan fijos. */
export const estaSellado = (e: EstadoEmbarque): boolean => e === 'CERRADO' || e === 'DESPACHADO' || e === 'ENTREGADO';

export type FincaEnEmbarque = { id: string; codigo: string; gramos: Gramos; habilitacion: Habilitacion; excedioCupo: boolean };
export type LoteEnEmbarque = { id: string; codigo: string; gramos: Gramos; humedad: number | null };

export type DatosRevision = {
  destino: Destino;
  gramos: Gramos;
  comprador: string | null;
  paisDestino: string | null;
  fincas: readonly FincaEnEmbarque[];
  lotes: readonly LoteEnEmbarque[];
  registroIntegro: boolean;
};

export type Comprobacion = {
  clave: string;
  titulo: string;
  resultado: 'CUMPLE' | 'AVISO' | 'IMPIDE';
  detalle: string;
  afectados: { tipo: 'finca' | 'lote'; id: string; codigo: string; motivo: string }[];
};

const REQUISITOS: { requisito: Requisito; titulo: string; bien: string; mal: string }[] = [
  { requisito: 'UBICACION', titulo: 'Fincas ubicadas en el mapa', bien: 'Todas tienen la geolocalización que pide el reglamento.', mal: 'con ubicación incompleta' },
  { requisito: 'BOSQUE', titulo: 'Sin deforestación desde 2021', bien: 'Todas tienen una revisión de bosque vigente y favorable.', mal: 'sin una revisión de bosque favorable' },
  { requisito: 'TENENCIA', titulo: 'Tenencia de la tierra respaldada', bien: 'Todas tienen su documento registrado.', mal: 'sin documento de tenencia' },
  { requisito: 'LINDEROS', titulo: 'Linderos sin solapes', bien: 'Ninguna finca pisa a otra más allá de la tolerancia del GPS.', mal: 'con linderos en conflicto' },
];

const cuantas = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Revisión previa al cierre. Cada punto dice qué pasa y señala exactamente qué corregir. */
export function revisarEmbarque(d: DatosRevision): { puntos: Comprobacion[]; puedeCerrar: boolean } {
  const puntos: Comprobacion[] = [];
  const agregar = (c: Omit<Comprobacion, 'afectados'> & { afectados?: Comprobacion['afectados'] }) =>
    puntos.push({ ...c, afectados: c.afectados ?? [] });

  const trazado = d.fincas.reduce((s, f) => s + f.gramos, 0);
  agregar({
    clave: 'ORIGEN', titulo: 'Cada gramo tiene finca de origen',
    resultado: d.gramos > 0 && trazado === d.gramos ? 'CUMPLE' : 'IMPIDE',
    detalle: d.gramos === 0 ? 'El embarque todavía no tiene lotes.'
      : trazado === d.gramos ? `El peso cuadra con lo entregado por ${cuantas(d.fincas.length, 'finca', 'fincas')}.`
        : 'El peso del embarque no cuadra con el de sus fincas.',
  });

  // Cada destino revisa lo que exige: el europeo, los cuatro requisitos; el nacional, ninguno.
  for (const r of REQUISITOS.filter((x) => requisitosDe(d.destino).includes(x.requisito))) {
    const afectados = d.fincas.flatMap((f) => {
      const motivo = f.habilitacion.motivos.find((m) => m.requisito === r.requisito);
      return motivo ? [{ tipo: 'finca' as const, id: f.id, codigo: f.codigo, motivo: motivo.mensaje }] : [];
    });
    agregar({
      clave: r.requisito, titulo: r.titulo, afectados,
      resultado: d.fincas.length > 0 && afectados.length === 0 ? 'CUMPLE' : 'IMPIDE',
      detalle: d.fincas.length === 0 ? 'Se revisará al agregar lotes.'
        : afectados.length === 0 ? r.bien : `${cuantas(afectados.length, 'finca', 'fincas')} ${r.mal}.`,
    });
  }

  const excedidas = d.fincas.filter((f) => f.excedioCupo);
  agregar({
    clave: 'CUPO', titulo: 'Entregas creíbles por finca',
    resultado: excedidas.length === 0 ? 'CUMPLE' : 'AVISO',
    detalle: excedidas.length === 0 ? 'Ninguna finca entregó más de lo que puede producir.'
      : `${cuantas(excedidas.length, 'finca superó', 'fincas superaron')} su cupo con autorización. Ten lista la explicación.`,
    afectados: excedidas.map((f) => ({ tipo: 'finca', id: f.id, codigo: f.codigo, motivo: 'Entregó más que su cupo de la campaña.' })),
  });

  const humedos = d.lotes.filter((l) => l.humedad === null || l.humedad > HUMEDAD_MAXIMA);
  agregar({
    clave: 'HUMEDAD', titulo: `Humedad de hasta ${HUMEDAD_MAXIMA} %`,
    resultado: d.lotes.length > 0 && humedos.length === 0 ? 'CUMPLE' : 'IMPIDE',
    detalle: d.lotes.length === 0 ? 'Se revisará al agregar lotes.'
      : humedos.length === 0 ? 'Todos los lotes cumplen la NTE INEN 176.' : `${cuantas(humedos.length, 'lote', 'lotes')} por encima del límite o sin medir.`,
    afectados: humedos.map((l) => ({ tipo: 'lote', id: l.id, codigo: l.codigo, motivo: l.humedad === null ? 'Sin medir.' : `Tiene ${l.humedad} %.` })),
  });

  const completo = Boolean(d.comprador?.trim() && d.paisDestino?.trim());
  agregar({
    clave: 'COMPRADOR', titulo: 'Comprador y país de destino',
    resultado: completo ? 'CUMPLE' : 'IMPIDE',
    detalle: completo ? `${d.comprador}, ${d.paisDestino}.` : 'Completa los datos del comprador.',
  });
  agregar({
    clave: 'REGISTRO', titulo: 'Historial sin alteraciones',
    resultado: d.registroIntegro ? 'CUMPLE' : 'IMPIDE',
    detalle: d.registroIntegro ? 'La cadena de registros está completa.' : 'La cadena de registros no cuadra. Detén el embarque y revisa la base de datos.',
  });
  return { puntos, puedeCerrar: puntos.every((p) => p.resultado !== 'IMPIDE') };
}
