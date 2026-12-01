import { useState } from 'react';
import { clientsApi, notesApi, reservationsApi } from '../api/endpoints.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useToast } from '../components/Toasts.jsx';
import {
  ConfirmDialog, EmptyState, ErrorNotice, PriorityBadge, Spinner, StatusBadge, Tag, useLoader,
} from '../components/ui.jsx';
import { ReservationFormModal } from '../components/ReservationForm.jsx';
import { formatDate, formatDateTime, formatMoney } from '../lib/format.js';
import { navigate } from '../lib/router.js';

/** Карточка заявки: GET /api/reservations/{id}, архив/восстановление/удаление и заметки. */
export function ReservationDetailsPage({ id }) {
  const { canEdit, isAdmin } = useAuth();
  const toast = useToast();
  const item = useLoader(() => reservationsApi.get(id), [id]);
  const clients = useLoader(() => (canEdit ? clientsApi.list(false) : Promise.resolve([])), [canEdit]);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  if (item.loading && !item.data) return <Spinner />;
  if (item.error && !item.data) {
    return (
      <div className="page">
        <ErrorNotice error={item.error} onRetry={item.reload} />
        <a href="#/reservations">← К списку заявок</a>
      </div>
    );
  }
  const r = item.data;

  const act = async (fn, message) => {
    setBusy(true);
    try {
      const updated = await fn();
      if (updated) item.setData(updated);
      toast.success(message);
      setModal(null);
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <a href="#/reservations" className="back-link">← Заявки</a>
      <div className="page-header">
        <div>
          <h1>
            {r.animalName} <span className="muted mono h1-code">{r.code}</span>
          </h1>
          <div className="header-badges">
            <StatusBadge status={r.status} />
            <PriorityBadge priority={r.priority} />
            {r.needsCare && <span className="care-flag">требуется уход</span>}
            {r.archived && <span className="archived-flag">в архиве с {formatDateTime(r.archivedAt)}</span>}
          </div>
        </div>
        <div className="actions">
          {canEdit && !r.archived && <button type="button" className="btn btn-primary" onClick={() => setModal('edit')}>Изменить</button>}
          {canEdit && !r.archived && <button type="button" className="btn" onClick={() => setModal('archive')}>В архив</button>}
          {canEdit && r.archived && (
            <button type="button" className="btn btn-primary" disabled={busy}
              onClick={() => act(() => reservationsApi.restore(r.id), 'Заявка восстановлена из архива')}>
              Восстановить
            </button>
          )}
          {isAdmin && <button type="button" className="btn btn-danger" onClick={() => setModal('delete')}>Удалить навсегда</button>}
        </div>
      </div>

      <div className="grid-details">
        <section className="card">
          <h2>Данные заявки</h2>
          <dl className="props">
            <dt>Клиент</dt><dd>{r.clientName} <span className="muted">({r.clientCode})</span></dd>
            <dt>Дата резерва</dt><dd>{formatDate(r.reservationDate)}</dd>
            <dt>Задаток</dt><dd className="num-left">{formatMoney(r.depositAmount)}</dd>
            <dt>Особый уход</dt><dd>{r.needsCare ? 'Да' : 'Нет'}</dd>
            <dt>Теги</dt><dd>{r.tags?.length ? [...r.tags].sort().map((t) => <Tag key={t}>{t}</Tag>) : <span className="muted">нет</span>}</dd>
            <dt>Комментарий</dt><dd className="pre">{r.comment || <span className="muted">—</span>}</dd>
          </dl>
          <hr />
          <dl className="props props-meta">
            <dt>UUID</dt><dd className="mono small">{r.id}</dd>
            <dt>Создана</dt><dd>{formatDateTime(r.createdAt)}</dd>
            <dt>Изменена</dt><dd>{formatDateTime(r.updatedAt)}</dd>
            <dt>Версия</dt><dd className="mono">{r.version}</dd>
          </dl>
        </section>
        <NotesSection reservationId={r.id} canEdit={canEdit} />
      </div>

      {modal === 'edit' && (
        <ReservationFormModal
          reservation={r}
          clients={clients.data}
          onClose={() => setModal(null)}
          onSaved={(saved) => { item.setData(saved); setModal(null); toast.success('Изменения сохранены'); }}
        />
      )}
      {modal === 'archive' && (
        <ConfirmDialog
          title="Архивировать заявку?"
          text="Запись не удаляется: она пропадёт из списка активных и её можно будет восстановить."
          confirmLabel="В архив"
          busy={busy}
          onCancel={() => setModal(null)}
          onConfirm={() => act(() => reservationsApi.archive(r.id), 'Заявка перемещена в архив')}
        />
      )}
      {modal === 'delete' && (
        <ConfirmDialog
          title="Удалить заявку безвозвратно?"
          text={`Заявка ${r.code} и все её заметки будут удалены из базы. Отменить действие нельзя. Операция доступна только администратору и может быть отключена на сервере (PERMANENT_DELETE_ENABLED).`}
          confirmLabel="Удалить навсегда"
          danger
          busy={busy}
          onCancel={() => setModal(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await reservationsApi.permanentDelete(r.id);
              toast.success(`Заявка ${r.code} удалена`);
              navigate('/reservations');
            } catch (err) { toast.error(err); setModal(null); } finally { setBusy(false); }
          }}
        />
      )}
    </div>
  );
}

/** История заметок: GET/POST/PUT/DELETE /api/reservations/{id}/notes. Закреплённые — сверху. */
function NotesSection({ reservationId, canEdit }) {
  const toast = useToast();
  const notes = useLoader(() => notesApi.list(reservationId), [reservationId]);
  const [draft, setDraft] = useState({ body: '', pinned: false });
  const [editing, setEditing] = useState(null); // { id, body, pinned, version }
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const sorted = [...(notes.data ?? [])].sort((a, b) => (
    Number(b.pinned) - Number(a.pinned) || new Date(b.createdAt) - new Date(a.createdAt)
  ));

  const save = async (fn, message, after) => {
    setBusy(true);
    try { await fn(); toast.success(message); after?.(); notes.reload(); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <section className="card">
      <h2>Заметки {notes.data && <span className="count">{notes.data.length}</span>}</h2>

      {canEdit && (
        <form className="note-form" onSubmit={(e) => {
          e.preventDefault();
          if (!draft.body.trim()) return;
          save(() => notesApi.create(reservationId, { body: draft.body.trim(), pinned: draft.pinned }), 'Заметка добавлена',
            () => setDraft({ body: '', pinned: false }));
        }}>
          <textarea rows={3} maxLength={4000} placeholder="Новая заметка…" value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-label="Текст заметки" />
          <div className="note-form-row">
            <label className="checkbox"><input type="checkbox" checked={draft.pinned}
              onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })} />Закрепить</label>
            <span className="muted small">{draft.body.length}/4000</span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !draft.body.trim()}>Добавить</button>
          </div>
        </form>
      )}

      <ErrorNotice error={notes.error} onRetry={notes.reload} />
      {notes.loading && !notes.data ? <Spinner /> : sorted.length === 0 ? (
        <EmptyState title="Заметок пока нет" />
      ) : (
        <ul className="notes">
          {sorted.map((n) => (
            <li key={n.id} className={`note ${n.pinned ? 'note-pinned' : ''}`}>
              <div className="note-head">
                <span>
                  {n.pinned && <span className="pin" title="Закреплена">📌</span>}
                  <strong>{n.authorName}</strong>
                  <span className="muted small"> · {formatDateTime(n.createdAt)}{n.updatedAt !== n.createdAt ? ` (изм. ${formatDateTime(n.updatedAt)})` : ''}</span>
                </span>
                {canEdit && editing?.id !== n.id && (
                  <span className="note-actions">
                    <button type="button" className="link-btn" disabled={busy}
                      onClick={() => save(() => notesApi.update(reservationId, n.id, { body: n.body, pinned: !n.pinned, version: n.version }),
                        n.pinned ? 'Заметка откреплена' : 'Заметка закреплена')}>
                      {n.pinned ? 'Открепить' : 'Закрепить'}
                    </button>
                    <button type="button" className="link-btn" onClick={() => setEditing({ ...n })}>Изменить</button>
                    <button type="button" className="link-btn text-danger" onClick={() => setToDelete(n)}>Удалить</button>
                  </span>
                )}
              </div>
              {editing?.id === n.id ? (
                <form onSubmit={(e) => {
                  e.preventDefault();
                  if (!editing.body.trim()) return;
                  save(() => notesApi.update(reservationId, n.id, { body: editing.body.trim(), pinned: editing.pinned, version: editing.version }),
                    'Заметка изменена', () => setEditing(null));
                }}>
                  <textarea rows={3} maxLength={4000} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} aria-label="Текст заметки" />
                  <div className="note-form-row">
                    <label className="checkbox"><input type="checkbox" checked={editing.pinned}
                      onChange={(e) => setEditing({ ...editing, pinned: e.target.checked })} />Закреплена</label>
                    <button type="button" className="btn btn-sm" onClick={() => setEditing(null)}>Отмена</button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Сохранить</button>
                  </div>
                </form>
              ) : <p className="note-body">{n.body}</p>}
            </li>
          ))}
        </ul>
      )}

      {toDelete && (
        <ConfirmDialog
          title="Удалить заметку?"
          text="Заметка будет удалена без возможности восстановления."
          confirmLabel="Удалить"
          danger
          busy={busy}
          onCancel={() => setToDelete(null)}
          onConfirm={() => save(() => notesApi.remove(reservationId, toDelete.id), 'Заметка удалена', () => setToDelete(null))}
        />
      )}
    </section>
  );
}
