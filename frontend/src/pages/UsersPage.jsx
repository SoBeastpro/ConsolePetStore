import { useState } from 'react';
import { usersApi } from '../api/endpoints.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useToast } from '../components/Toasts.jsx';
import { EmptyState, ErrorNotice, Field, Modal, Pagination, SortHeader, Spinner, useLoader } from '../components/ui.jsx';
import { checkPassword, generateTemporaryPassword } from '../lib/passwordPolicy.js';
import { ROLES, ROLE_HINTS, ROLE_LABELS, formatDateTime } from '../lib/format.js';

/** Администрирование учётных записей: /api/admin/users (только ADMIN). */
export function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [sort, setSort] = useState('email,asc');
  const [modal, setModal] = useState(null); // {type:'create'} | {type:'edit', user} | {type:'reset', user}
  const users = useLoader(() => usersApi.list({ page, size, sort }), [page, size, sort]);
  const rows = users.data?.content ?? [];

  const done = (message) => { setModal(null); toast.success(message); users.reload(); };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Пользователи</h1>
          <p className="muted">Учётные записи и роли. Новый пользователь получает временный пароль и обязан сменить его при первом входе.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>+ Новый пользователь</button>
      </div>

      <ErrorNotice error={users.error} onRetry={users.reload} />
      <section className="card card-flush">
        {users.loading && !users.data ? <Spinner /> : rows.length === 0 ? <EmptyState title="Пользователей нет" /> : (
          <div className={`table-wrap ${users.loading ? 'is-loading' : ''}`}>
            <table className="table">
              <thead>
                <tr>
                  <SortHeader field="email" sort={sort} onSort={(s) => { setSort(s); setPage(0); }}>Логин</SortHeader>
                  <SortHeader field="name" sort={sort} onSort={(s) => { setSort(s); setPage(0); }}>Имя</SortHeader>
                  <th>Роли</th>
                  <th>Состояние</th>
                  <SortHeader field="created" sort={sort} onSort={(s) => { setSort(s); setPage(0); }}>Создан</SortHeader>
                  <SortHeader field="updated" sort={sort} onSort={(s) => { setSort(s); setPage(0); }}>Изменён</SortHeader>
                  <th className="col-actions" aria-label="Действия" />
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} className={u.enabled ? '' : 'row-archived'}>
                    <td className="mono">{u.email}{u.id === me.id && <span className="muted small"> (вы)</span>}</td>
                    <td className="strong">{u.displayName}</td>
                    <td>{u.roles.map((r) => <span key={r} className={`badge role-${r.toLowerCase()}`}>{ROLE_LABELS[r] ?? r}</span>)}</td>
                    <td>
                      {u.enabled ? <span className="badge badge-ok">Активна</span> : <span className="badge badge-muted">Отключена</span>}
                      {u.passwordChangeRequired && <div className="muted small">временный пароль</div>}
                      {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                        <div className="text-danger small">заблокирован до {formatDateTime(u.lockedUntil)}</div>
                      )}
                    </td>
                    <td className="muted small">{formatDateTime(u.createdAt)}</td>
                    <td className="muted small">{formatDateTime(u.updatedAt)}</td>
                    <td className="col-actions">
                      <button type="button" className="btn btn-sm" onClick={() => setModal({ type: 'edit', user: u })}>Изменить</button>
                      <button type="button" className="btn btn-sm" onClick={() => setModal({ type: 'reset', user: u })}>Сбросить пароль</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination data={users.data} size={size} sizes={[10, 25, 50, 100]}
          onPage={setPage} onSize={(s) => { setSize(s); setPage(0); }} />
      </section>

      {modal?.type === 'create' && <UserFormModal onClose={() => setModal(null)} onSaved={(u) => done(`Пользователь ${u.email} создан`)} />}
      {modal?.type === 'edit' && (
        <UserFormModal user={modal.user} isSelf={modal.user.id === me.id} onClose={() => setModal(null)}
          onSaved={(u) => done(`Пользователь ${u.email} сохранён`)} />
      )}
      {modal?.type === 'reset' && (
        <ResetPasswordModal user={modal.user} onClose={() => setModal(null)}
          onDone={() => done(`Пароль ${modal.user.email} сброшен — при входе потребуется смена`)} />
      )}
    </div>
  );
}

function TempPasswordField({ value, onChange, email, error }) {
  const problems = value ? checkPassword(value, email) : [];
  return (
    <Field label="Временный пароль" required error={error || (problems.length ? `Не выполнено: ${problems.join(', ')}` : null)}
      hint="Передайте пользователю по защищённому каналу. Он сменит пароль при первом входе.">
      <div className="input-group">
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={128} className="mono" autoComplete="off" />
        <button type="button" className="btn" onClick={() => onChange(generateTemporaryPassword())}>Сгенерировать</button>
        <button type="button" className="btn" disabled={!value} onClick={() => navigator.clipboard?.writeText(value)}>Копировать</button>
      </div>
    </Field>
  );
}

function UserFormModal({ user, isSelf, onClose, onSaved }) {
  const editing = Boolean(user);
  const [form, setForm] = useState({
    email: user?.email ?? '',
    displayName: user?.displayName ?? '',
    enabled: user?.enabled ?? true,
    roles: new Set(user?.roles ?? ['VIEWER']),
    temporaryPassword: editing ? '' : generateTemporaryPassword(),
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  const toggleRole = (role) => {
    const roles = new Set(form.roles);
    if (roles.has(role)) roles.delete(role); else roles.add(role);
    setForm({ ...form, roles });
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) er.email = 'Некорректный email';
    if (!form.displayName.trim()) er.displayName = 'Обязательное поле';
    if (form.roles.size === 0) er.roles = 'Выберите хотя бы одну роль';
    if (!editing && checkPassword(form.temporaryPassword, form.email).length) er.temporaryPassword = 'Пароль не соответствует политике';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const saved = editing
        ? await usersApi.update(user.id, {
          email: form.email.trim(), displayName: form.displayName.trim(), enabled: form.enabled,
          roles: [...form.roles], version: user.version,
        })
        : await usersApi.create({
          email: form.email.trim(), displayName: form.displayName.trim(),
          temporaryPassword: form.temporaryPassword, roles: [...form.roles],
        });
      onSaved(saved);
    } catch (err) {
      setServerError(err);
      setErrors(err.validationErrors ?? {});
    } finally { setBusy(false); }
  };

  return (
    <Modal
      title={editing ? `Пользователь ${user.email}` : 'Новый пользователь'}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={busy}>{busy ? 'Сохранение…' : 'Сохранить'}</button>
        </>
      )}
    >
      <form id="user-form" onSubmit={submit} noValidate>
        {serverError && <ErrorNotice error={serverError} />}
        <Field label="Логин (email)" required error={errors.email}>
          <input type="email" value={form.email} maxLength={254} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label="Имя" required error={errors.displayName}>
          <input value={form.displayName} maxLength={160} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        </Field>
        <fieldset className="field">
          <legend className="field-label">Роли</legend>
          {ROLES.map((r) => (
            <label key={r} className="checkbox">
              <input type="checkbox" checked={form.roles.has(r)} onChange={() => toggleRole(r)}
                disabled={isSelf && r === 'ADMIN'} />
              <span><strong>{ROLE_LABELS[r]}</strong> <span className="muted small">— {ROLE_HINTS[r]}</span></span>
            </label>
          ))}
          {errors.roles && <span className="field-error">{errors.roles}</span>}
          {isSelf && <span className="field-hint">Свою роль администратора снять нельзя — так вы потеряете доступ к этому разделу.</span>}
        </fieldset>
        {editing ? (
          <label className="checkbox">
            <input type="checkbox" checked={form.enabled} disabled={isSelf}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
            Учётная запись активна (отключённый пользователь не может войти)
          </label>
        ) : (
          <TempPasswordField value={form.temporaryPassword} email={form.email} error={errors.temporaryPassword}
            onChange={(temporaryPassword) => setForm({ ...form, temporaryPassword })} />
        )}
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onDone }) {
  const [password, setPassword] = useState(generateTemporaryPassword);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const invalid = checkPassword(password, user.email).length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try { await usersApi.resetPassword(user.id, password); onDone(); } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <Modal
      title={`Сброс пароля: ${user.email}`}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="button" className="btn btn-primary" disabled={busy || invalid} onClick={submit}>{busy ? 'Сброс…' : 'Сбросить'}</button>
        </>
      )}
    >
      {error && <ErrorNotice error={error} />}
      <p>Текущий пароль перестанет действовать. Пользователь войдёт с временным паролем и будет обязан его сменить.</p>
      <TempPasswordField value={password} onChange={setPassword} email={user.email} />
    </Modal>
  );
}
