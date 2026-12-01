import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { fetchHealth } from '../api/endpoints.js';
import { ROLE_LABELS } from '../lib/format.js';

/** Каркас страницы: боковое меню (пункты зависят от ролей), шапка пользователя, индикатор health. */
export function Layout({ route, children }) {
  const { user, isAdmin, logout } = useAuth();
  const health = useHealth();

  const items = [
    { href: '#/reservations', name: ['reservations', 'reservation'], text: 'Заявки', icon: '◧' },
    { href: '#/clients', name: ['clients'], text: 'Клиенты', icon: '☺' },
    { href: '#/analytics', name: ['analytics'], text: 'Аналитика', icon: '▤' },
  ];
  const adminItems = [
    { href: '#/admin/users', name: ['users'], text: 'Пользователи', icon: '⚙' },
    { href: '#/admin/audit', name: ['audit'], text: 'Журнал аудита', icon: '☰' },
  ];

  const link = (item) => (
    <a key={item.href} href={item.href} className={`nav-link ${item.name.includes(route.name) ? 'active' : ''}`}>
      <span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.text}
    </a>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <div>
            <div className="brand-name">Питомник</div>
            <div className="brand-sub">резерв животных</div>
          </div>
        </div>
        <nav className="nav" aria-label="Основное меню">
          {items.map(link)}
          {isAdmin && (
            <>
              <div className="nav-section">Администрирование</div>
              {adminItems.map(link)}
              <a className="nav-link" href="/swagger-ui.html" target="_blank" rel="noreferrer">
                <span className="nav-icon" aria-hidden="true">{'{}'}</span>Swagger UI ↗
              </a>
            </>
          )}
        </nav>
        <div className={`health health-${health.toLowerCase()}`} title="GET /actuator/health">
          <span className="health-dot" />API: {health}
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div />
          <div className="user-box">
            <a href="#/profile" className="user-link">
              <span className="avatar" aria-hidden="true">{(user?.displayName || '?').slice(0, 1).toUpperCase()}</span>
              <span>
                <span className="user-name">{user?.displayName}</span>
                <span className="user-roles">{user?.roles?.map((r) => ROLE_LABELS[r] ?? r).join(', ')}</span>
              </span>
            </a>
            <button type="button" className="btn btn-sm" onClick={() => logout()}>Выйти</button>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

function useHealth() {
  const [status, setStatus] = useState('…');
  useEffect(() => {
    let alive = true;
    const check = () => fetchHealth().then((s) => { if (alive) setStatus(s); });
    check();
    const timer = setInterval(check, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  return status;
}
