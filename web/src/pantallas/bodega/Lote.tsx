import { ArrowDownLeft, ArrowUpRight, Droplets, Flag, Scissors, Sun, TrendingDown } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { estaRetenido, HUMEDAD_MAXIMA, TIPOS_MOVIMIENTO, VARIEDADES, type Destino, type LoteDetalle, type MovimientoLote, type Rastro as DatosRastro } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { cuantos, decimal, diasDesde, escribirNumero, fechaHora, kg, leerNumero, masa, porciento } from '../../formato.ts';
import { Boton, Codigo, Datos, Encabezado, FilaEnlace, NOMBRE_DESTINO, Nota, Sello, SelloFinca, useTitulo } from '../../piezas/basicas.tsx';
import { CampoArea, CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';
import { Rastro } from '../../piezas/Rastro.tsx';

type Operacion = 'secado' | 'division' | 'merma' | 'destino' | 'medicion';

export default function Lote() {
  const { id } = useParams();
  return <Datos de={useDatos<LoteDetalle>(`/api/lotes/${id}`)}>{(l) => <Detalle key={l.id} l={l} />}</Datos>;
}

function Detalle({ l }: { l: LoteDetalle }) {
  useTitulo(`Lote ${l.codigo}`);
  const { permite } = useActual();
  const [operacion, setOperacion] = useState<Operacion | null>(null);
  const rastro = useDatos<DatosRastro>(`/api/rastro?codigo=${l.codigo}`);
  const vacio = l.saldoGramos === 0;
  const seco = l.estado === 'SECO';
  const humedo = seco && (l.humedad === null || l.humedad > HUMEDAD_MAXIMA);
  const otro: Destino = l.destino === 'UE' ? 'NACIONAL' : 'UE';
  return (
    <>
      <Encabezado titulo={<span className="codigo codigo-grande">{l.codigo}</span>}
        acciones={permite('bodega.mover') && !vacio && <>
          <Boton tono={!seco || humedo ? 'principal' : undefined} onClick={() => setOperacion('secado')}><Sun aria-hidden />Secar</Boton>
          {seco && <Boton onClick={() => setOperacion('medicion')}><Droplets aria-hidden />Medir humedad</Boton>}
          <Boton onClick={() => setOperacion('division')}><Scissors aria-hidden />Dividir</Boton>
          <Boton onClick={() => setOperacion('merma')}><TrendingDown aria-hidden />Merma</Boton>
          <Boton onClick={() => setOperacion('destino')}><Flag aria-hidden />Cambiar destino</Boton>
        </>}>
        Cacao {VARIEDADES[l.variedad]}, {seco ? 'seco' : `en baba desde hace ${cuantos(diasDesde(l.creadoEn), 'día')}`}. {l.ubicacion ?? 'Sin ubicación anotada'}
      </Encabezado>

      <dl className="cuentas cuentas-fila">
        <div><dt>En bodega</dt><dd>{vacio ? 'Agotado' : kg(l.saldoGramos)}</dd></div>
        <div><dt>Destino</dt><dd>{NOMBRE_DESTINO[l.destino]}</dd></div>
        <div><dt>Humedad</dt><dd>{!seco ? 'En baba' : l.humedad === null ? 'Sin medir' : `${decimal(l.humedad)} %`}</dd></div>
        <div><dt>Fincas de origen</dt><dd>{l.fincas}</dd></div>
      </dl>
      {!vacio && estaRetenido(l) && (
        <Nota tono="ambar" titulo={`Lote retenido: ${cuantos(l.fincasSinHabilitar, 'finca dejó', 'fincas dejaron')} de estar habilitada`}>No puede ir a la Unión Europea ni mezclarse con otros. Resuelve el pendiente de la finca, que está marcada en el origen, o pásalo a mercado nacional.</Nota>
      )}

      <section className="bloque">
        <h2>El camino de este cacao</h2>
        <Datos de={rastro}>{(r) => <Rastro datos={r} />}</Datos>
      </section>

      <div className="dos-columnas bloque">
        <section className="pila-corta">
          <h2>De qué fincas es</h2>
          {l.origenes.length === 0 ? <p className="suave">Todo el cacao de este lote ya salió.</p> : (
            <table className="tabla">
              <thead><tr><th>Finca</th><th>Estado</th><th className="derecha">Peso</th><th className="derecha">Parte</th></tr></thead>
              <tbody>
                {l.origenes.map((o) => (
                  <FilaEnlace key={o.finca.id} a={`/origen/fincas/${o.finca.id}`}>
                    <td><Codigo a={`/origen/fincas/${o.finca.id}`}>{o.finca.codigo}</Codigo> {o.productor}</td><td><SelloFinca estado={o.estado} /></td><td className="derecha">{kg(o.gramos)}</td><td className="derecha">{porciento(o.gramos / l.saldoGramos)}</td>
                  </FilaEnlace>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="pila-corta">
          <h2>Movimientos</h2>
          <ol className="movimientos">{l.movimientos.map((m) => <Movimiento key={m.id} m={m} />)}</ol>
        </section>
      </div>
      {operacion && <VentanaOperacion l={l} operacion={operacion} otro={otro} alCerrar={() => setOperacion(null)} />}
    </>
  );
}

const DESTINOS = { lote: '/bodega', embarque: '/embarques', recepcion: '/acopio' } as const;
function Movimiento({ m }: { m: MovimientoLote }) {
  const { permite } = useActual();
  const enlace = m.otro && (m.otro.tipo !== 'recepcion' || permite('ver.compras')) ? { a: `${DESTINOS[m.otro.tipo]}/${m.otro.id}` } : {};
  return (
    <li className={m.entra ? 'entra' : 'sale'}>
      {m.entra ? <ArrowDownLeft aria-label="Entró" size={18} /> : <ArrowUpRight aria-label="Salió" size={18} />}
      <div><strong>{TIPOS_MOVIMIENTO[m.tipo]}</strong> {m.otro && <Codigo {...enlace}>{m.otro.codigo}</Codigo>}{m.motivo && <p className="menor">{m.motivo}</p>}<p className="menor suave">{m.usuario}, {fechaHora(m.creadoEn)}</p></div>
      <b>{m.entra ? '+' : '-'}{kg(m.gramos)}</b>
    </li>
  );
}

function VentanaOperacion({ l, operacion, otro, alCerrar }: { l: LoteDetalle; operacion: Operacion; otro: Destino; alCerrar: () => void }) {
  const ir = useNavigate();
  const { sesion: { politica } } = useActual();
  const aLote = (r: { id: string } | null) => { if (r) void ir(`/bodega/${r.id}`); };
  const ruta = `/api/lotes/${l.id}/${operacion}`;
  const peso = (kilos: string) => { const n = leerNumero(kilos); return n === null ? null : n * 1000; };

  if (operacion === 'secado') {
    const baba = l.estado === 'BABA';
    const { minimo, maximo } = politica.rendimientoSecado;
    return (
      <VentanaFormulario titulo={`Secar ${l.codigo}`} boton="Guardar secado" exito="Secado registrado" alCerrar={alCerrar} alTerminar={aLote} inicial={{ kilos: '', humedad: '', ubicacion: l.ubicacion ?? '' }}
        enviar={(v) => pedir<{ id: string }>('POST', ruta, { kilos: leerNumero(v.kilos), humedad: leerNumero(v.humedad), ubicacion: v.ubicacion })}>
        {(f) => {
          const sale = peso(f.valores.kilos);
          return <>
            <p>Entran <strong>{kg(l.saldoGramos)}</strong>: el lote completo. {baba ? `Lo normal es que salgan entre ${masa(l.saldoGramos * minimo)} y ${masa(l.saldoGramos * maximo)} de grano seco.` : 'Solo pierde agua, así que debe salir menos peso.'}</p>
            <div className="fila-campos"><CampoTexto etiqueta="Peso que salió" numerico sufijo="kg" {...f.campo('kilos')} /><CampoTexto etiqueta="Humedad final" numerico sufijo="%" {...f.campo('humedad')} /></div>
            <CampoTexto etiqueta="Ubicación" opcional {...f.campo('ubicacion')} maxLength={60} />
            {sale !== null && sale > 0 && sale < l.saldoGramos && <Nota>Se pierden {kg(l.saldoGramos - sale)} de agua. Rendimiento de {porciento(sale / l.saldoGramos)}.</Nota>}
          </>;
        }}
      </VentanaFormulario>
    );
  }
  if (operacion === 'division') {
    return (
      <VentanaFormulario titulo={`Dividir ${l.codigo}`} boton="Separar" exito="Lote dividido" alCerrar={alCerrar} alTerminar={aLote} inicial={{ kilos: '', ubicacion: '' }}
        enviar={(v) => pedir<{ id: string }>('POST', ruta, { kilos: leerNumero(v.kilos), ubicacion: v.ubicacion })}>
        {(f) => <>
          <p>Tiene <strong>{kg(l.saldoGramos)}</strong>. Lo que separes pasará a un lote nuevo con la misma proporción de cada finca.</p>
          <div className="fila-campos"><CampoTexto etiqueta="Peso que se separa" numerico sufijo="kg" {...f.campo('kilos')} /><CampoTexto etiqueta="Ubicación" opcional {...f.campo('ubicacion')} maxLength={60} /></div>
        </>}
      </VentanaFormulario>
    );
  }
  if (operacion === 'merma') {
    return (
      <VentanaFormulario titulo={`Registrar merma en ${l.codigo}`} boton="Registrar merma" exito="Merma registrada" alCerrar={alCerrar} inicial={{ kilos: '', motivo: '' }}
        enviar={(v) => pedir('POST', ruta, { kilos: leerNumero(v.kilos), motivo: v.motivo })}>
        {(f) => <>
          <p>Cacao que se pierde por limpieza, derrame o daño. Se descuenta a todas sus fincas en proporción y no se puede revertir.</p>
          <CampoTexto etiqueta="Peso perdido" numerico sufijo="kg" {...f.campo('kilos')} ayuda={`El lote tiene ${kg(l.saldoGramos)}.`} />
          <CampoArea etiqueta="Motivo" {...f.campo('motivo')} maxLength={300} />
        </>}
      </VentanaFormulario>
    );
  }
  if (operacion === 'medicion') {
    return (
      <VentanaFormulario titulo={`Medir ${l.codigo}`} boton="Guardar medición" exito="Medición guardada" alCerrar={alCerrar} inicial={{ humedad: escribirNumero(l.humedad), ubicacion: l.ubicacion ?? '' }}
        enviar={(v) => pedir('POST', ruta, { humedad: leerNumero(v.humedad), ubicacion: v.ubicacion })}>
        {(f) => {
          const h = leerNumero(f.valores.humedad);
          return <>
            <div className="fila-campos"><CampoTexto etiqueta="Humedad" numerico sufijo="%" {...f.campo('humedad')} /><CampoTexto etiqueta="Ubicación" opcional {...f.campo('ubicacion')} maxLength={60} /></div>
            {h !== null && <Sello tono={h <= HUMEDAD_MAXIMA ? 'verde' : 'ambar'}>{h <= HUMEDAD_MAXIMA ? 'Se puede embarcar' : `Sobre ${HUMEDAD_MAXIMA} %: hay que secarlo más`}</Sello>}
            <p className="menor suave">Si el peso cambió, usa Secar: así la pérdida de agua queda registrada.</p>
          </>;
        }}
      </VentanaFormulario>
    );
  }
  return (
    <VentanaFormulario titulo={`Pasar ${l.codigo} a ${otro === 'UE' ? 'la Unión Europea' : 'mercado nacional'}`} boton="Cambiar destino" exito="Destino cambiado" alCerrar={alCerrar} inicial={{ motivo: '' }}
      enviar={(v) => pedir('POST', ruta, { destino: otro, ...v })}>
      {(f) => <>
        <p>{otro === 'UE' ? 'Solo es posible si todas sus fincas están habilitadas hoy.' : 'Podrá mezclarse con cacao de fincas sin habilitar. Para volver, todas sus fincas tendrán que estar habilitadas.'}</p>
        <CampoArea etiqueta="Motivo" {...f.campo('motivo')} maxLength={300} />
      </>}
    </VentanaFormulario>
  );
}
