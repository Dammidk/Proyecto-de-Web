import type { RecepcionResumen } from '@tendal/nucleo';
import { dinero, fechaCorta, kg } from '../../formato.ts';
import { Codigo, FilaEnlace, SelloPago } from '../../piezas/basicas.tsx';

export const nombreGrado = (grado: number | null, conAnalisis: boolean) => (grado ? `Grado ${grado}` : conAnalisis ? 'Bajo norma' : 'Sin análisis');

export function TablaCompras({ compras, vacio, sinFinca }: { compras: readonly RecepcionResumen[]; vacio: string; sinFinca?: boolean }) {
  if (compras.length === 0) return <p className="suave">{vacio}</p>;
  return (
    <div className="tabla-marco">
      <table className="tabla tabla-apilada">
        <thead>
          <tr><th>Compra</th><th>Fecha</th>{!sinFinca && <th>Productor</th>}<th>Grano</th><th>Lote</th><th className="derecha">Peso neto</th><th className="derecha">Total</th><th>Pago</th></tr>
        </thead>
        <tbody>
          {compras.map((r) => (
            <FilaEnlace key={r.id} a={`/acopio/${r.id}`} className={r.estadoPago === 'ANULADA' ? 'anulada' : undefined}>
              <td><Codigo a={`/acopio/${r.id}`}>{r.codigo}</Codigo></td>
              <td>{fechaCorta(r.fecha)}</td>
              {!sinFinca && <td><strong>{r.productor.nombre}</strong><div className="menor suave">{r.finca.nombre}</div></td>}
              <td>{r.estadoGrano === 'BABA' ? 'En baba' : <>Seco, {nombreGrado(r.grado, r.conAnalisis).toLowerCase()}</>}</td>
              <td><Codigo a={`/bodega/${r.lote.id}`}>{r.lote.codigo}</Codigo></td>
              <td className="derecha">{kg(r.netoGramos)}</td>
              <td className="derecha">{dinero(r.totalCentavos)}</td>
              <td><SelloPago estado={r.estadoPago} /></td>
            </FilaEnlace>
          ))}
        </tbody>
      </table>
    </div>
  );
}
