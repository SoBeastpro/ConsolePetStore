import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { authApi } from '../api/endpoints.js';
import { refreshSession } from '../api/http.js';
import { checkPassword } from '../lib/passwordPolicy.js';
import { Field } from '../components/ui.jsx';
import { useToast } from '../components/Toasts.jsx';
import { ROLE_HINTS, ROLE_LABELS } from '../lib/format.js';

function PasswordRules({ password, email }) {
  const problems = password ? checkPassword(password, email) : null;
  return (
    <p className={`small ${problems?.length ? 'text-danger' : 'muted'}`}>
      Требования: 12–128 символов, заглавная и строчная буквы, цифра, спецсимвол, без имени учётной записи.
      {problems?.length > 0 && <><br />Не выполнено: {problems.join(', ')}.</>}
    </p>
  );
}

/**
 * Обязательная смена временного пароля.
 * Пока флаг passwordChangeRequired=true, backend (PasswordChangeRequiredFilter)
 * отвечает 403 на любые рабочие запросы, поэтому другие экраны недоступны.
 */
export function InitialPasswordPage() {
  const { user, reloadUser, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const problems = checkPassword(password, user.email);

  const submit = async (e) => {
    e.preventDefault();
    if (problems.length || password !== repeat) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.changeInitialPassword(password);
      await refreshSession(); // новый access JWT уже без признака временного пароля
      await reloadUser();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Смена временного пароля</h1>
        <p className="muted">
          {user.displayName}, учётная запись создана с временным паролем. Перед началом работы задайте постоянный.
        </p>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <Field label="Новый пароль" required>
          <input type="password" autoComplete="new-password" value={password} maxLength={128}
            onChange={(e) => setPassword(e.target.value)} autoFocus />
        </Field>
        <PasswordRules password={password} email={user.email} />
        <Field label="Повторите пароль" required error={repeat && repeat !== password ? 'Пароли не совпадают' : null}>
          <input type="password" autoComplete="new-password" value={repeat} maxLength={128}
            onChange={(e) => setRepeat(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || problems.length > 0 || password !== repeat}>
          {busy ? 'Сохранение…' : 'Сохранить и продолжить'}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => logout()}>Выйти</button>
      </form>
    </div>
  );
}

/** Профиль: данные текущего пользователя (GET /api/auth/me) и смена пароля. */
export function ProfilePage() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ current: '', next: '', repeat: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const problems = checkPassword(form.next, user.email);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (problems.length || form.next !== form.repeat) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.changePassword(form.current, form.next);
      toast.success('Пароль изменён');
      // Backend отзывает все refresh-сессии пользователя — нужно войти заново.
      await logout('Пароль изменён. Войдите с новым паролем.');
    } catch (err) {
      setError(err.status === 401 ? 'Текущий пароль указан неверно' : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header"><h1>Профиль</h1></div>
      <div className="grid-2">
        <section className="card">
          <h2>Учётная запись</h2>
          <dl className="props">
            <dt>Имя</dt><dd>{user.displayName}</dd>
            <dt>Логин</dt><dd>{user.email}</dd>
            <dt>ID</dt><dd className="mono small">{user.id}</dd>
            <dt>Роли</dt>
            <dd>
              {user.roles.map((r) => (
                <div key={r}><strong>{ROLE_LABELS[r] ?? r}</strong> <span className="muted small">— {ROLE_HINTS[r]}</span></div>
              ))}
            </dd>
          </dl>
        </section>
        <form className="card" onSubmit={submit} noValidate>
          <h2>Смена пароля</h2>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <Field label="Текущий пароль" required>
            <input type="password" autoComplete="current-password" value={form.current} onChange={set('current')} maxLength={128} />
          </Field>
          <Field label="Новый пароль" required>
            <input type="password" autoComplete="new-password" value={form.next} onChange={set('next')} maxLength={128} />
          </Field>
          <PasswordRules password={form.next} email={user.email} />
          <Field label="Повторите новый пароль" required error={form.repeat && form.repeat !== form.next ? 'Пароли не совпадают' : null}>
            <input type="password" autoComplete="new-password" value={form.repeat} onChange={set('repeat')} maxLength={128} />
          </Field>
          <button type="submit" className="btn btn-primary"
            disabled={busy || !form.current || problems.length > 0 || form.next !== form.repeat}>
            {busy ? 'Сохранение…' : 'Изменить пароль'}
          </button>
          <p className="muted small">После смены пароля все сессии завершаются, потребуется повторный вход.</p>
        </form>
      </div>
    </div>
  );
}
