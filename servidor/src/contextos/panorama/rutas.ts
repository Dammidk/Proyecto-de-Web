import type { FastifyInstance } from 'fastify';
import { campanaDe, HUMEDAD_MAXIMA, type Panorama, type Pendiente } from '@tendal/nucleo';
import { hoy, type Base, type Contexto } from '../../plataforma/base.ts';
import { enrutador } from '../../plataforma/http.ts';
import { preciosVigentes } from '../acopio/consultas.ts';
import { cargarEmbarques } from '../embarques/consultas.ts';
import { cargarFincas } from '../origen/consultas.ts';

const SEMANAS = 12;

async function panorama(c: Contexto): Promise<Panorama> {
  const fecha = hoy(c.ahora);
  const campana = campanaDe(fecha);
  const [existencias] = await c.sql<Omit<Panorama['existencias'], 'enEmbarques'>[]>`
    select coalesce(sum(saldo_g) filter (where estado = 'BABA'), 0)::bigint as baba,
      coalesce(sum(saldo_g) filter (where estado = 'SECO' and (humedad is null or humedad > ${HUMEDAD_MAXIMA})), 0)::bigint as por_secar,
      coalesce(sum(saldo_g) filter (where estado = 'SECO' and humedad <= ${HUMEDAD_MAXIMA} and destino = 'UE'), 0)::bigint as listo_ue,
      coalesce(sum(saldo_g) filter (where estado = 'SECO' and humedad <= ${HUMEDAD_MAXIMA} and destino = 'NACIONAL'), 0)::bigint as listo_nacional
    from lotes where organizacion_id = ${c.org} and saldo_g > 0`;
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
  const [humedos] = await c.sql<{ cantidad: number }[]>`
    select count(*) as cantidad from lotes where organizacion_id = ${c.org} and saldo_g > 0 and estado = 'SECO' and (humedad is null or humedad > ${HUMEDAD_MAXIMA})`;
  const [baba] = await c.sql<{ cantidad: number }[]>`
    select count(*) as cantidad from lotes where organizacion_id = ${c.org} and saldo_g > 0 and estado = 'BABA' and creado_en < ${new Date(c.ahora.getTime() - 8 * 86_400_000)}`;

  const fincas = await cargarFincas(c);
  const embarques = await cargarEmbarques(c);
  const cuenta = (e: string) => fincas.filter((f) => f.habilitacion.estado === e).length;
  const activos = embarques.filter((e) => e.estado === 'BORRADOR' || e.estado === 'CERRADO');
  const enRiesgo = embarques.filter((e) => e.fincasEnRiesgo > 0);
  const excedidas = fincas.filter((f) => f.cupo.nivel !== 'HOLGADO');
  const conEntregas = fincas.filter((f) => f.habilitacion.estado === 'PENDIENTE' && f.cupo.entregado > 0);

  const pendientes: Pendiente[] = [
    { clave: 'RIESGO', cantidad: enRiesgo.length, urgente: true, ruta: '/embarques', titulo: 'Embarques con origen observado', detalle: 'Una de sus fincas dejó de estar habilitada después del cierre.' },
    { clave: 'FINCAS', cantidad: conEntregas.length, urgente: true, ruta: '/origen?estado=PENDIENTE', titulo: 'Fincas que venden sin estar habilitadas', detalle: 'Su cacao no puede ir a Europa hasta completar los requisitos.' },
    { clave: 'CUPO', cantidad: excedidas.length, urgente: false, ruta: '/origen?cupo=1', titulo: 'Fincas cerca o por encima de su cupo', detalle: 'Entregaron el 80 % o más de lo que pueden producir.' },
    { clave: 'BABA', cantidad: baba!.cantidad, urgente: true, ruta: '/bodega', titulo: 'Lotes en baba con más de 8 días', detalle: 'Se están pasando de fermentación. Hay que secarlos.' },
    { clave: 'HUMEDAD', cantidad: humedos!.cantidad, urgente: false, ruta: '/bodega', titulo: 'Lotes sobre 7 % de humedad o sin medir', detalle: 'No se pueden embarcar hasta bajar la humedad.' },
    { clave: 'PAGOS', cantidad: porPagar!.cantidad, urgente: false, ruta: '/acopio?pago=PENDIENTE', titulo: 'Compras por pagar', detalle: `Suman $${(porPagar!.centavos / 100).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.` },
  ];
  return {
    campana, semanas, precios: await preciosVigentes(c),
    existencias: { ...existencias!, enEmbarques: activos.reduce((s, e) => s + e.gramos, 0) },
    campanaTotales: {
      ...compras!,
      despachado: embarques.filter((e) => e.estado === 'DESPACHADO' && e.despachadoEn! >= campana.desde).reduce((s, e) => s + e.gramos, 0),
    },
    fincas: { habilitadas: cuenta('HABILITADA'), pendientes: cuenta('PENDIENTE'), bloqueadas: cuenta('BLOQUEADA') },
    pendientes: pendientes.filter((p) => p.cantidad > 0),
  };
}

export function rutasPanorama(app: FastifyInstance, base: Base) {
  enrutador(app, base)('GET', '/api/panorama', {}, (c) => panorama(c));
}
