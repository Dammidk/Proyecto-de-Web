import { AlertTriangle, Ban, Check, CircleDashed, Info, Lock, Ship, TriangleAlert } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useEffect } from 'react';
import { Link, useNavigate, type LinkProps } from 'react-router';
import { CLAVES_DESTINO, DESTINOS, ROLES, type Accion, type Destino, type EstadoEmbarque, type EstadoFinca, type EstadoPago, type NivelCupo } from '@tendal/nucleo';
import type { UseQueryResult } from '@tanstack/react-query';
import { useActual, type ErrorApi } from '../api.ts';

type Estilo = { tono?: 'principal' | 'fuerte' | 'peligro' | 'ligero' | undefined; chico?: boolean | undefined; ancho?: boolean | undefined };
const claseBoton = ({ tono, chico, ancho }: Estilo) => ['boton', tono && `boton-${tono}`, chico && 'boton-chico', ancho && 'boton-ancho'].filter(Boolean).join(' ');

export function Boton({ tono, chico, ancho, ocupado, disabled, children, type = 'button', ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & Estilo & { ocupado?: boolean }) {
  return <button {...resto} type={type} className={claseBoton({ tono, chico, ancho })} disabled={disabled || ocupado} aria-busy={ocupado || undefined}>{children}</button>;
}
export const BotonEnlace = ({ tono, chico, ancho, ...resto }: LinkProps & Estilo) => <Link {...resto} className={claseBoton({ tono, chico, ancho })} />;
export const BotonDescarga = ({ href, children, chico }: { href: string; children: ReactNode; chico?: boolean }) => <a href={href} download className={claseBoton({ chico })}>{children}</a>;

export function Codigo({ children, a }: { children: string; a?: string }) {
  return a ? <Link to={a} className="codigo" onClick={(e) => e.stopPropagation()}>{children}</Link> : <span className="codigo">{children}</span>;
}

export type Tono = 'verde' | 'ambar' | 'rojo' | 'neutro' | 'viaje';
const ICONOS = { verde: Check, ambar: TriangleAlert, rojo: Ban, neutro: CircleDashed, viaje: Ship };
export function Sello({ tono, children, relleno }: { tono: Tono; children: ReactNode; relleno?: boolean }) {
  const Icono = ICONOS[tono];
  return <span className={`sello sello-${tono}${relleno ? ' sello-relleno' : ''}`}><Icono aria-hidden strokeWidth={2.4} />{children}</span>;
}

export const TONO_FINCA: Record<EstadoFinca, Tono> = { HABILITADA: 'verde', PENDIENTE: 'ambar', BLOQUEADA: 'rojo' };
export const NOMBRE_FINCA: Record<EstadoFinca, string> = { HABILITADA: 'Habilitada', PENDIENTE: 'Le faltan requisitos', BLOQUEADA: 'Bloqueada' };
export const SelloFinca = ({ estado, relleno }: { estado: EstadoFinca; relleno?: boolean }) => <Sello tono={TONO_FINCA[estado]} {...(relleno ? { relleno } : {})}>{NOMBRE_FINCA[estado]}</Sello>;
const EMBARQUE: Record<EstadoEmbarque, [Tono, string]> = { BORRADOR: ['neutro', 'En preparación'], CERRADO: ['verde', 'Cerrado'], DESPACHADO: ['viaje', 'En camino'], ENTREGADO: ['verde', 'Entregado'], ANULADO: ['rojo', 'Anulado'] };
export const SelloEmbarque = ({ estado, relleno }: { estado: EstadoEmbarque; relleno?: boolean }) => <Sello tono={EMBARQUE[estado][0]} {...(relleno ? { relleno } : {})}>{EMBARQUE[estado][1]}</Sello>;
const PAGO: Record<EstadoPago, [Tono, string]> = { PENDIENTE: ['ambar', 'Por pagar'], PAGADA: ['verde', 'Pagada'], ANULADA: ['rojo', 'Anulada'] };
export const SelloPago = ({ estado, relleno }: { estado: EstadoPago; relleno?: boolean }) => <Sello tono={PAGO[estado][0]} {...(relleno ? { relleno } : {})}>{PAGO[estado][1]}</Sello>;
/** Los nombres salen del catálogo de destinos del núcleo: un destino nuevo aparece aquí sin tocar la web. */
export const NOMBRE_DESTINO = Object.fromEntries(CLAVES_DESTINO.map((d) => [d, DESTINOS[d].nombre])) as Record<Destino, string>;

export function Nota({ tono, titulo, children }: { tono?: 'ambar' | 'rojo' | 'verde'; titulo?: string; children?: ReactNode }) {
  const Icono = tono === 'verde' ? Check : tono ? AlertTriangle : Info;
  return <div className={`nota${tono ? ` nota-${tono}` : ''}`} {...(tono === 'rojo' ? { role: 'alert', tabIndex: -1 } : {})}><Icono aria-hidden /><div>{titulo && <strong>{titulo}</strong>}{children}</div></div>;
}

export function Medidor({ uso, previo, nivel = 'HOLGADO', rotulo }: { uso: number; previo?: number; nivel?: NivelCupo; rotulo: string }) {
  const ancho = (n: number) => `${Math.min(100, Math.max(0, n * 100))}%`;
  return (
    <span className={`medidor${nivel === 'CERCA' ? ' medidor-ambar' : nivel === 'EXCEDIDO' ? ' medidor-rojo' : ''}`} role="meter" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(uso, 10) * 100)}>
      <i style={{ width: ancho(uso) }} />
      {previo !== undefined && previo > 0 && previo < uso && <b className="medidor-previo" style={{ width: ancho(previo) }} />}
    </span>
  );
}

export function Vacio({ icono, titulo, children, accion }: { icono?: ReactNode; titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return <div className="vacio">{icono}<strong>{titulo}</strong>{children && <p>{children}</p>}{accion}</div>;
}
function FueraDeSuRol() {
  const { sesion } = useActual();
  return <Vacio icono={<Lock aria-hidden />} titulo="Esto no es parte de tu rol" accion={<BotonEnlace to="/">Ir al panorama</BotonEnlace>}>Entraste como {ROLES[sesion.usuario.rol].toLowerCase()}. Si te corresponde, pide a Gerencia que cambie tu acceso.</Vacio>;
}
/** Pantallas a las que se puede llegar escribiendo la dirección. El servidor vuelve a comprobar el permiso al guardar. */
export const Solo = ({ con, children }: { con: Accion; children: ReactNode }) => (useActual().permite(con) ? <>{children}</> : <FueraDeSuRol />);
export const Cargando = () => <div className="cargando" role="status" aria-label="Cargando"><i /><i /><i /><i /></div>;

/** Muestra los datos cuando llegan; mientras tanto, la espera, y si fallan, qué pasó y cómo seguir. */
export function Datos<T>({ de, children }: { de: UseQueryResult<T, ErrorApi>; children: (datos: T) => ReactNode }) {
  if (de.data !== undefined) return <>{children(de.data)}</>;
  // Reintentar no cambia el rol: se explica en vez de ofrecerlo.
  if (de.error?.codigo === 'SIN_PERMISO') return <FueraDeSuRol />;
  if (de.error) {
    return (
      <Vacio icono={<AlertTriangle aria-hidden />} titulo={de.error.estado === 404 ? 'No está aquí' : 'No pudimos cargar esto'}
        accion={de.error.estado === 404 ? <BotonEnlace to="/">Ir al panorama</BotonEnlace> : <Boton onClick={() => void de.refetch()}>Volver a intentar</Boton>}>
        {de.error.message}
      </Vacio>
    );
  }
  return <Cargando />;
}

export function useTitulo(titulo: string) {
  useEffect(() => { document.title = `${titulo} · Tendal`; }, [titulo]);
}

export function Encabezado({ titulo, antes, children, acciones }: { titulo: ReactNode; antes?: ReactNode; children?: ReactNode; acciones?: ReactNode }) {
  return (
    <header className="encabezado">
      <div>{antes && <div className="encabezado-antes">{antes}</div>}<h1>{titulo}</h1>{children && <div className="encabezado-texto">{children}</div>}</div>
      {acciones && <div className="grupo">{acciones}</div>}
    </header>
  );
}

/** Fila de tabla que abre un detalle. El enlace real va en el código; el clic en la fila es una comodidad. */
export function FilaEnlace({ a, children, className }: { a: string; children: ReactNode; className?: string | undefined }) {
  const ir = useNavigate();
  return <tr data-enlace="" className={className} onClick={() => { if (!getSelection()?.toString()) void ir(a); }}>{children}</tr>;
}
