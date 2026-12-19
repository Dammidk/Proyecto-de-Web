import { MapPinned, Plus, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { VARIEDADES, type EstadoFinca, type FincaResumen } from '@tendal/nucleo';
import { useActual, useDatos } from '../../api.ts';
import { coincide, cuantos, hectareas, porciento } from '../../formato.ts';
import { Boton, BotonEnlace, Codigo, Datos, Encabezado, Medidor, SelloFinca, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { ClaveMapa, Mapa, type Figura } from '../../piezas/Mapa.tsx';
import { VentanaFinca } from './formularios.tsx';
import { PestanasOrigen } from './PestanasOrigen.tsx';


export default function Origen() {
  useTitulo('Origen');
  const { permite } = useActual();
  const fincas = useDatos<FincaResumen[]>('/api/fincas');
  const [creando, setCreando] = useState(false);
  const ir = useNavigate();
  return (
    <>
      <Encabezado titulo="Origen" acciones={permite('origen.editar') && <Boton tono="principal" onClick={() => setCreando(true)}><Plus aria-hidden />Registrar finca</Boton>}>
        Cada finca, con su lindero y lo que le falta para vender a la Unión Europea.
      </Encabezado>
      <PestanasOrigen />
      <Datos de={fincas}>{(lista) => lista.length === 0 ? (
        <Vacio icono={<MapPinned aria-hidden />} titulo="Todavía no hay fincas" accion={permite('origen.editar') && <div className="grupo"><BotonEnlace to="/origen/productores"><Users aria-hidden />Registrar un productor</BotonEnlace></div>}>
          Empieza por el productor. Después registra su finca y ubícala en el mapa.
        </Vacio>
      ) : <Explorador fincas={lista} />}</Datos>
      {creando && <VentanaFinca alCerrar={() => setCreando(false)} alTerminar={(id) => void ir(`/origen/fincas/${id}`)} />}
    </>
  );
}

const ESTADOS: [EstadoFinca, string][] = [['HABILITADA', 'Habilitadas'], ['PENDIENTE', 'Con pendientes'], ['BLOQUEADA', 'Bloqueadas']];

function Explorador({ fincas }: { fincas: FincaResumen[] }) {
  const ir = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const [busqueda, setBusqueda] = useState('');
  const [senalada, setSenalada] = useState<string | null>(null);
  const estado = parametros.get('estado');
  const cupo = parametros.has('cupo');
  const visibles = useMemo(() => fincas.filter((f) => (!estado || f.habilitacion.estado === estado) && (!cupo || f.cupo.nivel !== 'HOLGADO')
    && coincide(busqueda, f.codigo, f.nombre, f.productor.nombre, f.canton, f.sector)), [fincas, estado, cupo, busqueda]);
  const figuras: Figura[] = visibles.flatMap((f) => (f.geometria ? [{ id: f.id, geometria: f.geometria, tono: f.habilitacion.estado, titulo: `${f.codigo} · ${f.nombre}` }] : []));
  const filtrar = (clave: string, valor: string | null) => setParametros(valor === null ? {} : { [clave]: valor }, { replace: true });
  const sinMapa = visibles.length - figuras.length;

  return (
    <div className="explorador">
      <div className="explorador-lista">
        <label className="buscar"><Search aria-hidden size={18} /><span className="oculto">Buscar finca</span><input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Finca, productor o sector" /></label>
        <div className="filtros" role="group" aria-label="Filtrar fincas">
          <button type="button" className="filtro" aria-pressed={!estado && !cupo} onClick={() => filtrar('', null)}>Todas</button>
          {ESTADOS.map(([e, texto]) => <button key={e} type="button" className="filtro" aria-pressed={estado === e} onClick={() => filtrar('estado', e)}>{texto} {fincas.filter((f) => f.habilitacion.estado === e).length}</button>)}
          <button type="button" className="filtro" aria-pressed={cupo} onClick={() => filtrar('cupo', '1')}>Cerca del cupo</button>
        </div>
        <p className="menor suave" aria-live="polite">{cuantos(visibles.length, 'finca')}{sinMapa > 0 && `, ${sinMapa} sin ubicar en el mapa`}</p>
        {visibles.length === 0 ? <Vacio titulo="Ninguna finca coincide">Prueba con otro nombre o quita el filtro.</Vacio> : (
          <ul className="fincas">
            {visibles.map((f) => (
              <li key={f.id} className={senalada === f.id ? 'senalada' : ''} onMouseEnter={() => setSenalada(f.id)} onMouseLeave={() => setSenalada(null)}>
                <Link to={`/origen/fincas/${f.id}`}>
                  <span className="fincas-linea"><strong>{f.nombre}</strong><Codigo>{f.codigo}</Codigo></span>
                  <span className="menor suave">{f.productor.nombre}. {f.sector}, {f.canton}</span>
                  <span className="fincas-linea"><SelloFinca estado={f.habilitacion.estado} /><span className="menor suave">{hectareas(f.hectareas)}, {VARIEDADES[f.variedad]}</span></span>
                  {f.habilitacion.motivos[0] && <span className="menor fincas-motivo">{f.habilitacion.motivos[0].mensaje}</span>}
                  {f.cupo.nivel !== 'HOLGADO' && <span className="fincas-cupo menor">Cupo usado: {porciento(f.cupo.uso)}<Medidor uso={f.cupo.uso} nivel={f.cupo.nivel} rotulo="Cupo usado" /></span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="explorador-mapa">
        <Mapa figuras={figuras} resaltada={senalada} alSenalar={setSenalada} alElegir={(id) => void ir(`/origen/fincas/${id}`)} rotulo="Mapa de fincas" />
        <ClaveMapa tonos={[['HABILITADA', 'Habilitada'], ['PENDIENTE', 'Con pendientes'], ['BLOQUEADA', 'Bloqueada']]} />
      </div>
    </div>
  );
}
