import { Scale } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { RecepcionResumen } from '@tendal/nucleo';
import { useActual, useDatos } from '../../api.ts';
import { cuantos, dinero, hoy, masa } from '../../formato.ts';
import { BotonEnlace, Datos, Encabezado, Solo, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { CampoTexto } from '../../piezas/formulario.tsx';
import { TablaCompras } from './TablaCompras.tsx';

const restar = (dias: number) => new Date(Date.parse(`${hoy()}T12:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
const PAGOS = [['', 'Todas'], ['PENDIENTE', 'Por pagar'], ['PAGADA', 'Pagadas'], ['ANULADA', 'Anuladas']] as const;

export default () => <Solo con="ver.compras"><Acopio /></Solo>;

function Acopio() {
  useTitulo('Acopio');
  const { permite } = useActual();
  const [parametros, setParametros] = useSearchParams();
  const pago = parametros.get('pago') ?? '';
  // Al buscar lo que falta por pagar interesa todo lo pendiente, no solo la última semana.
  const [desde, setDesde] = useState(pago === 'PENDIENTE' ? '' : restar(7));
  const [hasta, setHasta] = useState('');
  const consulta = new URLSearchParams({ ...(desde && { desde }), ...(hasta && { hasta }), ...(pago && { estadoPago: pago }) });
  const compras = useDatos<RecepcionResumen[]>(`/api/recepciones?${consulta}`);
  const nueva = permite('acopio.recibir') && <BotonEnlace to="/acopio/nueva" tono="fuerte"><Scale aria-hidden />Nueva compra</BotonEnlace>;
  return (
    <>
      <Encabezado titulo="Acopio" acciones={nueva}>Lo que entra por la báscula: peso, calidad, precio y pago.</Encabezado>
      <div className="barra barra-filtros">
        <div className="filtros" role="group" aria-label="Filtrar por pago">
          {PAGOS.map(([v, t]) => <button key={v} type="button" className="filtro" aria-pressed={pago === v} onClick={() => setParametros(v ? { pago: v } : {}, { replace: true })}>{t}</button>)}
        </div>
        <div className="fechas"><CampoTexto etiqueta="Desde" tipo="date" valor={desde} alCambiar={setDesde} max={hoy()} /><CampoTexto etiqueta="Hasta" tipo="date" valor={hasta} alCambiar={setHasta} max={hoy()} /></div>
      </div>
      <Datos de={compras}>{(lista) => {
        const validas = lista.filter((r) => r.estadoPago !== 'ANULADA');
        if (lista.length === 0) return <Vacio icono={<Scale aria-hidden />} titulo="No hay compras con este filtro" accion={nueva}>Amplía las fechas o registra una compra.</Vacio>;
        return (
          <div className="pila">
            <p className="suave" aria-live="polite">{cuantos(validas.length, 'compra')}, {masa(validas.reduce((s, r) => s + r.netoGramos, 0))} recibidos, {dinero(validas.reduce((s, r) => s + r.totalCentavos, 0))} en total</p>
            <TablaCompras compras={lista} vacio="" />
          </div>
        );
      }}</Datos>
    </>
  );
}
