import { QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { createBrowserRouter, useRouteError } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { cliente } from './api.ts';
import { Avisos } from './piezas/avisos.tsx';
import { Boton, Cargando } from './piezas/basicas.tsx';
import { Marco, NoEncontrada } from './piezas/Marco.tsx';

/** Cada pantalla se descarga al visitarla: en el campo, los datos móviles cuestan. */
const perezosa = (cargar: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await cargar()).default });

function Fallo() {
  const error = useRouteError();
  console.error(error);
  return (
    <main className="contenido"><div className="vacio"><strong>Esta pantalla no se pudo abrir</strong>
      <p>Puede que se haya cortado la conexión o que haya una versión nueva. Recarga para continuar; lo guardado no se pierde.</p>
      <Boton tono="principal" onClick={() => location.reload()}>Recargar</Boton></div></main>
  );
}

const rutas = createBrowserRouter([
  {
    errorElement: <Fallo />, hydrateFallbackElement: <main className="contenido"><Cargando /></main>,
    children: [
      {
        element: <Marco />,
        children: [
          { index: true, lazy: perezosa(() => import('./pantallas/Panorama.tsx')) },
          { path: 'origen', lazy: perezosa(() => import('./pantallas/origen/Origen.tsx')) },
          { path: 'origen/productores', lazy: perezosa(() => import('./pantallas/origen/Productores.tsx')) },
          { path: 'origen/productores/:id', lazy: perezosa(() => import('./pantallas/origen/Productor.tsx')) },
          { path: 'origen/fincas/:id', lazy: perezosa(() => import('./pantallas/origen/Finca.tsx')) },
          { path: 'origen/fincas/:id/lindero', lazy: perezosa(() => import('./pantallas/origen/Lindero.tsx')) },
          { path: 'acopio', lazy: perezosa(() => import('./pantallas/acopio/Acopio.tsx')) },
          { path: 'acopio/nueva', lazy: perezosa(() => import('./pantallas/acopio/Bascula.tsx')) },
          { path: 'acopio/:id', lazy: perezosa(() => import('./pantallas/acopio/Compra.tsx')) },
          { path: 'bodega', lazy: perezosa(() => import('./pantallas/bodega/Bodega.tsx')) },
          { path: 'bodega/:id', lazy: perezosa(() => import('./pantallas/bodega/Lote.tsx')) },
          { path: 'embarques', lazy: perezosa(() => import('./pantallas/embarques/Embarques.tsx')) },
          { path: 'embarques/:id', lazy: perezosa(() => import('./pantallas/embarques/Embarque.tsx')) },
          { path: 'rastreo', lazy: perezosa(() => import('./pantallas/Rastreo.tsx')) },
          { path: 'ajustes/equipo/:id', lazy: perezosa(() => import('./pantallas/ajustes/Persona.tsx')) },
          { path: 'ajustes/:seccion?', lazy: perezosa(() => import('./pantallas/ajustes/Ajustes.tsx')) },
        ],
      },
      { path: 'entrar', lazy: perezosa(() => import('./pantallas/Entrar.tsx')) },
      { path: 'rastrear', lazy: perezosa(() => import('./pantallas/publico/Rastrear.tsx')) },
      { path: 'o/:codigo', lazy: perezosa(() => import('./pantallas/publico/Origen.tsx')) },
      { path: 'r/:recibo', lazy: perezosa(() => import('./pantallas/publico/Recibo.tsx')) },
      { path: '*', element: <NoEncontrada /> },
    ],
  },
]);

export const Aplicacion = () => <QueryClientProvider client={cliente}><RouterProvider router={rutas} /><Avisos /></QueryClientProvider>;
