import { Combine, Warehouse } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { comprobarMezcla, DIAS_MAXIMOS_EN_BABA, estaRetenido, etapaDeLote, HUMEDAD_MAXIMA, ReglaIncumplida, VARIEDADES, type EtapaLote, type LoteResumen } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { cuantos, decimal, diasDesde, fecha, kg, masa } from '../../formato.ts';
import { Boton, BotonEnlace, Codigo, Datos, Encabezado, FilaEnlace, NOMBRE_DESTINO, Nota, Sello, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';

const ETAPAS: { clave: EtapaLote; nombre: string; detalle: string }[] = [
  { clave: 'BABA', nombre: 'En baba', detalle: 'Fermentando' },
  { clave: 'POR_SECAR', nombre: 'Por secar o medir', detalle: `Sobre ${HUMEDAD_MAXIMA} % de humedad` },
  { clave: 'LISTO_UE', nombre: 'Listo para Europa', detalle: 'Todas sus fincas pueden exportar' },
  { clave: 'LISTO_NACIONAL', nombre: 'Listo, sin Europa', detalle: 'Alguna de sus fincas no está habilitada' },
];

export default function Bodega() {
  useTitulo('Bodega');
  const [todos, setTodos] = useState(false);
  const lotes = useDatos<LoteResumen[]>(`/api/lotes${todos ? '?agotados=true' : ''}`);
  return (
    <>
      <Encabezado titulo="Bodega" acciones={<div className="filtros"><button type="button" className="filtro" aria-pressed={!todos} onClick={() => setTodos(false)}>Con cacao</button><button type="button" className="filtro" aria-pressed={todos} onClick={() => setTodos(true)}>Todos los lotes</button></div>}>
        Cada lote en la etapa en que está. Marca varios para mezclarlos.
      </Encabezado>
      <Datos de={lotes}>{(lista) => lista.length === 0
        ? <Vacio icono={<Warehouse aria-hidden />} titulo="La bodega está vacía" accion={<BotonEnlace to="/acopio">Ir a acopio</BotonEnlace>}>Los lotes nacen con las compras.</Vacio>
        : todos ? <Listado lotes={lista} /> : <Patio lotes={lista} />}</Datos>
    </>
  );
}

function Patio({ lotes }: { lotes: LoteResumen[] }) {
  const { permite } = useActual();
  const ir = useNavigate();
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [mezclando, setMezclando] = useState(false);
  const mover = permite('bodega.mover');
  const seleccion = lotes.filter((l) => elegidos.has(l.id));
  const total = seleccion.reduce((s, l) => s + l.saldoGramos, 0);
  // La misma regla que aplicará el servidor, para avisar antes de intentarlo.
  let impedimento: string | null = null;
  if (seleccion.length > 1) {
    try { comprobarMezcla(seleccion); } catch (e) { if (e instanceof ReglaIncumplida) impedimento = e.message; else throw e; }
  }
  const alternar = (id: string) => setElegidos((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  return (
    <>
      <div className="patio">
        {ETAPAS.map((etapa) => {
          const suyos = lotes.filter((l) => etapaDeLote(l) === etapa.clave);
          return (
            <section key={etapa.nombre} className="patio-etapa">
              <header><h2>{etapa.nombre}</h2><strong>{masa(suyos.reduce((s, l) => s + l.saldoGramos, 0))}</strong><span className="menor suave">{etapa.detalle}</span></header>
              {suyos.length === 0 ? <p className="patio-libre">Sin lotes</p> : (
                <ul>{suyos.map((l) => <Ficha key={l.id} l={l} elegible={mover} elegido={elegidos.has(l.id)} alAlternar={() => alternar(l.id)} />)}</ul>
              )}
            </section>
          );
        })}
      </div>
      {seleccion.length > 0 && (
        <div className="barra-seleccion" role="region" aria-label="Lotes marcados">
          <span><strong>{cuantos(seleccion.length, 'lote marcado', 'lotes marcados')}</strong>, {masa(total)}{impedimento && <em>{impedimento}</em>}</span>
          <div className="grupo"><Boton chico onClick={() => setElegidos(new Set())}>Quitar marcas</Boton><Boton chico tono="fuerte" disabled={seleccion.length < 2 || impedimento !== null} onClick={() => setMezclando(true)}><Combine aria-hidden />Mezclar</Boton></div>
        </div>
      )}
      {mezclando && (
        <VentanaFormulario titulo={`Mezclar ${seleccion.length} lotes`} boton="Mezclar" exito="Lotes mezclados" inicial={{ ubicacion: '' }} alCerrar={() => setMezclando(false)}
          enviar={(v) => pedir<{ id: string }>('POST', '/api/lotes/mezcla', { lotes: seleccion.map((l) => l.id), ...v })} alTerminar={(r) => void ir(`/bodega/${r.id}`)}>
          {(f) => <>
            <p>Se juntará todo el cacao de {seleccion.map((l) => l.codigo).join(', ')} en un lote nuevo de <strong>{masa(total)}</strong> para {NOMBRE_DESTINO[seleccion[0]!.destino].toLowerCase() === 'unión europea' ? 'la Unión Europea' : 'el mercado nacional'}.</p>
            <Nota>Una mezcla no se puede separar después. El lote nuevo conservará el origen de cada kilo.</Nota>
            <CampoTexto etiqueta="Ubicación" opcional ayuda="Por ejemplo, Bodega 1." {...f.campo('ubicacion')} maxLength={60} />
          </>}
        </VentanaFormulario>
      )}
    </>
  );
}

function Ficha({ l, elegible, elegido, alAlternar }: { l: LoteResumen; elegible: boolean; elegido: boolean; alAlternar: () => void }) {
  const dias = diasDesde(l.creadoEn);
  const tarde = l.estado === 'BABA' && dias > DIAS_MAXIMOS_EN_BABA;
  return (
    <li className={`ficha${elegido ? ' ficha-elegida' : ''}`}>
      <Link to={`/bodega/${l.id}`}>
        <span className="codigo">{l.codigo}</span><strong>{masa(l.saldoGramos)}</strong>
        <span className="menor suave">{VARIEDADES[l.variedad]}, {cuantos(l.fincas, 'finca')}</span>
        <span className="menor">{l.estado === 'BABA' ? (tarde ? <Sello tono="rojo">{dias} días en baba</Sello> : dias === 0 ? 'Entró hoy' : cuantos(dias, 'día')) : l.humedad === null ? <Sello tono="ambar">Sin medir</Sello> : `${decimal(l.humedad)} % hum.`}</span>
        {l.destino === 'NACIONAL' && l.estado === 'BABA' && <span className="menor suave ficha-destino">Mercado nacional</span>}
        {l.destino === 'NACIONAL' && etapaDeLote(l) !== 'LISTO_NACIONAL' && <span className="menor suave ficha-destino">Mercado nacional</span>}
        {estaRetenido(l) && <span className="menor ficha-destino"><Sello tono="ambar">Retenido: {cuantos(l.fincasSinHabilitar, 'finca observada', 'fincas observadas')}</Sello></span>}
      </Link>
      {elegible && <label className="ficha-marca"><input type="checkbox" checked={elegido} onChange={alAlternar} /><span className="oculto">Marcar {l.codigo}</span></label>}
    </li>
  );
}

function Listado({ lotes }: { lotes: LoteResumen[] }) {
  return (
    <div className="tabla-marco">
      <table className="tabla">
        <thead><tr><th>Lote</th><th>Cacao</th><th>Destino</th><th>Abierto</th><th className="derecha">Humedad</th><th className="derecha">Fincas</th><th className="derecha">En bodega</th></tr></thead>
        <tbody>
          {lotes.map((l) => (
            <FilaEnlace key={l.id} a={`/bodega/${l.id}`}>
              <td><Codigo a={`/bodega/${l.id}`}>{l.codigo}</Codigo></td><td>{VARIEDADES[l.variedad]}, {l.estado === 'BABA' ? 'en baba' : 'seco'}</td><td>{NOMBRE_DESTINO[l.destino]}</td><td>{fecha(l.creadoEn)}</td>
              <td className="derecha">{l.humedad === null ? <span className="nada">Sin medir</span> : `${decimal(l.humedad)} %`}</td><td className="derecha">{l.fincas || <span className="nada">0</span>}</td>
              <td className="derecha">{l.saldoGramos > 0 ? kg(l.saldoGramos) : <span className="nada">Agotado</span>}</td>
            </FilaEnlace>
          ))}
        </tbody>
      </table>
    </div>
  );
}
