import { NavLink } from 'react-router';
import { useActual } from '../../api.ts';

export const PestanasOrigen = () => useActual().permite('ver.productores') && (
  <nav className="pestanas" aria-label="Secciones de origen">
    <NavLink className="pestana" to="/origen" end>Fincas</NavLink>
    <NavLink className="pestana" to="/origen/productores">Productores</NavLink>
  </nav>
);
