import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="nav">
      <div className="nav-inner">
        <span className="brand">Style<em>Sense</em> AI</span>
        {user && (
          <nav>
            <NavLink to="/" end>Style me</NavLink>
            <NavLink to="/wardrobe">E-Wardrobe</NavLink>
            <NavLink to="/saved">Saved</NavLink>
            <button className="link" onClick={logout}>Log out</button>
          </nav>
        )}
      </div>
    </header>
  );
}
