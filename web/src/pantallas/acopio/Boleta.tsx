import type { ReactNode } from 'react';
import type { EstadoGrano, Grado, Liquidacion } from '@tendal/nucleo';
import { dinero, kg } from '../../formato.ts';

export type DatosBoleta = {
  estado: EstadoGrano; brutoGramos: number; taraGramos: number; l: Liquidacion; precioBaseCentavos: number;
  grado: Grado | null | undefined; humedad: number | null; humedadBase?: number;
  /** Lo que falta medir. Mientras haya algo, el total se anuncia como provisional. */
  falta?: string | null;
  pagada?: boolean;
};

const Linea = ({ texto, valor, fuerte }: { texto: ReactNode; valor: string; fuerte?: boolean }) => <div className={fuerte ? 'boleta-fuerte' : ''}><dt>{texto}</dt><dd>{valor}</dd></div>;
const conSigno = (centavos: number) => `${centavos > 0 ? '+' : ''}${dinero(centavos)}`;

/** El cálculo del pago, renglón por renglón, para que quien vende pueda seguirlo sin ayuda. */
export function Boleta({ d, children }: { d: DatosBoleta; children?: ReactNode }) {
  const { l } = d;
  return (
    <div className="boleta">
      <dl>
        <Linea texto="Peso bruto" valor={kg(d.brutoGramos)} />
        <Linea texto="Tara de sacos" valor={d.taraGramos ? `-${kg(d.taraGramos)}` : kg(0)} />
        <Linea texto="Peso neto" valor={kg(l.netoGramos)} fuerte />
        {l.descuentoHumedadGramos > 0 && <Linea texto={`Exceso de humedad${d.humedad !== null ? ` (${String(d.humedad).replace('.', ',')} %)` : ''}`} valor={`-${kg(l.descuentoHumedadGramos)}`} />}
        {l.descuentoMaterialGramos > 0 && <Linea texto="Material extraño" valor={`-${kg(l.descuentoMaterialGramos)}`} />}
        <Linea texto="Peso a pagar" valor={kg(l.pagadoGramos)} fuerte />
      </dl>
      <dl>
        <Linea texto={`Precio base, ${d.estado === 'BABA' ? 'en baba' : 'seco'}`} valor={dinero(d.precioBaseCentavos)} />
        {d.grado !== undefined && d.estado === 'SECO' && <Linea texto={d.grado ? `Por grado ${d.grado}` : 'Por estar bajo norma'} valor={conSigno(l.ajusteGradoCentavos)} />}
        {l.premioOrigenCentavos > 0 && <Linea texto="Premio por origen verificado" valor={conSigno(l.premioOrigenCentavos)} />}
        <Linea texto="Precio por quintal" valor={dinero(l.precioFinalCentavos)} fuerte />
      </dl>
      <p className="boleta-total"><span>{d.falta ? 'Total provisional' : d.pagada ? 'Total pagado' : 'Total a pagar'}</span><strong>{dinero(l.totalCentavos)}</strong></p>
      {d.falta && <p className="menor suave">{d.falta}</p>}
      {children}
    </div>
  );
}
