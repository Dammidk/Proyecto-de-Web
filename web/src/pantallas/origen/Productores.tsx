import { Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { ProductorResumen } from '@tendal/nucleo';
import { useActual, useDatos } from '../../api.ts';
import { coincide, cuantos, dinero, hectareas, masa } from '../../formato.ts';
import { Boton, Codigo, Datos, Encabezado, FilaEnlace, Solo, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { VentanaProductor } from './formularios.tsx';
import { PestanasOrigen } from './PestanasOrigen.tsx';

export default () => <Solo con="ver.productores"><Productores /></Solo>;

function Productores() {
  useTitulo('Productores');
  const { permite } = useActual();
  const ir = useNavigate();
  const lista = useDatos<ProductorResumen[]>('/api/productores');
  const [creando, setCreando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const crear = permite('origen.editar') && <Boton tono="principal" onClick={() => setCreando(true)}><Plus aria-hidden />Registrar productor</Boton>;
  return (
    <>
      <Encabezado titulo="Origen" acciones={crear}>Las familias que entregan cacao y lo que han vendido en la campaña.</Encabezado>
      <PestanasOrigen />
      <Datos de={lista}>{(todos) => {
        const visibles = todos.filter((p) => coincide(busqueda, p.nombre, p.codigo, p.identificacion, p.sector, p.canton));
        if (todos.length === 0) return <Vacio icono={<Users aria-hidden />} titulo="Todavía no hay productores" accion={crear}>Registra a quien entrega el cacao. Después podrás agregar sus fincas.</Vacio>;
        return (
          <div className="pila bloque-corto">
            <div className="barra">
              <label className="buscar"><Search aria-hidden size={18} /><span className="oculto">Buscar productor</span><input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, cédula o sector" /></label>
              <span className="menor suave" aria-live="polite">{cuantos(visibles.length, 'productor', 'productores')}</span>
            </div>
            {visibles.length === 0 ? <Vacio titulo="Nadie coincide">Prueba con otra parte del nombre.</Vacio> : (
              <div className="tabla-marco">
                <table className="tabla tabla-apilada">
                  <thead><tr><th>Código</th><th>Nombre</th><th>Sector</th><th className="derecha">Fincas</th><th className="derecha">Superficie</th><th className="derecha">Entregado en la campaña</th>{permite('ver.compras') && <th className="derecha">Por pagar</th>}</tr></thead>
                  <tbody>
                    {visibles.map((p) => (
                      <FilaEnlace key={p.id} a={`/origen/productores/${p.id}`}>
                        <td><Codigo a={`/origen/productores/${p.id}`}>{p.codigo}</Codigo></td>
                        <td><strong>{p.nombre}</strong></td>
                        <td className="suave entera">{p.sector}, {p.canton}</td>
                        <td className="derecha" data-rotulo="Fincas">{p.fincas}</td>
                        <td className="derecha">{hectareas(p.hectareas)}</td>
                        <td className="derecha" data-rotulo="Entregado">{masa(p.entregadoGramos)}</td>
                        {p.porPagarCentavos !== null && <td className="derecha" data-rotulo="Por pagar">{p.porPagarCentavos > 0 ? <strong>{dinero(p.porPagarCentavos)}</strong> : <span className="nada">Nada</span>}</td>}
                      </FilaEnlace>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }}</Datos>
      {creando && <VentanaProductor alCerrar={() => setCreando(false)} alTerminar={(id) => void ir(`/origen/productores/${id}`)} />}
    </>
  );
}
