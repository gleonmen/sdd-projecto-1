import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { CourtPage } from './pages/CourtPage';
import { CourtsPage } from './pages/CourtsPage';
import { LoginPage } from './pages/LoginPage';
import { MyReservationsPage } from './pages/MyReservationsPage';
import { RegisterPage } from './pages/RegisterPage';
import { GuestOnly, RequireAuth, SessionProvider, useLogout } from './session';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-white ${
    isActive ? 'bg-emerald-900 text-white' : 'text-emerald-50 hover:bg-emerald-800'
  }`;

function Layout() {
  const logout = useLogout();
  return (
    <div className="min-h-screen">
      <header className="bg-emerald-700">
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3" aria-label="Principal">
          <span className="mr-auto text-lg font-bold text-white">Pádel Medellín</span>
          <NavLink to="/canchas" className={navClass}>
            Canchas
          </NavLink>
          <NavLink to="/mis-reservas" className={navClass}>
            Mis Reservas
          </NavLink>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg px-3 py-2 text-sm font-medium text-emerald-50 hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-white"
          >
            Cerrar sesión
          </button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/registro" element={<RegisterPage />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route path="/canchas" element={<CourtsPage />} />
              <Route path="/canchas/:courtId" element={<CourtPage />} />
              <Route path="/mis-reservas" element={<MyReservationsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/canchas" replace />} />
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  );
}
