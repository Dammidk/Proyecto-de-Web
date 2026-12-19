import { Check, Copy, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ACCIONES, FICHA_DE_ROL, INCOMPATIBLES, puede, ROLES, SEGUNDO_FACTOR, type Accion, type Rol, type SegundoFactor, type UsuarioResumen } from '@tendal/nucleo';
import { pedir, useActual, useDatos } from '../../api.ts';
import { fecha, hace, hoy } from '../../formato.ts';
import { SelloAcceso } from '../../piezas/Acceso.tsx';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Datos, FilaEnlace, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { CampoOpciones, CampoTexto, Ventana, VentanaFormulario, type Formulario } from '../../piezas/formulario.tsx';

const LISTA = Object.keys(ROLES) as Rol[];
const OPCIONES = LISTA.map((valor) => ({ valor, texto: ROLES[valor], detalle: `${FICHA_DE_ROL[valor].hace}. ${FICHA_DE_ROL[valor].limite}.` }));
export type Entrega = { nombre: string; clave: string };

export function CamposDeAcceso({ f }: { f: Formulario<{ rol: string; accesoHasta: string }> }) {
  return <>
    <div className="opciones-altas"><CampoOpciones<Rol> etiqueta="Rol" {...f.campo('rol')} opciones={OPCIONES} /></div>
    <CampoTexto etiqueta="Último día de acceso" opcional tipo="date" min={hoy()} {...f.campo('accesoHasta')} ayuda="Para auditores, certificadoras y personal de temporada. Después de ese día ya no puede entrar." />
  </>;
}

/** La contraseña temporal se ve una vez. Caduca y obliga a poner una propia. */
export const VentanaEntrega = ({ entrega, alCerrar }: { entrega: Entrega; alCerrar: () => void }) => (
  <Ventana titulo={`Contraseña temporal de ${entrega.nombre}`} alCerrar={alCerrar}>
    <div className="ventana-cuerpo">
      <p>Entrégasela en persona o por un medio seguro. Sirve durante 72 horas y, al entrar, tendrá que poner una propia.</p>
      <code className="huella huella-grande">{entrega.clave}</code>
      <Nota tono="ambar">Al cerrar esta ventana no se podrá volver a ver.</Nota>
    </div>
    <div className="ventana-pie"><Boton onClick={() => void navigator.clipboard.writeText(entrega.clave).then(() => avisar('Contraseña copiada'))}><Copy aria-hidden />Copiar</Boton><Boton tono="principal" onClick={alCerrar}>Ya la entregué</Boton></div>
  </Ventana>
);

export function Equipo() {
  useTitulo('Equipo');
  const { sesion } = useActual();
  const usuarios = useDatos<UsuarioResumen[]>('/api/usuarios');
  const [ventana, setVentana] = useState<'nuevo' | 'factor' | null>(null);
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const politica = sesion.organizacion.segundoFactor;
  return (
    <div className="pila-seccion">
      <section className="pila">
        <div className="seccion-cabeza">
          <p className="suave">Cada persona entra con su propia cuenta. Así se sabe quién hizo qué.</p>
          <Boton tono="principal" onClick={() => setVentana('nuevo')}><UserPlus aria-hidden />Dar acceso</Boton>
        </div>
        <Datos de={usuarios}>{(lista) => <><Cobertura lista={lista} /><Personas lista={lista} yo={sesion.usuario.id} /></>}</Datos>
      </section>
      <section className="pila-corta">
        <div className="seccion-cabeza"><h2>Código del teléfono</h2><Boton chico onClick={() => setVentana('factor')}>Cambiar</Boton></div>
        <p className="suave"><strong>{SEGUNDO_FACTOR[politica]}.</strong> Son seis números que se piden después de la contraseña, como en la banca por internet.</p>
      </section>
      <MatrizDeRoles />
      {ventana === 'nuevo' && (
        <VentanaFormulario titulo="Dar acceso a una persona" boton="Crear acceso" alCerrar={() => setVentana(null)} inicial={{ nombre: '', correo: '', rol: '', accesoHasta: '' }}
          enviar={(v) => pedir<{ claveTemporal: string }>('POST', '/api/usuarios', v).then((r) => ({ nombre: v.nombre, clave: r.claveTemporal }))} alTerminar={setEntrega}>
          {(f) => <><CampoTexto etiqueta="Nombre" {...f.campo('nombre')} /><CampoTexto etiqueta="Correo" tipo="email" {...f.campo('correo')} /><CamposDeAcceso f={f as unknown as Formulario<{ rol: string; accesoHasta: string }>} /></>}
        </VentanaFormulario>
      )}
      {ventana === 'factor' && (
        <VentanaFormulario titulo="¿A quién se le exige?" boton="Guardar" exito="Listo, quedó actualizado" alCerrar={() => setVentana(null)} inicial={{ segundoFactor: politica as string }}
          enviar={(v) => pedir('PUT', '/api/seguridad', v)}>
          {(f) => <>
            <div className="opciones-altas"><CampoOpciones<SegundoFactor> etiqueta="Código del teléfono" {...f.campo('segundoFactor')} opciones={(Object.keys(SEGUNDO_FACTOR) as SegundoFactor[]).map((valor) => ({ valor, texto: SEGUNDO_FACTOR[valor] }))} /></div>
            <p className="menor suave">A quien se le exija y no lo tenga, se le pedirá activarlo en cuanto siga trabajando.</p>
          </>}
        </VentanaFormulario>
      )}
      {entrega && <VentanaEntrega entrega={entrega} alCerrar={() => setEntrega(null)} />}
    </div>
  );
}

/** Si falta alguien en un puesto, lo termina haciendo Gerencia y se pierde la revisión entre dos personas. */
function Cobertura({ lista }: { lista: UsuarioResumen[] }) {
  const faltan = LISTA.filter((r) => r !== 'CONSULTA' && r !== 'GERENCIA' && !lista.some((u) => u.rol === r && u.activo));
  if (faltan.length === 0) return null;
  return <Nota titulo={`Nadie ocupa todavía: ${faltan.map((r) => ROLES[r].toLowerCase()).join(', ')}`}>Mientras tanto lo hace Gerencia. Con otra persona en cada puesto, nadie se aprueba a sí mismo.</Nota>;
}

const Personas = ({ lista, yo }: { lista: UsuarioResumen[]; yo: string }) => (
  <div className="tabla-marco"><table className="tabla tabla-apilada">
    <thead><tr><th>Persona</th><th>Rol</th><th>Acceso</th><th>Código del teléfono</th><th>Último ingreso</th><th>Termina</th></tr></thead>
    <tbody>{lista.map((u) => (
      <FilaEnlace key={u.id} a={`/ajustes/equipo/${u.id}`}>
        <td className="entera"><Link to={`/ajustes/equipo/${u.id}`} onClick={(e) => e.stopPropagation()}><strong>{u.nombre}</strong></Link>{u.id === yo && <span className="suave"> (tú)</span>}<div className="menor suave">{u.correo}</div></td>
        <td>{ROLES[u.rol]}</td>
        <td><SelloAcceso estado={u.estado} /></td>
        <td className="renglon" data-rotulo="Código del teléfono">{u.factorActivo ? <span className="grupo-chico"><ShieldCheck aria-hidden size={17} />Activo</span> : <span className="nada">Sin activar</span>}</td>
        <td className="renglon" data-rotulo="Último ingreso"><span>{u.ultimoIngreso ? hace(u.ultimoIngreso) : <span className="nada">Nunca</span>}{u.sesiones > 0 && <span className="conectado">En línea</span>}</span></td>
        <td className="renglon" data-rotulo="Termina">{u.accesoHasta ? fecha(u.accesoHasta) : <span className="nada">Sin fecha</span>}</td>
      </FilaEnlace>
    ))}</tbody>
  </table></div>
);

/** Se dibuja con las mismas reglas que aplica el servidor: no puede quedar desactualizada. */
const MatrizDeRoles = () => (
  <section className="pila">
    <div><h2>Qué puede cada rol</h2><p className="suave">Cada quien ve y hace lo que su trabajo necesita, y nada más.</p></div>
    <div className="tabla-marco"><table className="tabla matriz">
      <thead><tr><th>Tarea</th>{LISTA.map((r) => <th key={r} scope="col">{ROLES[r]}</th>)}</tr></thead>
      <tbody>{(Object.keys(ACCIONES) as Accion[]).map((a) => (
        <tr key={a}><th scope="row">{ACCIONES[a]}</th>{LISTA.map((r) => <td key={r}>{puede(r, a) ? <Check aria-label="Sí" size={18} /> : <span className="oculto">No</span>}</td>)}</tr>
      ))}</tbody>
    </table></div>
    <h3>Lo que nunca queda en las mismas manos</h3>
    <ul className="incompatibles">{INCOMPATIBLES.map((i) => <li key={i.una + i.otra}><span><strong>{ACCIONES[i.una]}</strong> y <strong>{ACCIONES[i.otra].toLowerCase()}</strong></span><span className="suave">{i.riesgo}</span></li>)}</ul>
    <p className="menor suave">Gerencia es la excepción, porque responde por todo. Lo que haga queda con su nombre en el historial.</p>
  </section>
);
