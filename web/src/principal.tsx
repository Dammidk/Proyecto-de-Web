import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/saira-stencil-one/latin-400.css';
import './estilos/base.css';
import './estilos/piezas.css';
import './estilos/pantallas.css';
import './estilos/viaje.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Aplicacion } from './Aplicacion.tsx';

createRoot(document.getElementById('raiz')!).render(<StrictMode><Aplicacion /></StrictMode>);
