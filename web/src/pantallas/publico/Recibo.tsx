import { Printer } from 'lucide-react';
import { useParams } from 'react-router';
import { METODOS_PAGO, VARIEDADES, type ReciboPublico } from '@tendal/nucleo';
import { useDatos } from '../../api.ts';
import { fecha, fechaHora } from '../../formato.ts';
import { Boton, Datos, Nota, SelloPago, useTitulo } from '../../piezas/basicas.tsx';
import { Marca } from '../../piezas/Marco.tsx';
import { nombreGrado } from '../acopio/TablaCompras.tsx';
import { Boleta } from '../acopio/Boleta.tsx';

export default function Recibo() {
  const { recibo } = useParams();
  return <main className="publico recibo"><Datos de={useDatos<ReciboPublico>(`/api/publico/recibo/${recibo}`)}>{(d) => <Hoja d={d} />}</Datos></main>;
}

function Hoja({ d: { organizacion, canton, productor, finca, recepcion: r } }: { d: ReciboPublico }) {
  useTitulo(`Recibo ${r.codigo}`);
  return (
    <>
      <header className="recibo-cabeza"><div><span className="codigo codigo-grande">{r.codigo}</span><h1>Recibo de compra de cacao</h1><p>{organizacion}, {canton}</p></div><SelloPago estado={r.estadoPago} relleno /></header>
      {r.estadoPago === 'ANULADA' && <Nota tono="rojo">Esta compra fue anulada y no tiene valor.</Nota>}
      <dl className="datos">
        <dt>Productor</dt><dd>{productor}</dd>
        <dt>Finca</dt><dd>{finca}</dd>
        <dt>Fecha</dt><dd>{fecha(r.fecha)}</dd>
        <dt>Cacao</dt><dd>{VARIEDADES[r.variedad]} {r.estadoGrano === 'BABA' ? 'en baba' : `seco, ${nombreGrado(r.grado, r.conAnalisis).toLowerCase()}`}, {r.sacos} sacos</dd>
        {r.metodoPago && <><dt>Pago</dt><dd>{METODOS_PAGO[r.metodoPago]}, {fechaHora(r.pagadaEn!)}</dd></>}
      </dl>
      <Boleta d={{ estado: r.estadoGrano, brutoGramos: r.brutoGramos, taraGramos: r.taraGramos, l: r.liquidacion, precioBaseCentavos: r.precioBaseCentavos, grado: r.conAnalisis ? r.grado : undefined, humedad: r.analisis?.humedad ?? null, pagada: r.estadoPago === 'PAGADA' }} />
      <p className="menor suave">Comprobante interno de la organización. No reemplaza a la factura ni a la liquidación de compra autorizada por el SRI.</p>
      <div className="no-imprimir"><Boton onClick={() => print()}><Printer aria-hidden />Imprimir o guardar en PDF</Boton></div>
      <footer className="publico-pie menor suave"><Marca /></footer>
    </>
  );
}
