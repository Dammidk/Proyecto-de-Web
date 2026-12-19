import type { FastifyInstance } from 'fastify';
import { dinero, campanaDe, DIAS_MAXIMOS_EN_BABA, estaRetenido, etapaDeLote, puede, type Accion, type EtapaLote, type Panorama, type Pendiente } from '@tendal/nucleo';
import { hoy, type Base, type Contexto } from '../../plataforma/base.ts';
import { enrutador } from '../../plataforma/http.ts';
import { preciosVigentes } from '../acopio/consultas.ts';
import { cargarLotes } from '../bodega/consultas.ts';
import { cargarEmbarques } from '../embarques/consultas.ts';
import { cargarFincas } from '../origen/consultas.ts';

const SEMANAS = 12;

async function panorama(c: Contexto): Promise<Panorama> {
  const fecha = hoy(c.ahora);
  const campana = campanaDe(fecha);
  const lotes = await cargarLotes(c);
  const porEtapa = Map.groupBy(lotes, etapaDeLote);
  const enEtapa = (e: EtapaLote) => (porEtapa.get(e) ?? []).reduce((s, l) => s + l.saldoGramos, 0);
  const [compras] = await c.sql<{ recibidoSeco: number; compras: number; pagadoCentavos: number }[]>`
    select coalesce(sum(equivalente_seco_g), 0)::bigint as recibido_seco, count(*) as compras, coalesce(sum(total_centavos), 0)::bigint as pagado_centavos
    from recepciones where organizacion_id = ${c.org} and estado_pago <> 'ANULADA' and fecha between ${campana.desde} and ${campana.hasta}`;
  const semanas = await c.sql<Panorama['semanas']>`
    select s.desde::date as desde,
      coalesce(sum(r.equivalente_seco_g) filter (where r.origen_verificado), 0)::bigint as verificado,
      coalesce(sum(r.equivalente_seco_g) filter (where not r.origen_verificado), 0)::bigint as sin_verificar
    from generate_series(date_trunc('week', ${fecha}::date) - make_interval(weeks => ${SEMANAS - 1}), date_trunc('week', ${fecha}::date), interval '1 week') s(desde)
      left join recepciones r on r.organizacion_id = ${c.org} and r.estado_pago <> 'ANULADA' and r.fecha >= s.desde and r.fecha < s.desde + interval '1 week'
    group by s.desde order by s.desde`;
  const [porPagar] = await c.sql<{ cantidad: number; centavos: number }[]>`
    select count(*) as cantidad, coalesce(sum(total_centavos), 0)::bigint as centavos from recepciones where organizacion_id = ${c.org} and estado_pago = 'PENDIENTE'`;
  const limiteBaba = c.ahora.getTime() - DIAS_MAXIMOS_EN_BABA * 86_400_000;
  const babaVieja = (porEtapa.get('BABA') ?? []).filter((l) => new Date(l.creadoEn).getTime() < limiteBaba).length;
  const retenidos = lotes.filter(estaRetenido).length;

  const fincas = await cargarFincas(c);
  const embarques = await cargarEmbarques(c);
  const cuenta = (e: string) => fincas.filter((f) => f.habilitacion.estado === e).length;
  const activos = embarques.filter((e) => e.estado === 'BORRADOR' || e.estado === 'CERRADO');
  const enRiesgo = embarques.filter((e) => e.fincasEnRiesgo > 0);
  const excedidas = fincas.filter((f) => f.cupo.nivel !== 'HOLGADO');
  const conEntregas = fincas.filter((f) => f.habilitacion.estado === 'PENDIENTE' && f.cupo.entregado > 0);

  const ve = (a: Accion) => puede(c.usuario.rol, a);
  // A cada quien lo que puede resolver. Quien audita ve todo.
  const pendientes: (Pendiente & { para: Accion[] })[] = [
    { para: ['embarque.despachar', 'origen.evaluar'], clave: 'RIESGO', cantidad: enRiesgo.length, urgente: true, ruta: '/embarques', titulo: 'Embarques con origen observado', detalle: 'Una de sus fincas dejó de estar habilitada después del cierre.' },
    { para: ['origen.editar'], clave: 'FINCAS', cantidad: conEntregas.length, urgente: true, ruta: '/origen?estado=PENDIENTE', titulo: 'Fincas que venden sin estar habilitadas', detalle: 'Su cacao no puede ir a Europa hasta completar los requisitos.' },
    { para: ['bodega.mover', 'origen.evaluar'], clave: 'RETENIDOS', cantidad: retenidos, urgente: false, ruta: '/bodega', titulo: 'Lotes retenidos', detalle: 'Una de sus fincas dejó de estar habilitada. No van a Europa ni se mezclan.' },
    { para: ['origen.editar', 'acopio.recibir'], clave: 'CUPO', cantidad: excedidas.length, urgente: false, ruta: '/origen?cupo=1', titulo: 'Fincas cerca o por encima de su cupo', detalle: 'Entregaron el 80 % o más de lo que pueden producir.' },
    { para: ['bodega.mover'], clave: 'BABA', cantidad: babaVieja, urgente: true, ruta: '/bodega', titulo: `Lotes en baba con más de ${DIAS_MAXIMOS_EN_BABA} días`, detalle: 'Se están pasando de fermentación. Hay que secarlos.' },
    { para: ['bodega.mover'], clave: 'HUMEDAD', cantidad: porEtapa.get('POR_SECAR')?.length ?? 0, urgente: false, ruta: '/bodega', titulo: 'Lotes sobre 7 % de humedad o sin medir', detalle: 'No se pueden embarcar hasta bajar la humedad.' },
    { para: ['acopio.pagar'], clave: 'PAGOS', cantidad: porPagar!.cantidad, urgente: false, ruta: '/acopio?pago=PENDIENTE', titulo: 'Compras por pagar', detalle: `Suman ${dinero(porPagar!.centavos)}.` },
  ];
  const precios = await preciosVigentes(c);
  const [inicio] = await c.sql<{ compro: boolean; politica: boolean; personas: number }[]>`
    select exists (select 1 from recepciones where organizacion_id = ${c.org}) as compro,
      exists (select 1 from eventos where organizacion_id = ${c.org} and tipo = 'politica.editada') as politica,
      (select count(*) from usuarios where organizacion_id = ${c.org} and activo) as personas`;
  return {
    campana, semanas, precios: ve('ver.compras') ? precios : null,
    arranque: inicio!.compro ? null : { precios: precios.length > 0, politica: inicio!.politica, equipo: inicio!.personas > 1, finca: fincas.length > 0 },
    existencias: { baba: enEtapa('BABA'), porSecar: enEtapa('POR_SECAR'), listoUe: enEtapa('LISTO_UE'), listoNacional: enEtapa('LISTO_NACIONAL'), enEmbarques: activos.reduce((s, e) => s + e.gramos, 0) },
    campanaTotales: {
      ...compras!, pagadoCentavos: ve('ver.compras') ? compras!.pagadoCentavos : null,
      despachado: embarques.filter((e) => e.estado === 'DESPACHADO' && e.despachadoEn! >= campana.desde).reduce((s, e) => s + e.gramos, 0),
    },
    fincas: { habilitadas: cuenta('HABILITADA'), pendientes: cuenta('PENDIENTE'), bloqueadas: cuenta('BLOQUEADA') },
    pendientes: pendientes.filter((p) => p.cantidad > 0 && (ve('ver.historial') || p.para.some(ve))).map(({ para: _, ...p }) => p),
  };
}

export function rutasPanorama(app: FastifyInstance, base: Base) {
  enrutador(app, base)('GET', '/api/panorama', { accion: 'CUALQUIERA' }, (c) => panorama(c));
}
