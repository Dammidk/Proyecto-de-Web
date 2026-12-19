import { type FormEvent, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { CANTONES, type SesionActual } from '@tendal/nucleo';
import { CLAVE_SESION, cliente, pedir, useDatos, useSesion } from '../api.ts';
import { Boton, Nota, useTitulo } from '../piezas/basicas.tsx';
import { CampoLista, CampoTexto, useFormulario } from '../piezas/formulario.tsx';
import { Marca } from '../piezas/Marco.tsx';

/** Solo se vuelve a direcciones de esta misma aplicación. */
const destinoSeguro = (ruta: string | null) => (ruta?.startsWith('/') && !ruta.startsWith('//') && !ruta.includes('\\') ? ruta : '/');

export default function Entrar() {
  useTitulo('Entrar');
  const [parametros] = useSearchParams();
  const sesion = useSesion();
  const estado = useDatos<{ registroAbierto: boolean }>('/api/estado');
  const [nueva, setNueva] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const f = useFormulario({ correo: '', clave: '', organizacion: '', canton: '', nombre: '' });
  if (sesion.data) return <Navigate to={destinoSeguro(parametros.get('volver'))} replace />;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      const { correo, clave } = f.valores;
      const s = await pedir<SesionActual>('POST', nueva ? '/api/organizaciones' : '/api/entrar', nueva ? f.valores : { correo, clave });
      cliente.clear();
      cliente.setQueryData(CLAVE_SESION, s);
    } catch (error) { f.mostrar(error); } finally { setOcupado(false); }
  };
  return (
    <div className="entrar">
      <section className="entrar-marca surcos">
        <Marca />
        <div>
          <p className="entrar-lema">Del productor al puerto, con el origen de cada gramo demostrado.</p>
          <ol className="entrar-pasos"><li>Origen</li><li>Acopio</li><li>Bodega</li><li>Embarques</li></ol>
        </div>
      </section>
      <main className="entrar-forma">
        <form ref={f.ref} onSubmit={(e) => void enviar(e)} noValidate className="pila">
          <h1>{nueva ? 'Crea tu organización' : 'Entra a tu organización'}</h1>
          {nueva && <>
            <CampoTexto etiqueta="Nombre de la organización" {...f.campo('organizacion')} autoComplete="organization" />
            <CampoLista etiqueta="Cantón" {...f.campo('canton')} vacia="Elige el cantón" opciones={CANTONES.map((c) => [c, c])} />
            <CampoTexto etiqueta="Tu nombre" {...f.campo('nombre')} autoComplete="name" />
          </>}
          <CampoTexto etiqueta="Correo" tipo="email" {...f.campo('correo')} autoComplete="username" />
          <CampoTexto etiqueta="Contraseña" tipo="password" {...f.campo('clave')} autoComplete={nueva ? 'new-password' : 'current-password'} ayuda={nueva ? 'Al menos 10 caracteres.' : undefined} />
          {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
          <Boton type="submit" tono="principal" ancho ocupado={ocupado}>{ocupado ? 'Un momento…' : nueva ? 'Crear organización' : 'Entrar'}</Boton>
          {estado.data?.registroAbierto && <Boton tono="ligero" onClick={() => { setNueva(!nueva); f.setErrores({}); f.setProblema(null); }}>{nueva ? 'Ya tengo una cuenta' : 'Crear una organización nueva'}</Boton>}
          {!nueva && <p className="menor suave">¿Olvidaste tu contraseña? Gerencia puede darte una nueva desde Ajustes.</p>}
        </form>
      </main>
    </div>
  );
}
