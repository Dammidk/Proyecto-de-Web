import { MapPinned, PencilLine, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { VARIEDADES, type ProductorDetalle } from '@tendal/nucleo';
import { useActual, useDatos } from '../../api.ts';
import { dinero, hectareas, masa, porciento } from '../../formato.ts';
import { Boton, Codigo, Datos, Encabezado, FilaEnlace, SelloFinca, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { TablaCompras } from '../acopio/TablaCompras.tsx';
import { VentanaFinca, VentanaProductor } from './formularios.tsx';

export default function Productor() {
  const { id } = useParams();
  return <Datos de={useDatos<ProductorDetalle>(`/api/productores/${id}`)}>{(p) => <Detalle p={p} />}</Datos>;
}

function Detalle({ p }: { p: ProductorDetalle }) {
  useTitulo(p.nombre);
  const { permite } = useActual();
  const ir = useNavigate();
  const [ventana, setVentana] = useState<'editar' | 'finca' | null>(null);
  const editar = permite('origen.editar');
  return (
    <>
      <Encabezado antes={<Codigo>{p.codigo}</Codigo>} titulo={p.nombre}
        acciones={editar && <Boton onClick={() => setVentana('editar')}><PencilLine aria-hidden />Editar datos</Boton>}>
        {p.sector}, {p.canton}. Identificación {p.identificacion}{p.telefono && `. Teléfono ${p.telefono}`}
      </Encabezado>
      <dl className="cuentas cuentas-fila">
        <div><dt>Entregado en la campaña</dt><dd>{masa(p.entregadoGramos)}</dd></div>
        {p.porPagarCentavos !== null && <div><dt>Por pagar</dt><dd>{dinero(p.porPagarCentavos)}</dd></div>}
        <div><dt>Superficie</dt><dd>{hectareas(p.hectareas)}</dd></div>
      </dl>
      <section className="bloque">
        <div className="seccion-cabeza"><h2>Fincas</h2>{editar && <Boton chico onClick={() => setVentana('finca')}><Plus aria-hidden />Registrar finca</Boton>}</div>
        {p.listaFincas.length === 0 ? <Vacio icono={<MapPinned aria-hidden />} titulo="Sin fincas registradas">Para comprarle cacao hay que saber de qué finca viene.</Vacio> : (
          <div className="tabla-marco">
            <table className="tabla tabla-apilada">
              <thead><tr><th>Código</th><th>Finca</th><th>Estado</th><th>Variedad</th><th className="derecha">Superficie</th><th className="derecha">Cupo usado</th></tr></thead>
              <tbody>
                {p.listaFincas.map((f) => (
                  <FilaEnlace key={f.id} a={`/origen/fincas/${f.id}`}>
                    <td><Codigo a={`/origen/fincas/${f.id}`}>{f.codigo}</Codigo></td><td><strong>{f.nombre}</strong></td><td><SelloFinca estado={f.habilitacion.estado} /></td>
                    <td>{VARIEDADES[f.variedad]}</td><td className="derecha">{hectareas(f.hectareas)}</td><td className="derecha" data-rotulo="Cupo">{porciento(f.cupo.uso)}</td>
                  </FilaEnlace>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {p.entregas && <section className="bloque"><h2>Compras</h2><TablaCompras compras={p.entregas} vacio="Todavía no ha entregado cacao." /></section>}
      {ventana === 'editar' && <VentanaProductor productor={p} alCerrar={() => setVentana(null)} />}
      {ventana === 'finca' && <VentanaFinca dueno={p} alCerrar={() => setVentana(null)} alTerminar={(id) => void ir(`/origen/fincas/${id}`)} />}
    </>
  );
}
