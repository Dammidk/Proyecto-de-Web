import { NavLink, useParams } from 'react-router';
import type { Accion } from '@tendal/nucleo';
import type { ComponentType } from 'react';
import { useActual } from '../../api.ts';
import { Encabezado, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { Cuenta } from './Cuenta.tsx';
import { Equipo } from './Equipo.tsx';
import { Historial } from './Historial.tsx';
import { Politica } from './Politica.tsx';
import { Precios } from './Precios.tsx';

const SECCIONES: { ruta: string; nombre: string; accion?: Accion; Pantalla: ComponentType }[] = [
  { ruta: 'precios', nombre: 'Precios', accion: 'ver.compras', Pantalla: Precios },
  { ruta: 'politica', nombre: 'Política de compra', accion: 'ver.compras', Pantalla: Politica },
  { ruta: 'equipo', nombre: 'Equipo', accion: 'ajustes.usuarios', Pantalla: Equipo },
  { ruta: 'historial', nombre: 'Historial', accion: 'ver.historial', Pantalla: Historial },
  { ruta: 'cuenta', nombre: 'Mi cuenta', Pantalla: Cuenta },
];

export default function Ajustes() {
  const { permite } = useActual();
  const visibles = SECCIONES.filter((s) => !s.accion || permite(s.accion));
  const { seccion = visibles[0]!.ruta } = useParams();
  const actual = visibles.find((s) => s.ruta === seccion);
  useTitulo(actual?.nombre ?? 'Ajustes');
  return (
    <>
      <Encabezado titulo="Ajustes" />
      <nav className="pestanas" aria-label="Secciones de ajustes">
        {visibles.map((s) => <NavLink key={s.ruta} to={`/ajustes/${s.ruta}`} className="pestana" aria-current={s.ruta === seccion ? 'page' : undefined}>{s.nombre}</NavLink>)}
      </nav>
      <div className="bloque-corto">{actual ? <actual.Pantalla /> : <Nota>Esta sección no existe o tu rol no la puede abrir.</Nota>}</div>
    </>
  );
}
