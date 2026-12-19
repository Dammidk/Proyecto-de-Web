import { ArrowRight, Check, CircleAlert, CircleCheckBig, Scale } from 'lucide-react';
import { Link } from 'react-router';
import { ETAPAS_VIAJE, VARIEDADES, type Panorama as DatosPanorama } from '@tendal/nucleo';
import { useActual, useDatos } from '../api.ts';
import { cifra, cuantos, dinero, fecha, hace, masa, porciento, toneladas } from '../formato.ts';
import { BotonEnlace, Codigo, Datos, Encabezado, Medidor, Vacio, useTitulo } from '../piezas/basicas.tsx';
import { GraficoSemanas } from '../piezas/GraficoSemanas.tsx';
import { BarraViaje } from '../piezas/Viaje.tsx';

export default function Panorama() {
  useTitulo('Panorama');
  const { sesion, permite } = useActual();
  const datos = useDatos<DatosPanorama>('/api/panorama');
  return (
    <>
      <Encabezado titulo={sesion.organizacion.nombre} acciones={permite('acopio.recibir') && datos.data?.arranque === null && <BotonEnlace to="/acopio/nueva" tono="fuerte"><Scale aria-hidden />Nueva compra</BotonEnlace>}>
        {datos.data && <>Campaña {datos.data.campana.nombre}, del {fecha(datos.data.campana.desde)} al {fecha(datos.data.campana.hasta)}</>}
      </Encabezado>
      <Datos de={datos}>{(d) => (d.arranque ? <Arranque a={d.arranque} /> : <Contenido d={d} />)}</Datos>
    </>
  );
}

/** Lo primero que ve una organización nueva, hasta su primera compra. */
function Arranque({ a }: { a: NonNullable<DatosPanorama['arranque']> }) {
  const { permite } = useActual();
  const pasos: { titulo: string; detalle: string; ruta: string; puede: boolean; hecho: boolean }[] = [
    { titulo: 'Fija los precios de hoy', detalle: 'Por variedad, en seco y en baba. Sin precio no se puede comprar.', ruta: '/ajustes/precios', puede: permite('ajustes.precios'), hecho: a.precios },
    { titulo: 'Revisa la política de compra', detalle: 'Los valores iniciales son de referencia. Ajusta con tu técnico los premios por grado, el secado y lo que rinde una hectárea.', ruta: '/ajustes/politica', puede: permite('ajustes.politica'), hecho: a.politica },
    { titulo: 'Da acceso a tu equipo', detalle: 'Quien evalúa las fincas debe ser alguien distinto de quien compra.', ruta: '/ajustes/equipo', puede: permite('ajustes.usuarios'), hecho: a.equipo },
    { titulo: 'Registra al primer productor y su finca', detalle: 'Con el lindero, la revisión de bosque y la tenencia queda habilitada para Europa.', ruta: '/origen/productores', puede: permite('origen.editar'), hecho: a.finca },
    { titulo: 'Registra la primera compra', detalle: 'Desde ese momento, cada gramo queda unido a su finca.', ruta: '/acopio/nueva', puede: permite('acopio.recibir'), hecho: false },
  ];
  const siguiente = pasos.findIndex((p) => !p.hecho);
  return (
    <section className="arranque">
      <h2>Para empezar a comprar</h2>
      <ol>
        {pasos.map((p, i) => (
          <li key={p.ruta} className={p.hecho ? 'hecho' : i === siguiente ? 'siguiente' : ''}>
            <i aria-hidden>{p.hecho ? <Check size={18} /> : i + 1}</i>
            <div><h3>{p.titulo}{p.hecho && <span className="oculto"> (hecho)</span>}</h3><p>{p.detalle}</p></div>
            {p.puede && !p.hecho && <BotonEnlace to={p.ruta} chico={i !== siguiente} tono={i === siguiente ? 'principal' : undefined}>{i === siguiente ? 'Empezar' : 'Abrir'}</BotonEnlace>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Contenido({ d }: { d: DatosPanorama }) {
  const total = d.fincas.habilitadas + d.fincas.pendientes + d.fincas.bloqueadas;
  const t = d.campanaTotales;
  return (
    <div className="panorama">
      <Existencias e={d.existencias} />
      {d.enCamino.length > 0 && <EnCamino lista={d.enCamino} />}
      <section className="panorama-atender">
        <h2>Qué atender</h2>
        {d.pendientes.length === 0 ? <Vacio icono={<CircleCheckBig aria-hidden />} titulo="Todo al día">No hay nada que requiera atención ahora.</Vacio> : (
          <ul className="pendientes">
            {d.pendientes.map((p) => (
              <li key={p.clave}><Link to={p.ruta} className={p.urgente ? 'urgente' : ''}>
                <b>{cifra(p.cantidad)}</b>
                <span><strong>{p.urgente && <CircleAlert size={15} aria-label="Urgente" />}{p.titulo}</strong>{p.detalle}</span><ArrowRight aria-hidden size={18} />
              </Link></li>
            ))}
          </ul>
        )}
      </section>
      <section className="panorama-recibido">
        <div className="seccion-cabeza"><div><h2>Cacao recibido por semana</h2><p className="menor suave">Últimas 12 semanas, expresado en grano seco</p></div></div>
        <GraficoSemanas semanas={d.semanas} />
      </section>
      <section className="panorama-campana">
        <h2>En esta campaña</h2>
        <dl className="cuentas">
          <div><dt>Recibido, en grano seco</dt><dd>{toneladas(t.recibidoSeco)}</dd></div>
          <div><dt>Enviado a compradores</dt><dd>{toneladas(t.despachado)}</dd></div>
          {t.pagadoCentavos !== null && <div><dt>Comprado a productores</dt><dd>{dinero(t.pagadoCentavos)}</dd></div>}
          <div><dt>Compras</dt><dd>{cifra(t.compras)}</dd></div>
        </dl>
      </section>
      <section className="panorama-fincas">
        <div className="seccion-cabeza"><h2>Fincas listas para Europa</h2><Link to="/origen" className="menor">Ver fincas</Link></div>
        <p className="cuenta-grande">{d.fincas.habilitadas}<small> de {cuantos(total, 'finca')}</small></p>
        <Medidor uso={total ? d.fincas.habilitadas / total : 0} rotulo="Fincas habilitadas" />
        <p className="menor suave">{total === 0 ? 'Registra la primera finca en Origen.' : `${porciento(d.fincas.habilitadas / total)} habilitadas. ${cuantos(d.fincas.pendientes, 'con requisitos pendientes', 'con requisitos pendientes')} y ${cuantos(d.fincas.bloqueadas, 'bloqueada')}.`}</p>
      </section>
      {d.precios && <section className="panorama-precios">
        <div className="seccion-cabeza"><h2>Precio de hoy, por quintal</h2><Link to="/ajustes/precios" className="menor">Ver precios</Link></div>
        {d.precios.length === 0 ? <p className="suave">Todavía no hay precios. Sin ellos no se puede comprar.</p> : (
          <table className="tabla"><thead><tr><th>Variedad</th><th className="derecha">Seco</th><th className="derecha">En baba</th></tr></thead>
            <tbody>{(['NACIONAL', 'CCN51', 'MIXTO'] as const).map((v) => {
              const p = (e: string) => d.precios!.find((x) => x.variedad === v && x.estado === e);
              return <tr key={v}><td>{VARIEDADES[v]}</td>{['SECO', 'BABA'].map((e) => <td key={e} className="derecha">{p(e) ? dinero(p(e)!.centavosQuintal) : <span className="nada">Sin precio</span>}</td>)}</tr>;
            })}</tbody></table>
        )}
      </section>}
    </div>
  );
}

/** Lo que ya salió de la bodega y todavía no llega a su comprador. */
function EnCamino({ lista }: { lista: DatosPanorama['enCamino'] }) {
  return (
    <section className="en-camino">
      <div className="seccion-cabeza"><h2>En camino</h2><Link to="/embarques" className="menor">Ver embarques</Link></div>
      <ul>
        {lista.map((e) => (
          <li key={e.id}>
            <div><Codigo a={`/embarques/${e.id}`}>{e.codigo}</Codigo><strong>{masa(e.gramos)} a {e.paisDestino}</strong></div>
            <BarraViaje destino={e.destino} etapa={e.etapa} compacta />
            <p className="menor suave">{e.etapa && ETAPAS_VIAJE[e.etapa]}. Última noticia {hace(e.ultimaNoticia)}.</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** El cacao que hay hoy, repartido en las etapas por las que pasa. El ancho es proporcional al peso. */
function Existencias({ e }: { e: DatosPanorama['existencias'] }) {
  const etapas = [
    { nombre: 'En baba', detalle: 'fermentando', gramos: e.baba, ruta: '/bodega' }, { nombre: 'Por secar', detalle: 'sobre 7 % o sin medir', gramos: e.porSecar, ruta: '/bodega' },
    { nombre: 'Listo en bodega', detalle: `${masa(e.listoUe)} para Europa`, gramos: e.listoUe + e.listoNacional, ruta: '/bodega' }, { nombre: 'En embarques', detalle: 'sin despachar', gramos: e.enEmbarques, ruta: '/embarques' },
  ];
  const total = etapas.reduce((s, x) => s + x.gramos, 0);
  return (
    <section className="existencias surcos" aria-label="Cacao en existencia">
      <div className="existencias-total"><h2>Cacao en existencia</h2><strong>{toneladas(total)}</strong></div>
      {total === 0 ? <p>La bodega está vacía. Aparecerá aquí con la primera compra.</p> : (
        <>
          <div className="etapas-barra" aria-hidden>{etapas.map((x, i) => x.gramos > 0 && <i key={x.nombre} className={`etapa-${i + 1}`} style={{ flexGrow: x.gramos / total }} />)}</div>
          <ol className="etapas">
            {etapas.map((x, i) => (
              <li key={x.nombre}><Link to={x.ruta}><i className={`etapa-${i + 1}`} aria-hidden /><strong>{toneladas(x.gramos)}</strong><span>{x.nombre}</span><small>{x.detalle}</small></Link></li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
