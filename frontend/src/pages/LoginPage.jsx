import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { Field } from '../components/ui.jsx';

/** POST /api/auth/login с clientType=WEB: refresh-токен приходит в HttpOnly-cookie. */
export function LoginPage() {
  const { login, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      // Backend намеренно не уточняет причину (нет пользователя / неверный пароль / блокировка / отключён)
      setError(err.status === 401
        ? 'Неверный логин или пароль. После 5 неудачных попыток вход временно блокируется.'
        : err.message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit} noValidate>
        <div className="auth-brand">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          <div>
            <h1>Питомник</h1>
            <p className="muted">Заявки на резерв животных</p>
          </div>
        </div>
        {notice && <div className="notice notice-info">{notice}</div>}
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <Field label="Логин (email)" required>
          <input type="email" autoComplete="username" value={email} maxLength={254}
            onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Пароль" required>
          <input type="password" autoComplete="current-password" value={password} maxLength={128}
            onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !email || !password}>
          {busy ? 'Вход…' : 'Войти'}
        </button>
      </form>
    </div>
  );
}
