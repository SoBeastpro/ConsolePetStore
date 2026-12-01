import { useEffect, useState } from 'react';

/**
 * Минимальный hash-роутер без внешних зависимостей.
 * Адреса вида #/reservations/<uuid> работают и при раздаче статики из Spring Boot,
 * и из nginx — серверу не нужен fallback на index.html.
 */
const ROUTES = [
  { name: 'reservation', pattern: /^\/reservations\/([0-9a-f-]{36})$/i, keys: ['id'] },
  { name: 'reservations', pattern: /^\/reservations\/?$/ },
  { name: 'clients', pattern: /^\/clients\/?$/ },
  { name: 'analytics', pattern: /^\/analytics\/?$/ },
  { name: 'users', pattern: /^\/admin\/users\/?$/ },
  { name: 'audit', pattern: /^\/admin\/audit\/?$/ },
  { name: 'profile', pattern: /^\/profile\/?$/ },
];

export function parseHash(hash) {
  const path = (hash || '').replace(/^#/, '') || '/reservations';
  for (const route of ROUTES) {
    const match = path.match(route.pattern);
    if (match) {
      const params = {};
      (route.keys || []).forEach((key, i) => { params[key] = match[i + 1]; });
      return { name: route.name, params, path };
    }
  }
  if (path === '/' ) return { name: 'reservations', params: {}, path: '/reservations' };
  return { name: 'notFound', params: {}, path };
}

export function navigate(path) {
  window.location.hash = path;
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
