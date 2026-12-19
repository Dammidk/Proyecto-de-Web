import { useState } from 'react';
import { VARIEDADES, type EstadoGrano, type Precio, type Variedad } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { dinero, fecha, hoy, leerNumero } from '../../formato.ts';
import { Boton, Datos, Sello, useTitulo } from '../../piezas/basicas.tsx';
import { CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';

const FILAS = (['NACIONAL', 'CCN51', 'MIXTO'] as const).flatMap((variedad) => (['SECO', 'BABA'] as const).map((estado) => ({ variedad, estado })));
const nombre = (v: Variedad, e: EstadoGrano) => `${VARIEDADES[v]} ${e === 'BABA' ? 'en baba' : 'seco'}`;

export function Precios() {
  useTitulo('Precios');
  const { permite } = useActual();
  const precios = useDatos<Precio[]>('/api/precios');
  const [editando, setEditando] = useState<{ variedad: Variedad; estado: EstadoGrano; actual: number | null } | null>(null);
  const editable = permite('ajustes.precios');
  return (
    <Datos de={precios}>{(lista) => (
      <div className="dos-columnas">
        <section className="pila-corta">
          <h2>Precio vigente, por quintal</h2>
          <table className="tabla">
            <thead><tr><th>Cacao</th><th className="derecha">Precio</th><th>Desde</th>{editable && <th><span className="oculto">Cambiar</span></th>}</tr></thead>
            <tbody>{FILAS.map(({ variedad, estado }) => {
              const p = lista.find((x) => x.variedad === variedad && x.estado === estado && x.desde <= hoy());
              return (
                <tr key={variedad + estado}><td>{nombre(variedad, estado)}</td><td className="derecha">{p ? <strong>{dinero(p.centavosQuintal)}</strong> : <Sello tono="ambar">Sin precio</Sello>}</td><td className="suave">{p && fecha(p.desde)}</td>
                  {editable && <td className="derecha"><Boton chico onClick={() => setEditando({ variedad, estado, actual: p?.centavosQuintal ?? null })}>{p ? 'Cambiar' : 'Fijar precio'}</Boton></td>}</tr>
              );
            })}</tbody>
          </table>
          <p className="menor suave">Un precio nuevo no cambia las compras ya registradas.</p>
        </section>
        <section className="pila-corta">
          <h2>Cambios anteriores</h2>
          {lista.length === 0 ? <p className="suave">Todavía no hay precios.</p> : (
            <div className="tabla-marco tabla-alta"><table className="tabla"><thead><tr><th>Desde</th><th>Cacao</th><th className="derecha">Precio</th></tr></thead>
              <tbody>{lista.map((p) => <tr key={p.id}><td>{fecha(p.desde)}</td><td>{nombre(p.variedad, p.estado)}{p.desde > hoy() && <span className="suave"> (programado)</span>}</td><td className="derecha">{dinero(p.centavosQuintal)}</td></tr>)}</tbody></table></div>
          )}
        </section>
        {editando && (
          <VentanaFormulario titulo={nombre(editando.variedad, editando.estado)} boton="Guardar precio" exito="Precio guardado" alCerrar={() => setEditando(null)}
            inicial={{ centavosQuintal: editando.actual === null ? '' : (editando.actual / 100).toFixed(2).replace('.', ','), desde: hoy() }}
            enviar={(v) => { const n = leerNumero(v.centavosQuintal); return pedir('POST', '/api/precios', { variedad: editando.variedad, estado: editando.estado, centavosQuintal: n === null ? null : Math.round(n * 100), desde: v.desde }); }}>
            {(f) => <div className="fila-campos"><CampoTexto etiqueta="Precio por quintal" numerico sufijo="$" {...f.campo('centavosQuintal')} /><CampoTexto etiqueta="Rige desde" tipo="date" {...f.campo('desde')} ayuda="Puedes programarlo para otro día." /></div>}
          </VentanaFormulario>
        )}
      </div>
    )}</Datos>
  );
}
