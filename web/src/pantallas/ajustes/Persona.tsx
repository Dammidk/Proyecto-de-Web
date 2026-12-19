import { KeyRound, LogOut, PencilLine, ShieldOff, TimerReset } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { FICHA_DE_ROL, ROLES, type UsuarioDetalle } from '@tendal/nucleo';
import { pedir, useActual, useDatos, type Metodo } from '../../api.ts';
import { fecha, fechaHora, hace } from '../../formato.ts';
import { ListaAccesos, ListaSesiones, SelloAcceso } from '../../piezas/Acceso.tsx';
import { Boton, Datos, Encabezado, Nota, Solo, useTitulo } from '../../piezas/basicas.tsx';
import { CampoTexto, VentanaFormulario, type Formulario } from '../../piezas/formulario.tsx';
import { CamposDeAcceso, VentanaEntrega, type Entrega } from './Equipo.tsx';

type Accion = { titulo: string; texto: string; boton: string; exito: string; metodo: Metodo; ruta: string; peligro?: boolean };

export default function Persona() {
  const { id } = useParams();
  const { permite } = useActual();
  const datos = useDatos<UsuarioDetalle>(permite('ajustes.usuarios') ? `/api/usuarios/${id}` : null);
  return <Solo con="ajustes.usuarios"><Datos de={datos}>{(u) => <Detalle u={u} />}</Datos></Solo>;
}

function Detalle({ u }: { u: UsuarioDetalle }) {
  useTitulo(u.nombre);
  const { sesion } = useActual();
  const [editando, setEditando] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const propia = u.id === sesion.usuario.id;
  const ficha = FICHA_DE_ROL[u.rol];
  const base = `/api/usuarios/${u.id}`;
  const acciones: [boolean, typeof KeyRound, Accion][] = [
    [u.estado === 'EN_PAUSA', TimerReset, { titulo: 'Quitar la pausa', texto: 'La cuenta descansa 15 minutos después de cinco intentos fallidos. Antes de quitarla, confirma con la persona que los intentos fueron suyos.', boton: 'Quitar la pausa', exito: 'Ya puede volver a entrar', metodo: 'DELETE', ruta: `${base}/pausa` }],
    [u.activo, KeyRound, { titulo: 'Dar una contraseña nueva', texto: 'La anterior deja de servir y se cierran sus sesiones. Recibirás una temporal para entregarle.', boton: 'Generar contraseña', exito: '', metodo: 'POST', ruta: `${base}/clave` }],
    [u.factorActivo, ShieldOff, { titulo: 'Quitar el código de su teléfono', texto: 'Hazlo solo si perdió el teléfono y los códigos de respaldo, y después de comprobar que es la misma persona. Podrá entrar con su contraseña y activarlo otra vez.', boton: 'Quitar código del teléfono', exito: 'Código del teléfono quitado', metodo: 'DELETE', ruta: `${base}/factor`, peligro: true }],
    [u.sesionesAbiertas.length > 0, LogOut, { titulo: 'Cerrar sus sesiones', texto: 'Tendrá que volver a entrar en todos sus equipos.', boton: 'Cerrar sesiones', exito: 'Sesiones cerradas', metodo: 'DELETE', ruta: `${base}/sesiones` }],
  ];
  return (
    <>
      <Encabezado antes={<Link to="/ajustes/equipo">Equipo</Link>} titulo={u.nombre} acciones={<Boton onClick={() => setEditando(true)}><PencilLine aria-hidden />Cambiar acceso</Boton>}>
        {ROLES[u.rol]}. {u.correo}
      </Encabezado>
      <div className="dos-columnas">
        <div className="pila-seccion">
          <section className="pila-corta">
            <div className="seccion-cabeza"><h2>Su acceso</h2><SelloAcceso estado={u.estado} /></div>
            <dl className="datos">
              <dt>Para quién es el rol</dt><dd>{ficha.quien}</dd>
              <dt>Qué hace</dt><dd>{ficha.hace}</dd>
              <dt>Límite</dt><dd>{ficha.limite}</dd>
              <dt>Código del teléfono</dt><dd>{u.factorActivo ? 'Activo' : 'Sin activar'}</dd>
              <dt>Tiene acceso desde</dt><dd>{fecha(u.creadoEn)}</dd>
              <dt>Termina</dt><dd>{u.accesoHasta ? fecha(u.accesoHasta) : 'Sin fecha'}</dd>
              <dt>Último ingreso</dt><dd>{u.ultimoIngreso ? `${fechaHora(u.ultimoIngreso)}, ${hace(u.ultimoIngreso)}` : 'Nunca'}</dd>
            </dl>
            {propia ? <Nota>Esta es tu cuenta. Tu contraseña, tu teléfono y tus sesiones están en <Link to="/ajustes/cuenta">Mi cuenta</Link>.</Nota> : (
              <div className="grupo">{acciones.filter(([visible]) => visible).map(([, Icono, a]) => <Boton key={a.ruta} chico onClick={() => setAccion(a)}><Icono aria-hidden />{a.titulo}</Boton>)}</div>
            )}
          </section>
          <section className="pila-corta"><h2>Sesiones abiertas</h2><ListaSesiones sesiones={u.sesionesAbiertas} /></section>
          <section className="pila-corta"><h2>Ingresos</h2><ListaAccesos accesos={u.accesos} /></section>
        </div>
        <section className="pila-corta">
          <h2>Lo último que hizo</h2>
          {u.actividad.length === 0 ? <p className="suave">Todavía no ha registrado nada.</p> : (
            <ol className="historia">{u.actividad.map((e) => <li key={e.secuencia}><span>{e.resumen}</span><span className="menor suave">{fechaHora(e.ocurridoEn)}</span></li>)}</ol>
          )}
        </section>
      </div>
      {editando && (
        <VentanaFormulario titulo={`Acceso de ${u.nombre}`} boton="Guardar cambios" exito="Acceso actualizado" alCerrar={() => setEditando(false)}
          inicial={{ nombre: u.nombre, rol: u.rol as string, activo: u.activo, accesoHasta: u.accesoHasta ?? '' }} enviar={(v) => pedir('PUT', base, v)}>
          {(f) => <>
            <CampoTexto etiqueta="Nombre" {...f.campo('nombre')} />
            {!propia && <>
              <CamposDeAcceso f={f as unknown as Formulario<{ rol: string; accesoHasta: string }>} />
              <label className="casilla"><input type="checkbox" checked={f.valores.activo} onChange={(e) => f.poner({ activo: e.target.checked })} />Puede entrar al sistema. Si lo quitas, sus sesiones se cierran en el acto y su historial se conserva.</label>
            </>}
          </>}
        </VentanaFormulario>
      )}
      {accion && (
        <VentanaFormulario titulo={accion.titulo} boton={accion.boton} {...(accion.exito ? { exito: accion.exito } : {})} {...(accion.peligro ? { peligro: true } : {})} alCerrar={() => setAccion(null)} inicial={{}}
          enviar={() => pedir<{ claveTemporal?: string } | null>(accion.metodo, accion.ruta)} alTerminar={(r) => { if (r?.claveTemporal) setEntrega({ nombre: u.nombre, clave: r.claveTemporal }); }}>
          {() => <p>{accion.texto}</p>}
        </VentanaFormulario>
      )}
      {entrega && <VentanaEntrega entrega={entrega} alCerrar={() => setEntrega(null)} />}
    </>
  );
}
