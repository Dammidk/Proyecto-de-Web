import { NavLink } from 'react-router';

export const PestanasOrigen = () => (
  <nav className="pestanas" aria-label="Secciones de origen">
    <NavLink className="pestana" to="/origen" end>Fincas</NavLink>
    <NavLink className="pestana" to="/origen/productores">Productores</NavLink>
  </nav>
);
