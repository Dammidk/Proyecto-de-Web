import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { FICHA_DE_ROL, ROLES, type MiCuenta } from '@tendal/nucleo';
import { pedir, useAccion, useActual, useDatos } from '../../api.ts';
import { fecha } from '../../formato.ts';
import { ActivarFactor, FormularioClave, ListaAccesos, ListaSesiones, Respaldos } from '../../piezas/Acceso.tsx';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Datos, Nota, Sello, useTitulo } from '../../piezas/basicas.tsx';
import { CampoTexto, Ventana, VentanaFormulario } from '../../piezas/formulario.tsx';

export function Cuenta() {
  useTitulo('Mi cuenta');
  return <Datos de={useDatos<MiCuenta>('/api/mi-cuenta')}>{(d) => <Detalle d={d} />}</Datos>;
}

function Detalle({ d }: { d: MiCuenta }) {
  const { sesion: { usuario, organizacion } } = useActual();
  const [ventana, setVentana] = useState<'activar' | 'quitar' | 'respaldos' | 'clave' | null>(null);
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const refrescar = useAccion(() => Promise.resolve(null));
  const cerrar = useAccion((id?: string) => pedir('DELETE', `/api/mi-cuenta/sesiones${id ? `/${id}` : ''}`), () => avisar('Sesión cerrada'));
  const ficha = FICHA_DE_ROL[usuario.rol];
  const terminar = () => { setVentana(null); setCodigos(null); refrescar.mutate(undefined); };
  const fallo = { onError: (e: Error) => avisar(e.message, true) };
  return (
    <div className="dos-columnas">
      <div className="pila-seccion">
        <section className="pila-corta">
          <h2>{usuario.nombre}</h2>
          <dl className="datos">
            <dt>Correo</dt><dd>{usuario.correo}</dd>
            <dt>Organización</dt><dd>{organizacion.nombre}</dd>
            <dt>Tu rol</dt><dd>{ROLES[usuario.rol]}</dd>
            <dt>Qué haces</dt><dd>{ficha.hace}</dd>
            <dt>Límite</dt><dd>{ficha.limite}</dd>
            {d.accesoHasta && <><dt>Tu acceso termina</dt><dd>{fecha(d.accesoHasta)}</dd></>}
          </dl>
        </section>
        <section className="pila-corta">
          <div className="seccion-cabeza"><h2>Código del teléfono</h2><Sello tono={d.factorActivo ? 'verde' : d.factorExigido ? 'rojo' : 'neutro'}>{d.factorActivo ? 'Activo' : d.factorExigido ? 'Sin activar' : 'Opcional'}</Sello></div>
          {d.factorActivo ? <>
            <p className="suave">Al entrar te pedimos, además, el código de tu teléfono. Te quedan {d.respaldos} códigos de respaldo.</p>
            {d.respaldos <= 2 && <Nota tono="ambar">Te quedan pocos códigos de respaldo. Genera otros antes de que se acaben.</Nota>}
            <div className="grupo"><Boton chico onClick={() => setVentana('respaldos')}>Generar códigos nuevos</Boton><Boton chico onClick={() => setVentana('quitar')}>Cambiar de teléfono o quitar</Boton></div>
          </> : <>
            <p className="suave">Como en la banca por internet: además de la contraseña, escribes seis números que te da una aplicación del teléfono. Así nadie entra por ti aunque sepa tu contraseña.</p>
            <div><Boton onClick={() => setVentana('activar')}><ShieldCheck aria-hidden />Activar</Boton></div>
          </>}
        </section>
        <section className="pila-corta">
          <h2>Contraseña</h2>
          <p className="suave">Al cambiarla se cierran tus sesiones en los demás equipos.</p>
          <div><Boton onClick={() => setVentana('clave')}><KeyRound aria-hidden />Cambiar contraseña</Boton></div>
        </section>
      </div>
      <div className="pila-seccion">
        <section className="pila-corta">
          <div className="seccion-cabeza"><h2>Sesiones abiertas</h2>{d.sesiones.length > 1 && <Boton chico ocupado={cerrar.isPending} onClick={() => cerrar.mutate(undefined, fallo)}>Cerrar las demás</Boton>}</div>
          <ListaSesiones sesiones={d.sesiones} accion={(s) => !s.actual && <Boton chico tono="ligero" aria-label="Cerrar esta sesión" onClick={() => cerrar.mutate(s.id, fallo)}><LogOut aria-hidden />Cerrar</Boton>} />
        </section>
        <section className="pila-corta"><h2>Últimos ingresos</h2><ListaAccesos accesos={d.accesos} /></section>
      </div>

      {ventana === 'activar' && <Ventana titulo="Activar el código del teléfono" alCerrar={terminar}><div className="ventana-cuerpo"><ActivarFactor alTerminar={terminar} /></div></Ventana>}
      {ventana === 'clave' && <Ventana titulo="Cambiar contraseña" alCerrar={() => setVentana(null)}><div className="ventana-cuerpo"><FormularioClave persona={usuario} alTerminar={terminar} /></div></Ventana>}
      {codigos && <Ventana titulo="Códigos de respaldo nuevos" alCerrar={terminar}><div className="ventana-cuerpo"><Respaldos codigos={codigos} alTerminar={terminar} /></div></Ventana>}
      {ventana === 'respaldos' && (
        <VentanaFormulario titulo="Generar códigos nuevos" boton="Generar" alCerrar={() => setVentana(null)} inicial={{ clave: '' }}
          enviar={(v) => pedir<{ respaldos: string[] }>('POST', '/api/mi-cuenta/factor/respaldos', v)} alTerminar={(r) => setCodigos(r.respaldos)}>
          {(f) => <><p>Los que tengas guardados dejarán de servir.</p><CampoTexto etiqueta="Tu contraseña" tipo="password" autoComplete="current-password" {...f.campo('clave')} /></>}
        </VentanaFormulario>
      )}
      {ventana === 'quitar' && (
        <VentanaFormulario titulo="Quitar el código del teléfono" boton="Quitar" peligro exito="Código del teléfono desactivado" alCerrar={() => setVentana(null)} inicial={{ clave: '' }}
          enviar={(v) => pedir('POST', '/api/mi-cuenta/factor/baja', v)}>
          {(f) => <>
            <p>{d.factorExigido ? 'Tu organización lo exige: al quitarlo, tendrás que activarlo en el teléfono nuevo para seguir.' : 'Tu cuenta quedará protegida solo por la contraseña.'}</p>
            <CampoTexto etiqueta="Tu contraseña" tipo="password" autoComplete="current-password" {...f.campo('clave')} />
          </>}
        </VentanaFormulario>
      )}
    </div>
  );
}
