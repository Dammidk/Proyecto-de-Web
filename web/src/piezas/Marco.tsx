import { ChevronDown, LayoutDashboard, LogOut, MapPinned, Scale, Search, Settings, Ship, UserRound, Warehouse } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { escribirGuia, leerGuia, puede, ROLES } from '@tendal/nucleo';
import { cambiarSesion, pedir, useAccion, useSesion } from '../api.ts';
import { BotonEnlace, Datos, useTitulo } from './basicas.tsx';

/** Las cuatro estaciones por las que pasa el cacao, en orden. */
const ESTACIONES = [['/origen', 'Origen', MapPinned], ['/acopio', 'Acopio', Scale], ['/bodega', 'Bodega', Warehouse], ['/embarques', 'Embarques', Ship]] as const;

export const Marca = () => <span className="marca"><svg viewBox="0 0 24 18" aria-hidden><path d="M1.500 4c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0M1.500 9c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0M1.500 14c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0" /></svg>Tendal</span>;

function Buscar() {
  const ir = useNavigate();
  const [codigo, setCodigo] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!codigo.trim()) return;
    // Una guía de doce caracteres es pública: puede ser de un embarque o de un recibo.
    const guia = leerGuia(codigo);
    void ir(guia ? `/rastrear?guia=${escribirGuia(guia)}` : `/rastreo?codigo=${encodeURIComponent(codigo.trim())}`);
    setCodigo('');
  };
  return (
    <form className="cabecera-buscar" role="search" onSubmit={enviar}>
      <Search aria-hidden size={17} />
      <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Rastrear L-0012" aria-label="Rastrear un código de finca, compra, lote o embarque, o una guía" maxLength={20} />
    </form>
  );
}

function MenuPersona() {
  const { data } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setAbierto(false), [pathname]);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !caja.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('pointerdown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => { document.removeEventListener('pointerdown', cerrar); document.removeEventListener('keydown', cerrar); };
  }, [abierto]);
  const salir = useAccion(() => pedir('POST', '/api/salir'), () => cambiarSesion(null));
  const { usuario, organizacion } = data!;
  return (
    <div className="menu" ref={caja}>
      <button type="button" className="cabecera-persona" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <span className="cabecera-nombre">{usuario.nombre}<small>{ROLES[usuario.rol]}</small></span><span className="iniciales" aria-hidden>{usuario.nombre.split(' ').slice(0, 2).map((p) => p[0]).join('')}</span><ChevronDown size={16} aria-hidden />
      </button>
      {abierto && (
        <div className="menu-hoja">
          <div className="menu-titulo"><strong>{organizacion.nombre}</strong><div className="menor suave">{usuario.correo}</div></div>
          <Link to="/rastreo"><Search aria-hidden />Rastrear un código</Link>
          <Link to="/ajustes/cuenta"><UserRound aria-hidden />Mi cuenta</Link>
          {puede(usuario.rol, 'ver.compras') && <Link to="/ajustes"><Settings aria-hidden />Ajustes</Link>}
          <button type="button" onClick={() => salir.mutate(undefined)}><LogOut aria-hidden />Salir</button>
        </div>
      )}
    </div>
  );
}

export function Marco() {
  const sesion = useSesion();
  const { pathname, search } = useLocation();
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const rol = sesion.data?.usuario.rol;
  const estaciones = ESTACIONES.filter(([ruta]) => ruta !== '/acopio' || (rol && puede(rol, 'ver.compras')));
  return (
    <Datos de={sesion}>
      {(s) => !s || s.paso ? <Navigate to={`/entrar?volver=${encodeURIComponent(pathname + search)}`} replace /> : (
        <>
          <a className="salto" href="#contenido">Saltar al contenido</a>
          <header className="cabecera">
            <div className="cabecera-fila">
              <Link to="/" aria-label="Tendal, ir al panorama"><Marca /></Link>
              <nav className="recorrido" aria-label="Principal">
                <NavLink to="/" end className="recorrido-inicio">Panorama</NavLink>
                <ol>{estaciones.map(([ruta, nombre]) => <li key={ruta}><NavLink to={ruta}><i aria-hidden />{nombre}</NavLink></li>)}</ol>
              </nav>
              <Buscar />
              <MenuPersona />
            </div>
          </header>
          <main id="contenido" className="contenido"><Outlet /></main>
          <nav className="barra-movil" aria-label="Principal">
            <NavLink to="/" end><LayoutDashboard aria-hidden />Panorama</NavLink>
            {estaciones.map(([ruta, nombre, Icono]) => <NavLink key={ruta} to={ruta}><Icono aria-hidden />{nombre}</NavLink>)}
          </nav>
        </>
      )}
    </Datos>
  );
}

export function NoEncontrada() {
  useTitulo('No encontrada');
  return <main className="contenido"><div className="vacio"><h1>Esta página no existe</h1><p>Puede que el enlace esté incompleto.</p><BotonEnlace to="/">Ir al panorama</BotonEnlace></div></main>;
}
