import { Copy, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ROLES, type Rol, type UsuarioResumen } from '@tendal/nucleo';
import { pedir, useAccion, useActual, useDatos } from '../../api.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Datos, Nota, Sello, useTitulo } from '../../piezas/basicas.tsx';
import { CampoOpciones, CampoTexto, Ventana, VentanaFormulario } from '../../piezas/formulario.tsx';

const PUEDE: Record<Rol, string> = {
  GERENCIA: 'Todo: precios, autorizaciones, cierre de embarques y equipo',
  CAMPO: 'Registra fincas y las evalúa. No compra',
  ACOPIO: 'Compra y paga. No evalúa fincas',
  BODEGA: 'Mueve lotes y prepara embarques',
  CONSULTA: 'Solo mira',
};
const OPCIONES = (Object.keys(ROLES) as Rol[]).map((valor) => ({ valor, texto: ROLES[valor], detalle: PUEDE[valor] }));

export function Equipo() {
  useTitulo('Equipo');
  const { sesion } = useActual();
  const usuarios = useDatos<UsuarioResumen[]>('/api/usuarios');
  const [abierta, setAbierta] = useState<'nuevo' | UsuarioResumen | null>(null);
  const [entrega, setEntrega] = useState<{ nombre: string; clave: string } | null>(null);
  const reponer = useAccion((u: UsuarioResumen) => pedir<{ claveTemporal: string }>('POST', `/api/usuarios/${u.id}/clave`), (r, u) => { setAbierta(null); setEntrega({ nombre: u.nombre, clave: r.claveTemporal }); });
  return (
    <div className="pila">
      <div className="seccion-cabeza"><p className="suave">Quien compra no evalúa fincas, y quien las evalúa no compra. Así nadie se aprueba a sí mismo.</p><Boton tono="principal" onClick={() => setAbierta('nuevo')}><UserPlus aria-hidden />Dar acceso</Boton></div>
      <Datos de={usuarios}>{(lista) => (
        <div className="tabla-marco"><table className="tabla tabla-apilada">
          <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acceso</th><th><span className="oculto">Cambiar</span></th></tr></thead>
          <tbody>{lista.map((u) => (
            <tr key={u.id}><td className="entera"><strong>{u.nombre}</strong>{u.id === sesion.usuario.id && <span className="suave"> (tú)</span>}</td><td className="suave entera">{u.correo}</td><td>{ROLES[u.rol]}</td><td><Sello tono={u.activo ? 'verde' : 'neutro'}>{u.activo ? 'Activo' : 'Sin acceso'}</Sello></td>
              <td className="derecha"><Boton chico onClick={() => setAbierta(u)}>Cambiar</Boton></td></tr>
          ))}</tbody></table></div>
      )}</Datos>
      {abierta === 'nuevo' && (
        <VentanaFormulario titulo="Dar acceso a una persona" boton="Crear acceso" alCerrar={() => setAbierta(null)} inicial={{ nombre: '', correo: '', rol: '' }}
          enviar={(v) => pedir<{ claveTemporal: string }>('POST', '/api/usuarios', v).then((r) => ({ nombre: v.nombre, clave: r.claveTemporal }))} alTerminar={setEntrega}>
          {(f) => <><CampoTexto etiqueta="Nombre" {...f.campo('nombre')} /><CampoTexto etiqueta="Correo" tipo="email" {...f.campo('correo')} /><div className="opciones-altas"><CampoOpciones<Rol> etiqueta="Rol" {...f.campo('rol')} opciones={OPCIONES} /></div></>}
        </VentanaFormulario>
      )}
      {abierta && abierta !== 'nuevo' && (
        <VentanaFormulario titulo={abierta.nombre} boton="Guardar cambios" exito="Acceso actualizado" alCerrar={() => setAbierta(null)} inicial={{ nombre: abierta.nombre, rol: abierta.rol, activo: abierta.activo }}
          enviar={(v) => pedir('PUT', `/api/usuarios/${abierta.id}`, v)}>
          {(f) => <>
            <CampoTexto etiqueta="Nombre" {...f.campo('nombre')} />
            <div className="opciones-altas"><CampoOpciones<Rol> etiqueta="Rol" {...f.campo('rol')} opciones={OPCIONES} /></div>
            <label className="casilla"><input type="checkbox" checked={f.valores.activo} onChange={(e) => f.poner({ activo: e.target.checked })} />Puede entrar al sistema. Si lo quitas, su sesión se cierra en el acto y su historial se conserva.</label>
            {abierta.id !== sesion.usuario.id && abierta.activo && <div><Boton chico ocupado={reponer.isPending} onClick={() => reponer.mutate(abierta, { onError: (e) => avisar(e.message, true) })}>Dar una contraseña nueva</Boton></div>}
          </>}
        </VentanaFormulario>
      )}
      {entrega && (
        <Ventana titulo={`Contraseña temporal de ${entrega.nombre}`} alCerrar={() => setEntrega(null)}>
          <div className="ventana-cuerpo">
            <p>Entrégasela en persona o por un medio seguro. Solo se muestra una vez; puede cambiarla en Ajustes, Mi contraseña.</p>
            <code className="huella huella-grande">{entrega.clave}</code>
            <Nota tono="ambar">Al cerrar esta ventana no se podrá volver a ver.</Nota>
          </div>
          <div className="ventana-pie"><Boton onClick={() => void navigator.clipboard.writeText(entrega.clave).then(() => avisar('Contraseña copiada'))}><Copy aria-hidden />Copiar</Boton><Boton tono="principal" onClick={() => setEntrega(null)}>Ya la entregué</Boton></div>
        </Ventana>
      )}
    </div>
  );
}
