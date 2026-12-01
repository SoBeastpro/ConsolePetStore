import { useAuth } from './auth/AuthContext.jsx';
import { useRoute } from './lib/router.js';
import { Layout } from './components/Layout.jsx';
import { Spinner, EmptyState } from './components/ui.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { InitialPasswordPage, ProfilePage } from './pages/PasswordPages.jsx';
import { ReservationsPage } from './pages/ReservationsPage.jsx';
import { ReservationDetailsPage } from './pages/ReservationDetailsPage.jsx';
import { ClientsPage } from './pages/ClientsPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { AuditPage } from './pages/AuditPage.jsx';

export default function App() {
  const { status, user, isAdmin } = useAuth();
  const route = useRoute();

  if (status === 'loading') return <div className="auth-screen"><Spinner text="Восстановление сессии…" /></div>;
  if (status !== 'authenticated') return <LoginPage />;
  if (user.passwordChangeRequired) return <InitialPasswordPage />;

  const adminOnly = (page) => (isAdmin ? page : <Forbidden />);

  let page;
  switch (route.name) {
    case 'reservations': page = <ReservationsPage />; break;
    case 'reservation': page = <ReservationDetailsPage key={route.params.id} id={route.params.id} />; break;
    case 'clients': page = <ClientsPage />; break;
    case 'analytics': page = <AnalyticsPage />; break;
    case 'users': page = adminOnly(<UsersPage />); break;
    case 'audit': page = adminOnly(<AuditPage />); break;
    case 'profile': page = <ProfilePage />; break;
    default: page = <EmptyState title="Страница не найдена"><a href="#/reservations">К списку заявок</a></EmptyState>;
  }
  return <Layout route={route}>{page}</Layout>;
}

function Forbidden() {
  return <EmptyState title="Недостаточно прав">Раздел доступен только администратору.</EmptyState>;
}
