import { Plus, Ship } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { CLAVES_DESTINO, DESTINOS, ETAPAS_VIAJE, exigeOrigen, type Destino, type EmbarqueResumen } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { cuantos, fecha, masa } from '../../formato.ts';
import { Boton, Codigo, Datos, Encabezado, FilaEnlace, NOMBRE_DESTINO, Sello, SelloEmbarque, useTitulo, Vacio } from '../../piezas/basicas.tsx';
import { CampoOpciones, CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';

export default function Embarques() {
  useTitulo('Embarques');
  const { permite } = useActual();
  const ir = useNavigate();
  const lista = useDatos<EmbarqueResumen[]>('/api/embarques');
  const [creando, setCreando] = useState(false);
  const nuevo = permite('embarque.preparar') && <Boton tono="principal" onClick={() => setCreando(true)}><Plus aria-hidden />Preparar embarque</Boton>;
  return (
    <>
      <Encabezado titulo="Embarques" acciones={nuevo}>Arma la carga, ciérrala con un expediente que nadie puede alterar y síguela hasta que el comprador la reciba.</Encabezado>
      <Datos de={lista}>{(todos) => todos.length === 0
        ? <Vacio icono={<Ship aria-hidden />} titulo="Todavía no hay embarques" accion={nuevo}>Cuando tengas cacao seco y listo, prepara aquí la carga.</Vacio>
        : (
          <div className="tabla-marco">
            <table className="tabla tabla-apilada">
              <thead><tr><th>Embarque</th><th>Comprador</th><th>Destino</th><th>Abierto</th><th className="derecha">Peso</th><th className="derecha">Fincas</th><th>Estado</th></tr></thead>
              <tbody>
                {todos.map((e) => (
                  <FilaEnlace key={e.id} a={`/embarques/${e.id}`} className={e.estado === 'ANULADO' ? 'anulada' : undefined}>
                    <td><Codigo a={`/embarques/${e.id}`}>{e.codigo}</Codigo></td>
                    <td>{e.comprador ? <strong>{e.comprador}</strong> : <span className="nada">Por definir</span>}</td>
                    <td>{e.paisDestino ?? NOMBRE_DESTINO[e.destino]}</td><td>{fecha(e.creadoEn)}</td><td className="derecha">{masa(e.gramos)}</td><td className="derecha" data-rotulo="Fincas">{e.fincas}</td>
                    <td><SelloEmbarque estado={e.estado} />{e.estado === 'DESPACHADO' && e.etapa && <div className="menor suave">{ETAPAS_VIAJE[e.etapa]}</div>}{e.fincasEnRiesgo > 0 && <div><Sello tono="rojo">{cuantos(e.fincasEnRiesgo, 'finca observada', 'fincas observadas')}</Sello></div>}</td>
                  </FilaEnlace>
                ))}
              </tbody>
            </table>
          </div>
        )}</Datos>
      {creando && (
        <VentanaFormulario titulo="Preparar embarque" boton="Crear embarque" exito="Embarque abierto. Agrega los lotes." alCerrar={() => setCreando(false)} inicial={{ destino: 'UE', comprador: '', paisDestino: '', contrato: '' }}
          enviar={(v) => pedir<{ id: string }>('POST', '/api/embarques', v)} alTerminar={(r) => void ir(`/embarques/${r.id}`)}>
          {(f) => <>
            <CampoOpciones<Destino> etiqueta="¿A dónde va?" {...f.campo('destino')} opciones={CLAVES_DESTINO.map((d) => ({
              valor: d, texto: DESTINOS[d].nombre, detalle: exigeOrigen(d) ? 'Exige todas las fincas habilitadas' : 'Acepta cualquier lote seco',
            }))} />
            <CamposComprador f={f} />
            <p className="menor suave">Puedes dejar el comprador para después. Hará falta para cerrar.</p>
          </>}
        </VentanaFormulario>
      )}
    </>
  );
}

type ConComprador = { comprador: string; paisDestino: string; contrato: string };
export function CamposComprador({ f }: { f: { campo: (n: keyof ConComprador) => { nombre: string; valor: string; alCambiar: (v: string) => void; error?: string | undefined } } }) {
  return (
    <>
      <CampoTexto etiqueta="Comprador" {...f.campo('comprador')} maxLength={120} ayuda="Puedes dejarlo para después, pero se necesita para cerrar." />
      <div className="fila-campos"><CampoTexto etiqueta="País de destino" {...f.campo('paisDestino')} maxLength={60} /><CampoTexto etiqueta="Contrato" opcional {...f.campo('contrato')} maxLength={60} /></div>
    </>
  );
}
