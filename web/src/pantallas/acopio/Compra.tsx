import { Ban, Banknote, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { escribirGuia, METODOS_PAGO, VARIEDADES, type MetodoPago, type RecepcionDetalle } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { decimal, dinero, fechaHora } from '../../formato.ts';
import { Boton, Codigo, Datos, Encabezado, Nota, SelloPago, useTitulo } from '../../piezas/basicas.tsx';
import { CampoArea, CampoOpciones, CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';
import { Qr } from '../../piezas/Qr.tsx';
import { EnviarPorWhatsApp } from '../../piezas/Viaje.tsx';
import { Boleta } from './Boleta.tsx';
import { CATEGORIAS, ResultadoGrado, TablaDeCorte } from './PruebaDeCorte.tsx';

export default function Compra() {
  const { id } = useParams();
  return <Datos de={useDatos<RecepcionDetalle>(`/api/recepciones/${id}`)}>{(r) => <Detalle r={r} />}</Datos>;
}

function Detalle({ r }: { r: RecepcionDetalle }) {
  useTitulo(`Compra ${r.codigo}`);
  const { permite } = useActual();
  const [ventana, setVentana] = useState<'pago' | 'anulacion' | null>(null);
  const pendiente = r.estadoPago === 'PENDIENTE';
  const guia = escribirGuia(r.recibo);
  const recibo = `${location.origin}/r/${guia}`;
  return (
    <>
      <Encabezado antes={<><Codigo>{r.codigo}</Codigo><SelloPago estado={r.estadoPago} relleno /></>} titulo={`Compra a ${r.productor.nombre}`}
        acciones={pendiente && <>
          {permite('acopio.anular') && <Boton tono="peligro" onClick={() => setVentana('anulacion')}><Ban aria-hidden />Anular</Boton>}
          {permite('acopio.pagar') && <Boton tono="principal" onClick={() => setVentana('pago')}><Banknote aria-hidden />Registrar pago</Boton>}
        </>}>
        Recibida por {r.usuario}, {fechaHora(r.creadaEn)}
      </Encabezado>
      {r.motivoAnulacion && <Nota tono="rojo" titulo="Compra anulada">{r.motivoAnulacion}</Nota>}
      <div className="dos-columnas dos-columnas-boleta">
        <div className="pila-seccion">
          <dl className="datos">
            <dt>Finca</dt><dd><Codigo a={`/origen/fincas/${r.finca.id}`}>{r.finca.codigo}</Codigo> {r.finca.nombre}</dd>
            <dt>Cacao</dt><dd>{VARIEDADES[r.variedad]}, {r.estadoGrano === 'BABA' ? 'en baba' : 'seco'}</dd>
            <dt>Sacos</dt><dd>{r.sacos}</dd>
            <dt>Entró al lote</dt><dd><Codigo a={`/bodega/${r.lote.id}`}>{r.lote.codigo}</Codigo></dd>
            <dt>Origen</dt><dd>{r.origenVerificado ? 'Verificado al momento de la compra' : 'Sin verificar al momento de la compra'}</dd>
            {r.metodoPago && <><dt>Pago</dt><dd>{METODOS_PAGO[r.metodoPago]}{r.referenciaPago && `, ${r.referenciaPago}`}, {fechaHora(r.pagadaEn!)}</dd></>}
          </dl>
          {r.motivoExcesoCupo && <Nota tono="ambar" titulo="Autorizada por encima del cupo">{r.motivoExcesoCupo}</Nota>}
          {r.analisis && (
            <section className="pila-corta">
              <h2>Análisis de calidad</h2>
              <div className="prueba">
                <TablaDeCorte conteo={r.analisis} />
                <div className="pila-corta">
                  <dl className="datos">
                    {CATEGORIAS.map((c) => <div key={c.clave} className="contenido-suelto"><dt><svg className="muestra" viewBox="0 0 28 22" aria-hidden><use href="#grano" className={`grano grano-${c.clave}`} /></svg>{c.nombre}</dt><dd>{r.analisis![c.clave]} %</dd></div>)}
                    <dt>Defectuosos</dt><dd>{decimal(r.analisis.defectuosos)} %</dd>
                    <dt>Material extraño</dt><dd>{decimal(r.analisis.materialExtrano)} %</dd>
                    <dt>Humedad</dt><dd>{decimal(r.analisis.humedad)} %</dd>
                  </dl>
                </div>
              </div>
              <ResultadoGrado analisis={r.analisis} />
            </section>
          )}
        </div>
        <div className="pila-seccion">
          <Boleta d={{ estado: r.estadoGrano, brutoGramos: r.brutoGramos, taraGramos: r.taraGramos, l: r.liquidacion, precioBaseCentavos: r.precioBaseCentavos, grado: r.conAnalisis ? r.grado : undefined, humedad: r.analisis?.humedad ?? null, pagada: r.estadoPago === 'PAGADA' }} />
          <section className="recibo-enlace">
            <Qr texto={recibo} rotulo="Código QR del recibo" lado={116} />
            <div className="pila-corta"><h2>Recibo del productor</h2><p className="codigo">{guia}</p><p className="menor suave">Se abre sin cuenta. Ahí mismo, {r.productor.nombre.split(' ')[0]} podrá ver hasta dónde llega su cacao.</p>
              <div className="grupo"><EnviarPorWhatsApp mensaje={`Recibo de tu cacao, ${r.codigo}. Aquí puedes ver el pago y hasta dónde llega: ${recibo}`} /><Link to={`/r/${guia}`} target="_blank" className="menor">Abrir recibo <ExternalLink size={13} aria-hidden className="en-linea" /></Link></div></div>
          </section>
        </div>
      </div>
      {ventana === 'pago' && (
        <VentanaFormulario titulo={`Pagar ${dinero(r.liquidacion.totalCentavos)}`} boton="Confirmar pago" exito="Pago registrado" alCerrar={() => setVentana(null)}
          inicial={{ metodo: 'EFECTIVO', referencia: '' }} enviar={(v) => pedir('POST', `/api/recepciones/${r.id}/pago`, { ...v, referencia: v.metodo === 'EFECTIVO' ? null : v.referencia })}>
          {(f) => <>
            <p className="suave">Registra el pago que ya le hiciste a {r.productor.nombre}. Tendal no mueve dinero. Después la compra no se puede anular.</p>
            <CampoOpciones<MetodoPago> etiqueta="Forma de pago" {...f.campo('metodo')} opciones={(Object.entries(METODOS_PAGO) as [MetodoPago, string][]).map(([valor, texto]) => ({ valor, texto }))} />
            {f.valores.metodo === 'TRANSFERENCIA' && <CampoTexto etiqueta="Número de transferencia" {...f.campo('referencia')} maxLength={80} />}
          </>}
        </VentanaFormulario>
      )}
      {ventana === 'anulacion' && (
        <VentanaFormulario titulo={`Anular la compra ${r.codigo}`} boton="Anular compra" peligro exito="Compra anulada" alCerrar={() => setVentana(null)}
          inicial={{ motivo: '' }} enviar={(v) => pedir('POST', `/api/recepciones/${r.id}/anulacion`, v)}>
          {(f) => <>
            <p className="suave">El cacao saldrá del lote {r.lote.codigo}. La compra no se borra: queda anulada, con tu nombre y el motivo.</p>
            <CampoArea etiqueta="Motivo" {...f.campo('motivo')} maxLength={500} />
          </>}
        </VentanaFormulario>
      )}
    </>
  );
}
