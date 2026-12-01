import { useState } from 'react';
import { clientsApi } from '../api/endpoints.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useToast } from '../components/Toasts.jsx';
import { EmptyState, ErrorNotice, Field, Modal, Spinner, useLoader } from '../components/ui.jsx';
import { formatDateTime } from '../lib/format.js';

/**
 * Справочник клиентов питомника (/api/clients).
 * Смотреть могут все роли, изменять — только администратор.
 * Клиент не удаляется физически: его можно отключить и снова включить.
 */
export function ClientsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [activeOnly, setActiveOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | client
  const [busyId, setBusyId] = useState(null);
  const clients = useLoader(() => clientsApi.list(activeOnly), [activeOnly]);

  const needle = search.trim().toLowerCase();
  const rows = (clients.data ?? []).filter((c) => !needle
    || [c.code, c.fullName, c.phone, c.email].some((v) => v?.toLowerCase().includes(needle)));

  const toggleActive = async (c) => {
    setBusyId(c.id);
    try {
      await clientsApi.setActive(c.id, !c.active, c.version);
      toast.success(c.active ? `Клиент ${c.code} отключён` : `Клиент ${c.code} включён`);
      clients.reload();
    } catch (err) { toast.error(err); } finally { setBusyId(null); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Клиенты</h1>
          <p className="muted">Справочная сущность: к клиенту привязываются заявки на резерв.</p>
        </div>
        {isAdmin && <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>+ Новый клиент</button>}
      </div>

      <section className="card filters">
        <div className="filter-main">
          <input type="search" className="search" placeholder="Поиск по коду, ФИО, телефону, email" value={search}
            onChange={(e) => setSearch(e.target.value)} aria-label="Поиск клиентов" />
          <label className="checkbox">
            <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
            Только активные
          </label>
        </div>
      </section>

      <ErrorNotice error={clients.error} onRetry={clients.reload} />
      <section className="card card-flush">
        {clients.loading && !clients.data ? <Spinner /> : rows.length === 0 ? <EmptyState title="Клиенты не найдены" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Код</th><th>ФИО</th><th>Телефон</th><th>Email</th><th>Состояние</th><th>Изменён</th>
                  {isAdmin && <th className="col-actions" aria-label="Действия" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className={c.active ? '' : 'row-archived'}>
                    <td className="mono">{c.code}</td>
                    <td className="strong">{c.fullName}</td>
                    <td>{c.phone}</td>
                    <td>{c.email}</td>
                    <td>{c.active ? <span className="badge badge-ok">Активен</span> : <span className="badge badge-muted">Отключён</span>}</td>
                    <td className="muted small">{formatDateTime(c.updatedAt)}</td>
                    {isAdmin && (
                      <td className="col-actions">
                        <button type="button" className="btn btn-sm" onClick={() => setEditing(c)}>Изменить</button>
                        <button type="button" className="btn btn-sm" disabled={busyId === c.id} onClick={() => toggleActive(c)}>
                          {c.active ? 'Отключить' : 'Включить'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <ClientFormModal
          client={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => { setEditing(null); toast.success(`Клиент ${saved.code} сохранён`); clients.reload(); }}
        />
      )}
    </div>
  );
}

const PHONE = /^[+0-9()\- ]{7,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ClientFormModal({ client, onClose, onSaved }) {
  const [form, setForm] = useState({
    code: client?.code ?? '', fullName: client?.fullName ?? '', phone: client?.phone ?? '', email: client?.email ?? '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!form.code.trim()) er.code = 'Обязательное поле'; else if (form.code.length > 50) er.code = 'Не длиннее 50 символов';
    if (!form.fullName.trim()) er.fullName = 'Обязательное поле'; else if (form.fullName.length > 100) er.fullName = 'Не длиннее 100 символов';
    if (!PHONE.test(form.phone.trim())) er.phone = '7–20 символов: цифры, +, -, (), пробел';
    if (!EMAIL.test(form.email.trim()) || form.email.length > 100) er.email = 'Некорректный email';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setServerError(null);
    const body = {
      code: form.code.trim(), fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim(),
      active: client ? client.active : true,
      version: client?.version ?? null,
    };
    try {
      onSaved(client ? await clientsApi.update(client.id, body) : await clientsApi.create(body));
    } catch (err) {
      setServerError(err);
      setErrors(err.validationErrors ?? {});
    } finally { setBusy(false); }
  };

  return (
    <Modal
      title={client ? `Клиент ${client.code}` : 'Новый клиент'}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" form="client-form" className="btn btn-primary" disabled={busy}>{busy ? 'Сохранение…' : 'Сохранить'}</button>
        </>
      )}
    >
      <form id="client-form" onSubmit={submit} noValidate>
        {serverError && <ErrorNotice error={serverError} />}
        <Field label="Код" required error={errors.code} hint="Например CL-004"><input value={form.code} onChange={set('code')} maxLength={50} /></Field>
        <Field label="ФИО" required error={errors.fullName}><input value={form.fullName} onChange={set('fullName')} maxLength={100} /></Field>
        <Field label="Телефон" required error={errors.phone}><input value={form.phone} onChange={set('phone')} maxLength={20} placeholder="+7-900-000-00-00" /></Field>
        <Field label="Email" required error={errors.email}><input type="email" value={form.email} onChange={set('email')} maxLength={100} /></Field>
      </form>
    </Modal>
  );
}
