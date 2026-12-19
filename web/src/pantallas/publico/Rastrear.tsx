import { Link } from 'react-router';
import { useTitulo } from '../../piezas/basicas.tsx';
import { Marca } from '../../piezas/Marco.tsx';
import { CajaRastreo } from '../../piezas/Viaje.tsx';

export default function Rastrear() {
  useTitulo('Rastrear una guía');
  return (
    <main className="rastrear surcos">
      <header><Link to="/rastrear" aria-label="Tendal, rastrear"><Marca /></Link><Link to="/entrar" className="menor">Entrar a la organización</Link></header>
      <div>
        <h1>¿Dónde está tu cacao?</h1>
        <CajaRastreo alEnfocar />
        <dl>
          <div><dt>Si vendiste tu cosecha</dt><dd>Mira tu recibo, si ya te pagaron y a qué país llegó tu cacao.</dd></div>
          <div><dt>Si compraste un embarque</dt><dd>Sigue el viaje, comprueba el origen y confirma que lo recibiste.</dd></div>
        </dl>
      </div>
    </main>
  );
}
