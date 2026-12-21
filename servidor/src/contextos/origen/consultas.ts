import {
  campanaDe, cupoDeFinca, evaluarCupo, evaluarFinca, puede,
  type DatosFinca, type FincaDetalle, type FincaResumen, type Geometria, type ProductorDetalle, type ProductorResumen, type Variedad,
} from '@tendal/nucleo';
import { hoy, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { cargarRecepciones } from '../acopio/consultas.ts';

type FilaFinca = {
  id: string; codigo: string; nombre: string; canton: string; sector: string; variedad: Variedad; hectareas: number;
  geometria: Geometria | null; versionTrazado: number; tenencia: string | null; referenciaTenencia: string | null;
  productorId: string; productor: string; productorCodigo: string; entregado: number; documentosTenencia: number;
  evaluacion: DatosFinca['evaluacion']; solapes: DatosFinca['solapes'];
};

/** Carga fincas con su habilitación y su cupo ya calculados por las reglas del núcleo. */
export async function cargarFincas(c: Contexto, filtro: { ids?: string[]; productorId?: string } = {}): Promise<FincaResumen[]> {
  if (filtro.ids?.length === 0) return [];
  const campana = campanaDe(hoy(c.ahora));
  const filas = await c.sql<FilaFinca[]>`
    select f.id, f.codigo, f.nombre, f.canton, f.sector, f.variedad, f.hectareas, f.geometria, f.version_trazado,
      f.tenencia, f.referencia_tenencia, p.id as productor_id, p.nombre as productor, p.codigo as productor_codigo,
      (select json_build_object('resultado', r.resultado, 'versionTrazado', r.version_trazado, 'fechaEvidencia', r.fecha_evidencia)
        from revisiones_bosque r where r.finca_id = f.id order by r.creada_en desc limit 1) as evaluacion,
      (select coalesce(json_agg(json_build_object('codigo', v.codigo, 'proporcion', s.hectareas / least(f.hectareas, v.hectareas))), '[]')
        from solapes s join fincas v on v.id = case when s.finca_a = f.id then s.finca_b else s.finca_a end
        where f.id in (s.finca_a, s.finca_b)) as solapes,
      (select count(*)::int from documentos d where d.finca_id = f.id and d.clase = 'TENENCIA') as documentos_tenencia,
      (select coalesce(sum(x.equivalente_seco_g), 0)::bigint from recepciones x
        where x.finca_id = f.id and x.estado_pago <> 'ANULADA' and x.fecha between ${campana.desde} and ${campana.hasta}) as entregado
    from fincas f join productores p on p.id = f.productor_id
    where f.organizacion_id = ${c.org}
      ${filtro.ids ? c.sql`and f.id in ${c.sql(filtro.ids)}` : c.sql``}
      ${filtro.productorId ? c.sql`and f.productor_id = ${filtro.productorId}` : c.sql``}
    order by f.codigo`;
  return filas.map((f) => {
    const gramos = cupoDeFinca(f.hectareas, f.variedad, c.politica);
    const { uso, nivel } = evaluarCupo(f.entregado, gramos);
    return {
      id: f.id, codigo: f.codigo, nombre: f.nombre, canton: f.canton, sector: f.sector, variedad: f.variedad,
      hectareas: f.hectareas, geometria: f.geometria,
      productor: { id: f.productorId, nombre: f.productor, codigo: f.productorCodigo },
      habilitacion: evaluarFinca({ ...f, tipoGeometria: f.geometria?.type ?? null }),
      cupo: { gramos, entregado: f.entregado, uso, nivel },
    };
  });
}

export async function detalleFinca(c: Contexto, id: string): Promise<FincaDetalle> {
  const [resumen] = await cargarFincas(c, { ids: [id] });
  if (!resumen) throw noExiste('esa finca');
  const [extra] = await c.sql<Pick<FincaDetalle, 'anioSiembra' | 'tenencia' | 'referenciaTenencia' | 'versionTrazado'>[]>`
    select anio_siembra, tenencia, referencia_tenencia, version_trazado from fincas where id = ${id} and organizacion_id = ${c.org}`;
  const revisiones = await c.sql<FincaDetalle['revisiones']>`
    select r.id, r.resultado, r.fuente, r.detalle, r.fecha_evidencia, r.version_trazado, u.nombre as usuario, r.creada_en
    from revisiones_bosque r join usuarios u on u.id = r.usuario_id
    where r.finca_id = ${id} and r.organizacion_id = ${c.org} order by r.creada_en desc`;
  const documentos = !puede(c.usuario.rol, 'ver.documentos') ? null : await c.sql<NonNullable<FincaDetalle['documentos']>>`
    select id, nombre, clase, tipo_mime, length(contenido) as bytes, huella, creado_en
    from documentos where finca_id = ${id} and organizacion_id = ${c.org} order by creado_en desc`;
  const vecinas = await c.sql<FincaDetalle['vecinas']>`
    select v.id, v.codigo, v.geometria, s.hectareas, s.hectareas / least(v.hectareas, ${resumen.hectareas}) as proporcion
    from solapes s join fincas v on v.id = case when s.finca_a = ${id} then s.finca_b else s.finca_a end
    where s.organizacion_id = ${c.org} and ${id} in (s.finca_a, s.finca_b) order by s.hectareas desc`;
  const lotes = await c.sql<FincaDetalle['alcance']['lotes']>`
    select l.id, l.codigo, sum(x.gramos)::bigint as gramos
    from recepciones r join composicion_lotes x on x.recepcion_id = r.id join lotes l on l.id = x.lote_id
    where r.finca_id = ${id} and r.organizacion_id = ${c.org}
    group by l.id, l.codigo, l.creado_en order by l.creado_en`;
  const embarques = await c.sql<FincaDetalle['alcance']['embarques']>`
    select e.id, e.codigo, e.estado, sum(x.gramos)::bigint as gramos
    from recepciones r join composicion_embarques x on x.recepcion_id = r.id join embarques e on e.id = x.embarque_id
    where r.finca_id = ${id} and r.organizacion_id = ${c.org}
    group by e.id, e.codigo, e.estado, e.creado_en order by e.creado_en`;
  return {
    ...resumen, ...extra!, revisiones, documentos, vecinas, alcance: { lotes, embarques },
    entregas: puede(c.usuario.rol, 'ver.compras') ? await cargarRecepciones(c, { fincaId: id, limite: 50 }) : null,
  };
}

export async function cargarProductores(c: Contexto, id?: string): Promise<ProductorResumen[]> {
  const campana = campanaDe(hoy(c.ahora));
  const filas = await c.sql<ProductorResumen[]>`
    select p.id, p.codigo, p.identificacion, p.nombre, p.telefono, p.canton, p.sector,
      (select count(*) from fincas f where f.productor_id = p.id) as fincas,
      (select coalesce(sum(f.hectareas), 0) from fincas f where f.productor_id = p.id) as hectareas,
      (select coalesce(sum(r.equivalente_seco_g), 0)::bigint from recepciones r join fincas f on f.id = r.finca_id
        where f.productor_id = p.id and r.estado_pago <> 'ANULADA' and r.fecha between ${campana.desde} and ${campana.hasta}) as entregado_gramos,
      (select coalesce(sum(r.total_centavos), 0)::bigint from recepciones r join fincas f on f.id = r.finca_id
        where f.productor_id = p.id and r.estado_pago = 'PENDIENTE') as por_pagar_centavos
    from productores p
    where p.organizacion_id = ${c.org} ${id ? c.sql`and p.id = ${id}` : c.sql``}
    order by p.nombre`;
  return puede(c.usuario.rol, 'ver.compras') ? filas : filas.map((p) => ({ ...p, porPagarCentavos: null }));
}

export async function detalleProductor(c: Contexto, id: string): Promise<ProductorDetalle> {
  const [resumen] = await cargarProductores(c, id);
  if (!resumen) throw noExiste('a ese productor');
  return {
    ...resumen,
    listaFincas: await cargarFincas(c, { productorId: id }),
    entregas: puede(c.usuario.rol, 'ver.compras') ? await cargarRecepciones(c, { productorId: id, limite: 100 }) : null,
  };
}
