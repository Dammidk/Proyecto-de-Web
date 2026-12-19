import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { CANTONES, CLAVE_MINIMA, type SesionActual } from '@tendal/nucleo';
import { CLAVE_SESION, cliente, pedir, useDatos, useSesion } from '../api.ts';
import { ActivarFactor, FormularioClave } from '../piezas/Acceso.tsx';
import { Boton, Nota, useTitulo } from '../piezas/basicas.tsx';
import { CampoLista, CampoTexto, useFormulario } from '../piezas/formulario.tsx';
import { Marca } from '../piezas/Marco.tsx';
import { CajaRastreo } from '../piezas/Viaje.tsx';

/** Solo se vuelve a direcciones de esta misma aplicación. */
const destinoSeguro = (ruta: string | null) => (ruta?.startsWith('/') && !ruta.startsWith('//') && !ruta.includes('\\') ? ruta : '/');

const guardarSesion = (s: SesionActual) => { cliente.clear(); cliente.setQueryData(CLAVE_SESION, s); };
const salir = async () => { await pedir('POST', '/api/salir').catch(() => null); cliente.clear(); cliente.setQueryData(CLAVE_SESION, null); };

export default function Entrar() {
  useTitulo('Entrar');
  const [parametros] = useSearchParams();
  const sesion = useSesion();
  const paso = sesion.data?.paso ?? null;
  // Al activar el segundo factor, la sesión ya sirve, pero faltan por guardar los códigos de respaldo.
  const [activando, setActivando] = useState(false);
  useEffect(() => { if (paso === 'ACTIVAR_FACTOR') setActivando(true); }, [paso]);
  const seguir = () => { setActivando(false); void cliente.invalidateQueries({ queryKey: CLAVE_SESION }); };

  if (sesion.data && !paso && !activando) return <Navigate to={destinoSeguro(parametros.get('volver'))} replace />;
  return (
    <div className="entrar">
      <section className="entrar-marca surcos">
        <Marca />
        <div>
          <p className="entrar-lema">De la finca a quien lo recibe, con el origen de cada gramo demostrado.</p>
          <ol className="entrar-pasos"><li>Origen</li><li>Acopio</li><li>Bodega</li><li>Embarques</li></ol>
        </div>
        <div className="entrar-rastreo"><h2>¿Tienes una guía?</h2><p>No necesitas una cuenta para saber dónde va.</p><CajaRastreo /></div>
        <Link to="/rastrear" className="entrar-rastreo-enlace">Rastrear una guía</Link>
      </section>
      <main className="entrar-forma">
        {!sesion.data ? <Puerta /> : activando ? (
          <Paso titulo="Protege tu cuenta" texto={`${sesion.data.organizacion.nombre} pide un segundo factor para tu rol.`}><ActivarFactor alTerminar={seguir} /></Paso>
        ) : paso === 'CODIGO' ? <PasoCodigo /> : (
          <Paso titulo="Pon tu propia contraseña" texto={`Hola, ${sesion.data.usuario.nombre.split(' ')[0]}. La que te entregaron es temporal: desde ahora solo tú sabrás la nueva.`}>
            <FormularioClave persona={sesion.data.usuario} rotuloActual="Contraseña temporal" boton="Guardar y empezar" alTerminar={seguir} />
          </Paso>
        )}
      </main>
    </div>
  );
}

const Paso = ({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) => (
  <div className="entrar-paso pila">
    <div><h1>{titulo}</h1><p className="suave">{texto}</p></div>
    {children}
    <div><Boton tono="ligero" chico onClick={() => void salir()}>Entrar con otra cuenta</Boton></div>
  </div>
);

function PasoCodigo() {
  const f = useFormulario({ codigo: '' });
  const [ocupado, setOcupado] = useState(false);
  const [respaldo, setRespaldo] = useState(false);
  const enviar = async (codigo: string) => {
    setOcupado(true);
    try { guardarSesion(await pedir<SesionActual>('POST', '/api/entrar/codigo', { codigo })); } catch (error) { f.poner({ codigo: '' }); f.mostrar(error); } finally { setOcupado(false); }
  };
  const campo = f.campo('codigo');
  return (
    <Paso titulo="Escribe tu código" texto={respaldo ? 'Usa uno de los códigos que guardaste al activar el segundo factor.' : 'Abre la aplicación de códigos en tu teléfono.'}>
      <form ref={f.ref} onSubmit={(e) => { e.preventDefault(); void enviar(f.valores.codigo); }} noValidate className="pila">
        {respaldo ? <CampoTexto key="respaldo" etiqueta="Código de respaldo" placeholder="abcde-12345" maxLength={12} {...campo} /> : (
          // Con los seis números completos no hace falta buscar el botón.
          <CampoTexto key="codigo" etiqueta="Los seis números" numerico autoComplete="one-time-code" placeholder="000 000" maxLength={7} {...campo}
            alCambiar={(v) => { campo.alCambiar(v); if (/^\d{6}$/.test(v.replace(/\s/g, '')) && !ocupado) void enviar(v); }} />
        )}
        {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
        <Boton type="submit" tono="principal" ancho ocupado={ocupado}>{ocupado ? 'Un momento…' : 'Continuar'}</Boton>
        <Boton tono="ligero" onClick={() => { setRespaldo(!respaldo); f.poner({ codigo: '' }); }}>{respaldo ? 'Usar mi teléfono' : 'No tengo mi teléfono'}</Boton>
      </form>
    </Paso>
  );
}

function Puerta() {
  const estado = useDatos<{ registroAbierto: boolean }>('/api/estado');
  const [nueva, setNueva] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const f = useFormulario({ correo: '', clave: '', organizacion: '', canton: '', nombre: '' });

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      const { correo, clave } = f.valores;
      const s = await pedir<SesionActual>('POST', nueva ? '/api/organizaciones' : '/api/entrar', nueva ? f.valores : { correo, clave });
      guardarSesion(s);
    } catch (error) { f.mostrar(error); } finally { setOcupado(false); }
  };
  return (
        <form ref={f.ref} onSubmit={(e) => void enviar(e)} noValidate className="pila">
          <h1>{nueva ? 'Crea tu organización' : 'Entra a tu organización'}</h1>
          {nueva && <>
            <CampoTexto etiqueta="Nombre de la organización" {...f.campo('organizacion')} autoComplete="organization" />
            <CampoLista etiqueta="Cantón" {...f.campo('canton')} vacia="Elige el cantón" opciones={CANTONES.map((c) => [c, c])} />
            <CampoTexto etiqueta="Tu nombre" {...f.campo('nombre')} autoComplete="name" />
          </>}
          <CampoTexto etiqueta="Correo" tipo="email" {...f.campo('correo')} autoComplete="username" />
          <CampoTexto etiqueta="Contraseña" tipo="password" {...f.campo('clave')} autoComplete={nueva ? 'new-password' : 'current-password'} ayuda={nueva ? `Al menos ${CLAVE_MINIMA} caracteres. Una frase corta es fácil de recordar.` : undefined} />
          {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
          <Boton type="submit" tono="principal" ancho ocupado={ocupado}>{ocupado ? 'Un momento…' : nueva ? 'Crear organización' : 'Entrar'}</Boton>
          {estado.data?.registroAbierto && <Boton tono="ligero" onClick={() => { setNueva(!nueva); f.setErrores({}); f.setProblema(null); }}>{nueva ? 'Ya tengo una cuenta' : 'Crear una organización nueva'}</Boton>}
          {!nueva && <p className="menor suave">¿Olvidaste tu contraseña? Gerencia puede darte una nueva desde Ajustes.</p>}
        </form>
  );
}
