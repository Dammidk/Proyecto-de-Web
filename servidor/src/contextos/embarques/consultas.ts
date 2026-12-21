import { aptaPara, estaSellado, etapaAlcanzada, periodoDeProduccion, revisarEmbarque, type EmbarqueDetalle, type EmbarqueResumen, type Entrega, type Hito, type Variedad, type Viaje } from '@tendal/nucleo';
import type { Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { verificarRegistro } from '../../plataforma/registro.ts';
import { agruparPorFinca } from '../bodega/consultas.ts';
import { cargarFincas } from '../origen/consultas.ts';
import { cargarHitos } from './viaje.ts';

export async function cargarEmbarques(c: Contexto): Promise<EmbarqueResumen[]> {
  const filas = await c.sql<(Omit<EmbarqueResumen, 'gramos' | 'fincas' | 'fincasEnRiesgo' | 'etapa'> & { hitos: Pick<Hito, 'etapa' | 'ocurridoEn'>[] })[]>`
    select id, codigo, destino, comprador, pais_destino, estado, creado_en, cerrado_en, despachado_en, entregado_en,
      (select coalesce(json_agg(json_build_object('etapa', h.etapa, 'ocurridoEn', h.ocurrido_en)), '[]') from hitos h where h.embarque_id = embarques.id) as hitos
    from embarques where organizacion_id = ${c.org} order by creado_en desc limit 300`;
  if (filas.length === 0) return [];
  const partes = await c.sql<{ embarqueId: string; fincaId: string; gramos: number }[]>`
    select x.embarque_id, r.finca_id, sum(x.gramos)::bigint as gramos
    from composicion_embarques x join recepciones r on r.id = x.recepcion_id
    where x.embarque_id in ${c.sql(filas.map((f) => f.id))} group by 1, 2`;
  const fincas = await cargarFincas(c, { ids: [...new Set(partes.map((p) => p.fincaId))] });
  const habilitacion = new Map(fincas.map((f) => [f.id, f.habilitacion]));
  return filas.map(({ hitos, ...f }) => {
    const suyas = partes.filter((p) => p.embarqueId === f.id);
    return {
      ...f, etapa: etapaAlcanzada(f.destino, hitos), gramos: suyas.reduce((s, p) => s + p.gramos, 0), fincas: suyas.length,
      // Al mercado nacional puede ir cualquier finca, así que sus embarques nunca tienen fincas en riesgo.
      fincasEnRiesgo: estaSellado(f.estado) ? suyas.filter((p) => !aptaPara(f.destino, habilitacion.get(p.fincaId)!)).length : 0,
    };
  });
}

type FilaEmbarque = Pick<EmbarqueDetalle,
  'id' | 'codigo' | 'destino' | 'comprador' | 'paisDestino' | 'estado' | 'creadoEn' | 'cerradoEn' | 'despachadoEn'
  | 'entregadoEn' | 'contrato' | 'contenedor' | 'referenciaDds' | 'huella' | 'codigoPublico'>
  & Omit<Viaje, 'hitos' | 'entrega'> & { gramosRecibidos: number | null; recibidoPor: string | null; observacionEntrega: string | null; entregaConfirmadaPor: Entrega['confirmadaPor'] | null };

export async function detalleEmbarque(c: Contexto, id: string): Promise<EmbarqueDetalle> {
  const [fila] = await c.sql<FilaEmbarque[]>`
    select id, codigo, destino, comprador, pais_destino, estado, creado_en, cerrado_en, despachado_en, entregado_en, contrato, contenedor,
      referencia_dds, huella, codigo_publico, puerto_salida, puerto_destino, buque, gramos_recibidos, recibido_por, observacion_entrega, entrega_confirmada_por
    from embarques where id = ${id} and organizacion_id = ${c.org}`;
  if (!fila) throw noExiste('ese embarque');
  const { puertoSalida, puertoDestino, buque, gramosRecibidos, recibidoPor, observacionEntrega, entregaConfirmadaPor, ...e } = fila;
  const hitos = await cargarHitos(c, id);
  const lotes = await c.sql<{ id: string; codigo: string; variedad: Variedad; humedad: number | null; gramos: number }[]>`
    select l.id, l.codigo, l.variedad, l.humedad, sum(x.gramos)::bigint as gramos
    from composicion_embarques x join lotes l on l.id = x.lote_id where x.embarque_id = ${id}
    group by l.id order by l.codigo`;
  const partes = await c.sql<{ fincaId: string; gramos: number; excedio: boolean; fecha: string }[]>`
    select r.finca_id, x.gramos, r.motivo_exceso_cupo is not null as excedio, r.fecha
    from composicion_embarques x join recepciones r on r.id = x.recepcion_id where x.embarque_id = ${id}`;
  const grupos = await agruparPorFinca(c, partes);
  const excedidas = new Set(partes.filter((p) => p.excedio).map((p) => p.fincaId));
  const periodo = (fincaId: string) => periodoDeProduccion(partes.filter((p) => p.fincaId === fincaId).map((p) => ({ from: p.fecha, to: p.fecha })))!;
  const gramos = lotes.reduce((s, l) => s + l.gramos, 0);
  return {
    ...e, etapa: etapaAlcanzada(e.destino, hitos),
    viaje: e.despachadoEn === null ? null : {
      puertoSalida, puertoDestino, buque, hitos,
      entrega: gramosRecibidos === null ? null : { gramosRecibidos, recibidoPor: recibidoPor!, observacion: observacionEntrega, confirmadaPor: entregaConfirmadaPor! },
    },
    gramos, lotes, fincas: grupos.length,
    origenes: grupos.map(({ finca, gramos: g }) => ({
      finca: { id: finca.id, codigo: finca.codigo, nombre: finca.nombre }, productor: finca.productor.nombre, gramos: g,
      estado: finca.habilitacion.estado, hectareas: finca.hectareas, geometria: finca.geometria, periodo: periodo(finca.id),
    })),
    fincasEnRiesgo: estaSellado(e.estado) ? grupos.filter((g) => !aptaPara(e.destino, g.finca.habilitacion)).length : 0,
    revision: e.estado !== 'BORRADOR' ? null : revisarEmbarque({
      destino: e.destino, gramos, comprador: e.comprador, paisDestino: e.paisDestino, lotes,
      fincas: grupos.map(({ finca, gramos: g }) => ({
        id: finca.id, codigo: finca.codigo, gramos: g, habilitacion: finca.habilitacion, excedioCupo: excedidas.has(finca.id),
      })),
      registroIntegro: (await verificarRegistro(c)).integro,
    }),
  };
}
