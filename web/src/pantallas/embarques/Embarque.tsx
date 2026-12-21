import { Ban, Copy, Download, ExternalLink, Lock, PackagePlus, PencilLine, Truck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { escribirGuia, estaRetenido, HUMEDAD_MAXIMA, PUERTOS_DESTINO, PUERTOS_SALIDA, VARIEDADES, type Comprobacion, type EmbarqueDetalle, type LoteResumen, type PeriodoDeProduccion } from '@tendal/nucleo';
import { pedir, useAccion, useActual, useDatos } from '../../api.ts';
import { cuantos, decimal, escribirNumero, fecha, fechaCorta, fechaHora, hectareas, kg, leerNumero, masa, porciento } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import {
  Boton, BotonDescarga, BotonEnlace, Codigo, Datos, Encabezado, FilaEnlace, NOMBRE_DESTINO, Nota, Sello, SelloEmbarque, SelloFinca, useTitulo, Vacio, type Tono,
} from '../../piezas/basicas.tsx';
import { CampoArea, CampoLista, CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';
import { ClaveMapa, Mapa } from '../../piezas/Mapa.tsx';
import { Qr } from '../../piezas/Qr.tsx';
import { EnviarPorWhatsApp } from '../../piezas/Viaje.tsx';
import { CamposComprador } from './Embarques.tsx';
import { CodigoDeEntrega, Viaje } from './Viaje.tsx';

type Abierta = 'editar' | 'cargar' | 'cerrar' | 'despachar' | 'anular';

/** De la primera a la última compra de la finca que va en el embarque: es la fecha de producción que se declara. */
const periodo = ({ from, to }: PeriodoDeProduccion) =>
  from === to ? fecha(to) : `${from.slice(0, 4) === to.slice(0, 4) ? fechaCorta(from) : fecha(from)} a ${fecha(to)}`;

export default function Embarque() {
  const { id } = useParams();
  return <Datos de={useDatos<EmbarqueDetalle>(`/api/embarques/${id}`)}>{(e) => <Detalle e={e} />}</Datos>;
}

function Detalle({ e }: { e: EmbarqueDetalle }) {
  useTitulo(`Embarque ${e.codigo}`);
  const { permite } = useActual();
  const [abierta, setAbierta] = useState<Abierta | null>(null);
  const [codigoEntrega, setCodigoEntrega] = useState<string | null>(null);
  const preparar = permite('embarque.preparar') && e.estado === 'BORRADOR';
  const cerrar = permite('embarque.cerrar');
  const quitar = useAccion((loteId: string) => pedir('DELETE', `/api/embarques/${e.id}/lotes/${loteId}`), () => avisar('El lote volvió a la bodega'));
  return (
    <>
      <Encabezado antes={<SelloEmbarque estado={e.estado} relleno />} titulo={<><span className="codigo codigo-grande">{e.codigo}</span></>}
        acciones={<>
          {preparar && <Boton onClick={() => setAbierta('editar')}><PencilLine aria-hidden />Datos del comprador</Boton>}
          {cerrar && (e.estado === 'BORRADOR' || e.estado === 'CERRADO') && <Boton tono="peligro" onClick={() => setAbierta('anular')}><Ban aria-hidden />Anular</Boton>}
          {permite('embarque.despachar') && e.estado === 'CERRADO' && <Boton tono="principal" onClick={() => setAbierta('despachar')}><Truck aria-hidden />Despachar</Boton>}
        </>}>
        {e.comprador ?? 'Comprador por definir'}{e.paisDestino && `, ${e.paisDestino}`}. {NOMBRE_DESTINO[e.destino]}{e.contrato && `. Contrato ${e.contrato}`}
      </Encabezado>

      {e.fincasEnRiesgo > 0 && (
        <Nota tono="rojo" titulo={`${cuantos(e.fincasEnRiesgo, 'finca dejó', 'fincas dejaron')} de estar habilitada después del cierre`}>
          El expediente sigue igual, con lo que se sabía al cerrar. Revisa el caso y avisa al comprador si corresponde. La verás marcada en la lista de origen.
        </Nota>
      )}
      <dl className="cuentas cuentas-fila">
        <div><dt>Peso</dt><dd>{masa(e.gramos)}</dd></div>
        <div><dt>Fincas de origen</dt><dd>{e.fincas}</dd></div>
        <div><dt>Superficie trazada</dt><dd>{hectareas(e.origenes.reduce((s, o) => s + o.hectareas, 0))}</dd></div>
        {e.contenedor && <div><dt>Contenedor</dt><dd>{e.contenedor}</dd></div>}
        {e.referenciaDds && <div><dt>Declaración europea</dt><dd>{e.referenciaDds}</dd></div>}
      </dl>

      {e.viaje && <Viaje e={{ ...e, viaje: e.viaje }} alTenerCodigo={setCodigoEntrega} />}
      {e.huella && <Expediente e={e} />}
      <div className={e.revision ? 'dos-columnas bloque' : 'bloque'}>
        <section className="pila-corta">
          <div className="seccion-cabeza"><h2>Lotes en la carga</h2>{preparar && <Boton chico tono="fuerte" onClick={() => setAbierta('cargar')}><PackagePlus aria-hidden />Agregar lote</Boton>}</div>
          {e.lotes.length === 0 ? <Vacio titulo={e.estado === 'ANULADO' ? 'La carga volvió a la bodega' : 'La carga está vacía'}>{e.estado === 'BORRADOR' && 'Agrega lotes secos desde la bodega.'}</Vacio> : (
            <div className="tabla-marco"><table className="tabla">
              <thead><tr><th>Lote</th><th>Variedad</th><th className="derecha">Humedad</th><th className="derecha">Peso</th>{preparar && <th><span className="oculto">Devolver</span></th>}</tr></thead>
              <tbody>{e.lotes.map((l) => (
                <tr key={l.id}><td><Codigo a={`/bodega/${l.id}`}>{l.codigo}</Codigo></td><td>{VARIEDADES[l.variedad]}</td><td className="derecha">{l.humedad === null ? 'Sin medir' : `${decimal(l.humedad)} %`}</td><td className="derecha">{kg(l.gramos)}</td>
                  {preparar && <td className="derecha"><Boton tono="ligero" chico disabled={quitar.isPending} onClick={() => quitar.mutate(l.id, { onError: (x) => avisar(x.message, true) })}><Undo2 aria-hidden />Devolver</Boton></td>}</tr>
              ))}</tbody></table></div>
          )}
        </section>
        {e.revision && (
          <section className="pila-corta">
            <div className="seccion-cabeza"><h2>Revisión antes de cerrar</h2><Sello tono={e.revision.puedeCerrar ? 'verde' : 'ambar'} relleno>{e.revision.puedeCerrar ? 'Lista para cerrar' : `${cuantos(e.revision.puntos.filter((p) => p.resultado === 'IMPIDE').length, 'punto')} por resolver`}</Sello></div>
            <ul className="requisitos">{e.revision.puntos.map((p) => <Punto key={p.clave} p={p} />)}</ul>
            {cerrar ? <Boton tono="principal" ancho disabled={!e.revision.puedeCerrar} onClick={() => setAbierta('cerrar')}><Lock aria-hidden />Cerrar y generar expediente</Boton> : <p className="menor suave">Gerencia cierra el embarque cuando todo está resuelto.</p>}
          </section>
        )}
      </div>

      {e.origenes.length > 0 && (
        <section className="bloque">
          <div className="seccion-cabeza"><h2>Fincas de origen</h2><Link to={`/rastreo?codigo=${e.codigo}`} className="menor">Ver el camino completo</Link></div>
          <div className="dos-columnas">
            <div className="pila-corta">
              <Mapa rotulo="Fincas de origen del embarque" alto={380} figuras={e.origenes.flatMap((o) => (o.geometria ? [{ id: o.finca.id, geometria: o.geometria, tono: o.estado, titulo: `${o.finca.codigo}, ${kg(o.gramos)}` }] : []))} />
              <ClaveMapa tonos={[['HABILITADA', 'Habilitada hoy'], ['PENDIENTE', 'Con pendientes'], ['BLOQUEADA', 'Bloqueada']]} />
            </div>
            <div className="tabla-marco tabla-alta"><table className="tabla">
              <thead><tr><th>Finca</th><th>Estado hoy</th><th>Producción</th><th className="derecha">Peso</th><th className="derecha">Parte</th></tr></thead>
              <tbody>{e.origenes.map((o) => (
                <FilaEnlace key={o.finca.id} a={`/origen/fincas/${o.finca.id}`}><td><Codigo a={`/origen/fincas/${o.finca.id}`}>{o.finca.codigo}</Codigo> {o.productor}</td><td><SelloFinca estado={o.estado} /></td><td>{periodo(o.periodo)}</td><td className="derecha">{kg(o.gramos)}</td><td className="derecha">{porciento(o.gramos / e.gramos)}</td></FilaEnlace>
              ))}</tbody></table></div>
          </div>
        </section>
      )}
      {abierta && <Ventanas e={e} abierta={abierta} alCerrar={() => setAbierta(null)} alTenerCodigo={setCodigoEntrega} />}
      {codigoEntrega && <CodigoDeEntrega e={e} codigo={codigoEntrega} alCerrar={() => setCodigoEntrega(null)} />}
    </>
  );
}

const TONO: Record<Comprobacion['resultado'], Tono> = { CUMPLE: 'verde', AVISO: 'ambar', IMPIDE: 'rojo' };
function Punto({ p }: { p: Comprobacion }) {
  return (
    <li>
      <Sello tono={TONO[p.resultado]}><span className="oculto">{p.resultado === 'CUMPLE' ? 'Cumple:' : p.resultado === 'AVISO' ? 'Aviso:' : 'Impide cerrar:'}</span></Sello>
      <div><strong>{p.titulo}</strong><p>{p.detalle}</p>
        {p.afectados.length > 0 && <ul className="afectados">{p.afectados.map((a) => <li key={a.id}><Codigo a={a.tipo === 'finca' ? `/origen/fincas/${a.id}` : `/bodega/${a.id}`}>{a.codigo}</Codigo> {a.motivo}</li>)}</ul>}</div>
    </li>
  );
}

function Expediente({ e }: { e: EmbarqueDetalle }) {
  const { permite } = useActual();
  const guia = escribirGuia(e.codigoPublico!);
  const publico = `${location.origin}/o/${guia}`;
  return (
    <section className="expediente surcos bloque-corto">
      <Qr texto={publico} rotulo={`Código QR de la guía ${guia}`} lado={136} />
      <div className="pila-corta">
        <h2>Guía <span className="codigo">{guia}</span></h2>
        <p>Con ella, cualquiera sigue el viaje y comprueba el origen sin tener cuenta. El expediente quedó sellado el {fechaHora(e.cerradoEn!)}. Si cambia una sola letra del archivo, su huella deja de coincidir.</p>
        <code className="huella">{e.huella}</code>
        <div className="grupo">
          {permite('ver.expediente') && <>
            <BotonDescarga chico href={`/api/embarques/${e.id}/expediente`}><Download aria-hidden />Expediente</BotonDescarga>
            <BotonDescarga chico href={`/api/embarques/${e.id}/geojson`}><Download aria-hidden />Fincas en GeoJSON</BotonDescarga>
          </>}
          <Boton chico onClick={() => { navigator.clipboard.writeText(publico).then(() => avisar('Enlace copiado'), () => avisar('No se pudo copiar el enlace', true)); }}><Copy aria-hidden />Copiar enlace</Boton>
          <BotonEnlace chico to={`/o/${guia}`} target="_blank"><ExternalLink aria-hidden />Ver la guía</BotonEnlace>
          <EnviarPorWhatsApp mensaje={`Sigue el cacao de ${e.codigo} en ${publico}`} />
        </div>
      </div>
    </section>
  );
}

/** El puerto más probable según el país del comprador. Se puede cambiar. */
const puertoDe = (pais: string | null): string => Object.entries(PUERTOS_DESTINO).find(([, p]) => p.pais.toLowerCase() === pais?.trim().toLowerCase())?.[0] ?? '';

function Ventanas({ e, abierta, alCerrar, alTenerCodigo }: { e: EmbarqueDetalle; abierta: Abierta; alCerrar: () => void; alTenerCodigo: (codigo: string) => void }) {
  const ruta = `/api/embarques/${e.id}`;
  const lotes = useDatos<LoteResumen[]>(abierta === 'cargar' ? '/api/lotes' : null);
  if (abierta === 'editar') {
    return (
      <VentanaFormulario titulo="Datos del comprador" boton="Guardar datos" exito="Datos guardados" alCerrar={alCerrar} inicial={{ comprador: e.comprador ?? '', paisDestino: e.paisDestino ?? '', contrato: e.contrato ?? '' }} enviar={(v) => pedir('PUT', ruta, v)}>
        {(f) => <CamposComprador f={f} />}
      </VentanaFormulario>
    );
  }
  if (abierta === 'cargar') {
    const aptos = (lotes.data ?? []).filter((l) => l.estado === 'SECO' && (e.destino === 'NACIONAL' || (l.destino === 'UE' && !estaRetenido(l))));
    return (
      <VentanaFormulario titulo="Agregar lote" boton="Agregar a la carga" exito="Lote agregado" alCerrar={alCerrar} inicial={{ loteId: '', kilos: '' }} enviar={(v) => pedir('POST', `${ruta}/lotes`, { loteId: v.loteId, kilos: leerNumero(v.kilos) })}>
        {(f) => {
          const l = aptos.find((x) => x.id === f.valores.loteId);
          return <>
            <CampoLista etiqueta="Lote" {...f.campo('loteId')} vacia={lotes.isPending ? 'Cargando…' : aptos.length === 0 ? 'No hay lotes secos disponibles' : 'Elige un lote'}
              alCambiar={(id) => f.poner({ loteId: id, kilos: escribirNumero((aptos.find((x) => x.id === id)?.saldoGramos ?? 0) / 1000) })}
              opciones={aptos.map((x) => [x.id, `${x.codigo}, ${VARIEDADES[x.variedad]}, ${masa(x.saldoGramos)}${x.humedad === null ? ', sin medir' : `, ${decimal(x.humedad)} %`}`])}
              ayuda={e.destino === 'UE' ? 'Solo aparecen los lotes que hoy pueden ir a la Unión Europea.' : undefined} />
            <CampoTexto etiqueta="Peso que se carga" numerico sufijo="kg" {...f.campo('kilos')} ayuda={l && `El lote tiene ${kg(l.saldoGramos)}.`} />
            {l && (l.humedad === null || l.humedad > HUMEDAD_MAXIMA) && <Nota tono="ambar">{l.humedad === null ? 'Falta medir su humedad' : `Tiene ${decimal(l.humedad)} % de humedad`}. Puedes cargarlo, pero no cerrar hasta que baje de {HUMEDAD_MAXIMA} %.</Nota>}
          </>;
        }}
      </VentanaFormulario>
    );
  }
  if (abierta === 'cerrar') {
    return (
      <VentanaFormulario titulo={`Cerrar el embarque ${e.codigo}`} boton="Cerrar embarque" exito="Embarque cerrado. El expediente está listo." alCerrar={alCerrar} inicial={{}} enviar={() => pedir('POST', `${ruta}/cierre`)}>
        {() => <>
          <p>Se sellará el expediente de <strong>{masa(e.gramos)}</strong> de cacao de {cuantos(e.fincas, 'finca')} para {e.comprador}. Después no se podrán cambiar ni los lotes ni los datos.</p>
          {e.revision?.puntos.filter((p) => p.resultado === 'AVISO').map((p) => <Nota key={p.clave} tono="ambar" titulo={p.titulo}>{p.detalle}</Nota>)}
          <Nota>Mientras no se despache, todavía se puede anular y el cacao vuelve a la bodega.</Nota>
        </>}
      </VentanaFormulario>
    );
  }
  if (abierta === 'despachar') {
    return (
      <VentanaFormulario titulo={`Despachar ${e.codigo}`} boton="Confirmar despacho" exito="Embarque despachado" alCerrar={alCerrar} inicial={{ contenedor: '', puertoSalida: e.destino === 'UE' ? 'GUAYAQUIL' : '', puertoDestino: puertoDe(e.paisDestino), referenciaDds: '' }}
        enviar={(v) => pedir<{ codigoEntrega: string }>('POST', `${ruta}/despacho`, v)} alTerminar={(r) => alTenerCodigo(r.codigoEntrega)}>
        {(f) => <>
          <p>El cacao sale de la bodega y empieza el viaje. Este paso no se puede deshacer.</p>
          <CampoTexto etiqueta="Contenedor o placa" {...f.campo('contenedor')} maxLength={40} />
          {e.destino === 'UE' && <div className="fila-campos">
            <CampoLista etiqueta="Puerto de salida" {...f.campo('puertoSalida')} vacia="Elige el puerto" opciones={Object.entries(PUERTOS_SALIDA).map(([k, p]) => [k, p.nombre])} />
            <CampoLista etiqueta="Puerto de destino" {...f.campo('puertoDestino')} vacia="Elige el puerto" opciones={Object.entries(PUERTOS_DESTINO).map(([k, p]) => [k, `${p.nombre}, ${p.pais}`])} />
          </div>}
          {e.destino === 'UE' && <CampoTexto etiqueta="Referencia de la declaración europea" opcional {...f.campo('referenciaDds')} maxLength={60} ayuda="La entrega el sistema de la Unión Europea a quien presenta la declaración." />}
        </>}
      </VentanaFormulario>
    );
  }
  return (
    <VentanaFormulario titulo={`Anular el embarque ${e.codigo}`} boton="Anular embarque" peligro exito="Embarque anulado. El cacao volvió a la bodega." alCerrar={alCerrar} inicial={{ motivo: '' }} enviar={(v) => pedir('POST', `${ruta}/anulacion`, v)}>
      {(f) => <>
        <p>{e.gramos > 0 ? `Los ${masa(e.gramos)} volverán a sus lotes.` : 'El embarque quedará anulado.'}{e.huella && ' La página pública dejará de estar disponible.'}</p>
        <CampoArea etiqueta="Motivo" {...f.campo('motivo')} maxLength={300} />
      </>}
    </VentanaFormulario>
  );
}
