import { Anchor, Banknote, PackageCheck, Printer, Ship, Warehouse, type LucideIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { METODOS_PAGO, VARIEDADES, type ParteDelViaje, type ReciboPublico } from '@tendal/nucleo';
import { useDatos } from '../../api.ts';
import { fecha, fechaHora, porciento } from '../../formato.ts';
import { Boton, Datos, Nota, SelloPago, useTitulo } from '../../piezas/basicas.tsx';
import { Marca } from '../../piezas/Marco.tsx';
import { nombreGrado } from '../acopio/TablaCompras.tsx';
import { Boleta } from '../acopio/Boleta.tsx';

export default function Recibo() {
  const { recibo } = useParams();
  return <main className="publico recibo"><Datos de={useDatos<ReciboPublico>(`/api/publico/recibo/${recibo}`)}>{(d) => <Hoja d={d} />}</Datos></main>;
}

function Hoja({ d: { organizacion, canton, productor, finca, recepcion: r, guia, viaje } }: { d: ReciboPublico }) {
  useTitulo(`Recibo ${r.codigo}`);
  return (
    <>
      <header className="recibo-cabeza"><div><span className="codigo codigo-grande">{r.codigo}</span><h1>Recibo de compra de cacao</h1><p>{organizacion}, {canton}</p><p className="menor">Guía <span className="codigo">{guia}</span></p></div><SelloPago estado={r.estadoPago} relleno /></header>
      {r.estadoPago === 'ANULADA' && <Nota tono="rojo">Esta compra fue anulada y no tiene valor.</Nota>}
      <dl className="datos">
        <dt>Productor</dt><dd>{productor}</dd>
        <dt>Finca</dt><dd>{finca}</dd>
        <dt>Fecha</dt><dd>{fecha(r.fecha)}</dd>
        <dt>Cacao</dt><dd>{VARIEDADES[r.variedad]} {r.estadoGrano === 'BABA' ? 'en baba' : `seco, ${nombreGrado(r.grado, r.conAnalisis).toLowerCase()}`}, {r.sacos} sacos</dd>
        {r.metodoPago && <><dt>Pago</dt><dd>{METODOS_PAGO[r.metodoPago]}, {fechaHora(r.pagadaEn!)}</dd></>}
      </dl>
      <Boleta d={{ estado: r.estadoGrano, brutoGramos: r.brutoGramos, taraGramos: r.taraGramos, l: r.liquidacion, precioBaseCentavos: r.precioBaseCentavos, grado: r.conAnalisis ? r.grado : undefined, humedad: r.analisis?.humedad ?? null, pagada: r.estadoPago === 'PAGADA' }} />
      {viaje.length > 0 && <ViajeDelCacao partes={viaje} recibidoEn={r.fecha} pagadaEn={r.pagadaEn} />}
      <p className="menor suave">Comprobante interno de la organización. No reemplaza a la factura ni a la liquidación de compra autorizada por el SRI.</p>
      <div className="no-imprimir"><Boton onClick={() => print()}><Printer aria-hidden />Imprimir o guardar en PDF</Boton></div>
      <footer className="publico-pie menor suave no-imprimir"><Link to="/rastrear" aria-label="Tendal, rastrear otra guía"><Marca /></Link><Link to="/rastrear">Rastrear otra guía</Link></footer>
    </>
  );
}

const LUGARES: Record<ParteDelViaje['lugar'], { icono: LucideIcon; texto: (pais: string | null) => string; cuando?: string }> = {
  BODEGA: { icono: Warehouse, texto: () => 'Está en la bodega, esperando un embarque' },
  PREPARADO: { icono: Anchor, texto: (p) => (p ? `Está listo para salir a ${p}` : 'Está en un embarque que se prepara') },
  EN_CAMINO: { icono: Ship, texto: (p) => `Va en camino${p ? ` a ${p}` : ''}`, cuando: 'Salió el' },
  ENTREGADO: { icono: PackageCheck, texto: (p) => `Ya lo recibieron${p ? ` en ${p}` : ''}`, cuando: 'Entregado el' },
};
/** Para la familia que lo cosechó: hasta dónde llegó su cacao. Se puede repartir en varios embarques. */
function ViajeDelCacao({ partes, recibidoEn, pagadaEn }: { partes: ParteDelViaje[]; recibidoEn: string; pagadaEn: string | null }) {
  return (
    <section className="pila-corta">
      <h2>El viaje de tu cacao</h2>
      <ol className="linea-viaje">
        <li className="hecho"><i aria-hidden><Warehouse /></i><div><strong>Lo entregaste en el acopio</strong><time dateTime={recibidoEn}>{fecha(recibidoEn)}</time></div></li>
        {pagadaEn && <li className="hecho"><i aria-hidden><Banknote /></i><div><strong>Te lo pagaron</strong><time dateTime={pagadaEn}>{fecha(pagadaEn)}</time></div></li>}
        {partes.map((p, i) => {
          const { icono: Icono, texto, cuando } = LUGARES[p.lugar];
          return (
            <li key={i} className={p.lugar === 'ENTREGADO' ? 'hecho' : p.lugar === 'EN_CAMINO' ? 'hecho actual' : 'falta'}><i aria-hidden><Icono /></i>
              <div><strong>{texto(p.paisDestino)}</strong>{partes.length > 1 && <p>{p.parte < 0.01 ? 'Menos del 1 %' : porciento(p.parte)} de esta entrega</p>}{cuando && p.desde && <time dateTime={p.desde}>{cuando} {fecha(p.desde)}</time>}</div></li>
          );
        })}
      </ol>
    </section>
  );
}
