import { useState, type FormEvent } from 'react';
import { cliente, pedir } from '../../api.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { CampoTexto, useFormulario } from '../../piezas/formulario.tsx';

export function Clave() {
  useTitulo('Mi contraseña');
  const f = useFormulario({ actual: '', nueva: '', repetida: '' });
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (f.valores.nueva !== f.valores.repetida) { f.setErrores({ repetida: 'No coincide con la nueva.' }); return; }
    setOcupado(true);
    try {
      await pedir('POST', '/api/clave', { actual: f.valores.actual, nueva: f.valores.nueva });
      avisar('Contraseña cambiada. Entra con la nueva.');
      cliente.clear();
      location.assign('/entrar');
    } catch (error) { f.mostrar(error); setOcupado(false); }
  };
  return (
    <form ref={f.ref} onSubmit={(e) => void enviar(e)} noValidate className="pila angosto">
      <p className="suave">Al cambiarla se cerrarán todas tus sesiones, también las de otros equipos.</p>
      <CampoTexto etiqueta="Contraseña actual" tipo="password" autoComplete="current-password" {...f.campo('actual')} />
      <CampoTexto etiqueta="Contraseña nueva" tipo="password" autoComplete="new-password" ayuda="Al menos 10 caracteres. Una frase corta es fácil de recordar." {...f.campo('nueva')} />
      <CampoTexto etiqueta="Repite la nueva" tipo="password" autoComplete="new-password" {...f.campo('repetida')} />
      {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
      <div><Boton type="submit" tono="principal" ocupado={ocupado}>Cambiar contraseña</Boton></div>
    </form>
  );
}
