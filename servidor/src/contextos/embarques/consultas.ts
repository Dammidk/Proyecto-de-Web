import { revisarEmbarque, type EmbarqueDetalle, type EmbarqueResumen, type Variedad } from '@tendal/nucleo';
import type { Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { verificarRegistro } from '../../plataforma/registro.ts';
import { agruparPorFinca } from '../bodega/consultas.ts';
import { cargarFincas } from '../origen/consultas.ts';

export async function cargarEmbarques(c: Contexto): Promise<EmbarqueResumen[]> {
  const filas = await c.sql<Omit<EmbarqueResumen, 'gramos' | 'fincas' | 'fincasEnRiesgo'>[]>`
    select id, codigo, destino, comprador, pais_destino, estado, creado_en, cerrado_en, despachado_en
    from embarques where organizacion_id = ${c.org} order by creado_en desc limit 300`;
  if (filas.length === 0) return [];
  const partes = await c.sql<{ embarqueId: string; fincaId: string; gramos: number }[]>`
    select x.embarque_id, r.finca_id, sum(x.gramos)::bigint as gramos
    from composicion_embarques x join recepciones r on r.id = x.recepcion_id
    where x.embarque_id in ${c.sql(filas.map((f) => f.id))} group by 1, 2`;
  const fincas = await cargarFincas(c, { ids: [...new Set(partes.map((p) => p.fincaId))] });
  const sinHabilitar = new Set(fincas.filter((f) => f.habilitacion.estado !== 'HABILITADA').map((f) => f.id));
  return filas.map((f) => {
    const suyas = partes.filter((p) => p.embarqueId === f.id);
    const cerrado = f.estado === 'CERRADO' || f.estado === 'DESPACHADO';
    return {
      ...f, gramos: suyas.reduce((s, p) => s + p.gramos, 0), fincas: suyas.length,
      fincasEnRiesgo: cerrado && f.destino === 'UE' ? suyas.filter((p) => sinHabilitar.has(p.fincaId)).length : 0,
    };
  });
}

type FilaEmbarque = Pick<EmbarqueDetalle,
  'id' | 'codigo' | 'destino' | 'comprador' | 'paisDestino' | 'estado' | 'creadoEn' | 'cerradoEn' | 'despachadoEn'
  | 'contrato' | 'contenedor' | 'referenciaDds' | 'huella' | 'codigoPublico'>;

export async function detalleEmbarque(c: Contexto, id: string): Promise<EmbarqueDetalle> {
  const [e] = await c.sql<FilaEmbarque[]>`
    select id, codigo, destino, comprador, pais_destino, estado, creado_en, cerrado_en, despachado_en, contrato, contenedor,
      referencia_dds, huella, codigo_publico from embarques where id = ${id} and organizacion_id = ${c.org}`;
  if (!e) throw noExiste('ese embarque');
  const lotes = await c.sql<{ id: string; codigo: string; variedad: Variedad; humedad: number | null; gramos: number }[]>`
    select l.id, l.codigo, l.variedad, l.humedad, sum(x.gramos)::bigint as gramos
    from composicion_embarques x join lotes l on l.id = x.lote_id where x.embarque_id = ${id}
    group by l.id order by l.codigo`;
  const partes = await c.sql<{ fincaId: string; gramos: number; excedio: boolean }[]>`
    select r.finca_id, x.gramos, r.motivo_exceso_cupo is not null as excedio
    from composicion_embarques x join recepciones r on r.id = x.recepcion_id where x.embarque_id = ${id}`;
  const grupos = await agruparPorFinca(c, partes);
  const excedidas = new Set(partes.filter((p) => p.excedio).map((p) => p.fincaId));
  const gramos = lotes.reduce((s, l) => s + l.gramos, 0);
  const cerrado = e.estado === 'CERRADO' || e.estado === 'DESPACHADO';
  return {
    ...e, gramos, lotes, fincas: grupos.length,
    origenes: grupos.map(({ finca, gramos: g }) => ({
      finca: { id: finca.id, codigo: finca.codigo, nombre: finca.nombre }, productor: finca.productor.nombre, gramos: g,
      estado: finca.habilitacion.estado, hectareas: finca.hectareas, geometria: finca.geometria,
    })),
    fincasEnRiesgo: cerrado && e.destino === 'UE' ? grupos.filter((g) => g.finca.habilitacion.estado !== 'HABILITADA').length : 0,
    revision: e.estado !== 'BORRADOR' ? null : revisarEmbarque({
      destino: e.destino, gramos, comprador: e.comprador, paisDestino: e.paisDestino, lotes,
      fincas: grupos.map(({ finca, gramos: g }) => ({
        id: finca.id, codigo: finca.codigo, gramos: g, habilitacion: finca.habilitacion, excedioCupo: excedidas.has(finca.id),
      })),
      registroIntegro: (await verificarRegistro(c)).integro,
    }),
  };
}
