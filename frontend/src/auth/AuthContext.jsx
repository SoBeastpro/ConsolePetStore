import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/endpoints.js';
import { refreshSession, setAccessToken, setSessionLostHandler } from '../api/http.js';

/**
 * Состояние авторизации всего приложения.
 *
 * status:
 *  - 'loading'        — пробуем восстановить сессию по refresh-cookie;
 *  - 'anonymous'      — нужен вход;
 *  - 'authenticated'  — пользователь вошёл (возможно, ещё обязан сменить временный пароль).
 *
 * Права доступа в интерфейсе — только удобство (скрытые кнопки).
 * Настоящая проверка ролей выполняется на сервере (@PreAuthorize).
 */
const AuthContext = createContext(null);

// Защита от двойного вызова эффекта в React.StrictMode: refresh-токен одноразовый.
let bootstrap = null;

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState(null);

  const dropSession = useCallback((message) => {
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
    if (message) setNotice(message);
  }, []);

  useEffect(() => {
    setSessionLostHandler(() => dropSession('Сессия истекла. Войдите снова.'));
    if (!bootstrap) bootstrap = refreshSession().catch(() => null);
    bootstrap.then((data) => {
      if (data?.user) {
        setUser(data.user);
        setStatus('authenticated');
      } else {
        setStatus('anonymous');
      }
    });
  }, [dropSession]);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password);
    setNotice(null);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const logout = useCallback(async (message) => {
    try {
      await authApi.logout(); // отзывает серверную refresh-сессию и очищает cookie
    } catch {
      /* сессия могла уже истечь — это не ошибка для пользователя */
    }
    bootstrap = null;
    // Следующий пользователь начинает с чистого состояния: без чужих фильтров и открытой страницы.
    try { sessionStorage.clear(); } catch { /* хранилище недоступно */ }
    window.location.hash = '/reservations';
    dropSession(message);
  }, [dropSession]);

  /** Перечитывает пользователя (после смены пароля, изменения ролей и т.п.). */
  const reloadUser = useCallback(async () => {
    const me = await authApi.me();
    setUser(me);
    return me;
  }, []);

  const value = useMemo(() => {
    const roles = new Set(user?.roles ?? []);
    return {
      status,
      user,
      notice,
      setNotice,
      login,
      logout,
      reloadUser,
      isAdmin: roles.has('ADMIN'),
      // Уровни доступа: просмотр (VIEWER) → редактирование (KEEPER) → администрирование (ADMIN)
      canEdit: roles.has('KEEPER') || roles.has('ADMIN'),
      canView: roles.size > 0,
    };
  }, [status, user, notice, login, logout, reloadUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth должен использоваться внутри AuthProvider');
  return ctx;
}
