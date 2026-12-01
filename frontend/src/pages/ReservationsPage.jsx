import { useEffect, useMemo, useState } from 'react';
import { clientsApi, reservationsApi } from '../api/endpoints.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useToast } from '../components/Toasts.jsx';
import {
  ConfirmDialog, EmptyState, ErrorNotice, Pagination, PriorityBadge, SortHeader, Spinner, StatusBadge, Tag, useLoader,
} from '../components/ui.jsx';
import { ReservationFormModal } from '../components/ReservationForm.jsx';
import { ImportModal, saveBlob } from '../components/ImportModal.jsx';
import { DEPOSIT_OPERATORS, EMPTY_FILTER, buildFilterQuery, countActiveFilters } from '../lib/filterQuery.js';
import { PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS, formatDate, formatMoney } from '../lib/format.js';
import { navigate } from '../lib/router.js';

const STORAGE_KEY = 'petstore.reservations.view';

/** Состояние списка переживает переход в карточку и обратно (sessionStorage вкладки). */
function loadView() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (saved) return { ...defaultView(), ...saved, filter: { ...EMPTY_FILTER, ...saved.filter } };
  } catch { /* хранилище недоступно — используем значения по умолчанию */ }
  return defaultView();
}
function defaultView() {
  return { filter: { ...EMPTY_FILTER }, page: 0, size: 20, sort: 'date,desc' };
}

export function ReservationsPage() {
  const { canEdit } = useAuth();
  const toast = useToast();
  const [view, setView] = useState(loadView);
  const [textDraft, setTextDraft] = useState(view.filter.text);
  const [showFilters, setShowFilters] = useState(countActiveFilters(view.filter) > 0);
  const [selected, setSelected] = useState(() => new Set());
  const [modal, setModal] = useState(null); // 'create' | 'import' | {bulk confirm}
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view)); } catch { /* ignore */ }
  }, [view]);

  // Свободный поиск с задержкой, чтобы не отправлять запрос на каждый символ.
  useEffect(() => {
    if (textDraft === view.filter.text) return undefined;
    const t = setTimeout(() => setView((v) => ({ ...v, page: 0, filter: { ...v.filter, text: textDraft } })), 400);
    return () => clearTimeout(t);
  }, [textDraft, view.filter.text]);

  const { query, queryError } = useMemo(() => {
    try { return { query: buildFilterQuery(view.filter), queryError: null }; } catch (e) { return { query: null, queryError: e.message }; }
  }, [view.filter]);

  const clients = useLoader(() => clientsApi.list(false), []);
  const list = useLoader(
    () => (query === null ? Promise.resolve(null) : reservationsApi.list({ q: query, page: view.page, size: view.size, sort: view.sort })),
    [query, view.page, view.size, view.sort],
  );

  // При смене выборки сбрасываем выделение.
  useEffect(() => { setSelected(new Set()); }, [query, view.page, view.size, view.sort]);

  const setFilter = (key) => (e) => {
    const value = e.target.value;
    setView((v) => ({ ...v, page: 0, filter: { ...v.filter, [key]: value } }));
  };
  const resetFilters = () => { setTextDraft(''); setView((v) => ({ ...v, page: 0, filter: { ...EMPTY_FILTER } })); };

  const rows = list.data?.content ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const exportCsv = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await reservationsApi.exportCsv(query ?? '');
      saveBlob(blob, filename);
      toast.success('CSV сформирован по текущему фильтру');
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  const runBulk = async (request) => {
    setBusy(true);
    try {
      const res = await reservationsApi.bulk({ ids: [...selected], ...request });
      setModal({ type: 'bulkResult', res });
      setSelected(new Set());
      list.reload();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  const activeFilters = countActiveFilters(view.filter);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Заявки на резерв</h1>
          <p className="muted">Основная сущность системы. Расчётный приоритет зависит от статуса, задатка и признака ухода.</p>
        </div>
        <div className="actions">
          <button type="button" className="btn" disabled={busy || query === null} onClick={exportCsv}>Экспорт CSV</button>
          {canEdit && <button type="button" className="btn" onClick={() => setModal('import')}>Импорт CSV</button>}
          {canEdit && <button type="button" className="btn btn-primary" onClick={() => setModal('create')}>+ Новая заявка</button>}
        </div>
      </div>

      <section className="card filters">
        <div className="filter-main">
          <input
            type="search"
            className="search"
            placeholder="Поиск по кличке, номеру, клиенту, комментарию… (можно: статус:created задаток>5000)"
            value={textDraft}
            maxLength={300}
            onChange={(e) => setTextDraft(e.target.value)}
            aria-label="Свободный поиск"
          />
          <div className="segmented" role="group" aria-label="Архив">
            {[['нет', 'Активные'], ['да', 'Архив'], ['все', 'Все']].map(([value, text]) => (
              <button key={value} type="button" className={view.filter.archived === value ? 'on' : ''}
                onClick={() => setView((v) => ({ ...v, page: 0, filter: { ...v.filter, archived: value } }))}>
                {text}
              </button>
            ))}
          </div>
          <button type="button" className="btn" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            Фильтры{activeFilters > 0 ? ` · ${activeFilters}` : ''}
          </button>
          {(activeFilters > 0 || textDraft) && <button type="button" className="btn btn-ghost" onClick={resetFilters}>Сбросить</button>}
        </div>

        {showFilters && (
          <div className="filter-grid">
            <label className="field">
              <span className="field-label">Клиент</span>
              <select value={view.filter.client} onChange={setFilter('client')}>
                <option value="">Все</option>
                {(clients.data ?? []).map((c) => <option key={c.id} value={c.code}>{c.code} · {c.fullName}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Статус</span>
              <select value={view.filter.status} onChange={setFilter('status')}>
                <option value="">Все</option>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Приоритет</span>
              <select value={view.filter.priority} onChange={setFilter('priority')}>
                <option value="">Любой</option>
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Особый уход</span>
              <select value={view.filter.needsCare} onChange={setFilter('needsCare')}>
                <option value="">Неважно</option>
                <option value="да">Да</option>
                <option value="нет">Нет</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Тег</span>
              <input value={view.filter.tag} onChange={setFilter('tag')} maxLength={50} placeholder="например, привит" />
            </label>
            <div className="field">
              <span className="field-label">Задаток, ₽</span>
              <div className="input-group">
                <select value={view.filter.depositOp} onChange={setFilter('depositOp')} aria-label="Оператор сравнения">
                  {DEPOSIT_OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
                </select>
                <input inputMode="decimal" value={view.filter.depositValue} onChange={setFilter('depositValue')} placeholder="сумма" aria-label="Сумма задатка" />
              </div>
            </div>
          </div>
        )}
        {queryError && <div className="field-error">{queryError}</div>}
        {query && <div className="query-preview muted small">Запрос к API: <code>q={query}</code></div>}
      </section>

      {canEdit && selected.size > 0 && (
        <BulkBar count={selected.size} busy={busy} onRun={runBulk} onClear={() => setSelected(new Set())} />
      )}

      <ErrorNotice error={list.error} onRetry={list.reload} />

      <section className="card card-flush">
        {list.loading && !list.data ? <Spinner /> : rows.length === 0 ? (
          <EmptyState title="Заявок не найдено">Измените условия поиска или переключите «Активные / Архив».</EmptyState>
        ) : (
          <div className={`table-wrap ${list.loading ? 'is-loading' : ''}`}>
            <table className="table">
              <thead>
                <tr>
                  {canEdit && (
                    <th className="col-check">
                      <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Выбрать все на странице" />
                    </th>
                  )}
                  <SortHeader field="code" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Номер</SortHeader>
                  <SortHeader field="animal" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Животное</SortHeader>
                  <SortHeader field="client" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Клиент</SortHeader>
                  <SortHeader field="date" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Дата</SortHeader>
                  <SortHeader field="status" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Статус</SortHeader>
                  <SortHeader field="deposit" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))} className="num">Задаток</SortHeader>
                  <SortHeader field="priority" sort={view.sort} onSort={(s) => setView((v) => ({ ...v, sort: s }))}>Приоритет</SortHeader>
                  <th>Теги</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`${r.archived ? 'row-archived' : ''} ${selected.has(r.id) ? 'row-selected' : ''}`}>
                    {canEdit && (
                      <td className="col-check">
                        <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Выбрать ${r.code}`} />
                      </td>
                    )}
                    <td className="mono"><a href={`#/reservations/${r.id}`}>{r.code}</a></td>
                    <td>
                      <button type="button" className="link-btn strong" onClick={() => navigate(`/reservations/${r.id}`)}>{r.animalName}</button>
                      {r.needsCare && <span className="care-flag" title="Требуется особый уход">уход</span>}
                      {r.archived && <span className="archived-flag">в архиве</span>}
                    </td>
                    <td>{r.clientName}<div className="muted small">{r.clientCode}</div></td>
                    <td>{formatDate(r.reservationDate)}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="num">{formatMoney(r.depositAmount)}</td>
                    <td><PriorityBadge priority={r.priority} /></td>
                    <td className="tags-cell">{[...(r.tags ?? [])].sort().map((t) => <Tag key={t}>{t}</Tag>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          data={list.data}
          size={view.size}
          onPage={(page) => setView((v) => ({ ...v, page }))}
          onSize={(size) => setView((v) => ({ ...v, size, page: 0 }))}
        />
      </section>

      {modal === 'create' && (
        <ReservationFormModal
          clients={clients.data}
          onClose={() => setModal(null)}
          onSaved={(saved) => { setModal(null); toast.success(`Заявка ${saved.code} создана`); navigate(`/reservations/${saved.id}`); }}
        />
      )}
      {modal === 'import' && <ImportModal onClose={() => setModal(null)} onImported={() => list.reload()} />}
      {modal?.type === 'bulkResult' && <BulkResultDialog res={modal.res} rows={rows} onClose={() => setModal(null)} />}
    </div>
  );
}

/** Панель массовых операций над выбранными UUID (POST /api/reservations/bulk). */
function BulkBar({ count, busy, onRun, onClear }) {
  const [action, setAction] = useState('ARCHIVE');
  const [status, setStatus] = useState('CONFIRMED');
  const [tag, setTag] = useState('');
  const [confirm, setConfirm] = useState(false);

  const needsTag = action === 'ADD_TAG' || action === 'REMOVE_TAG';
  const valid = !needsTag || (tag.trim() && tag.trim().length <= 50);
  const request = { action, ...(action === 'SET_STATUS' ? { status } : {}), ...(needsTag ? { tag: tag.trim() } : {}) };
  const actionText = {
    ARCHIVE: 'Архивировать', RESTORE: 'Восстановить из архива', SET_STATUS: 'Сменить статус', ADD_TAG: 'Добавить тег', REMOVE_TAG: 'Удалить тег',
  };

  return (
    <div className="bulk-bar" role="region" aria-label="Массовые операции">
      <strong>Выбрано: {count}</strong>
      <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Действие">
        {Object.entries(actionText).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      {action === 'SET_STATUS' && (
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Новый статус">
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      )}
      {needsTag && <input value={tag} maxLength={50} onChange={(e) => setTag(e.target.value)} placeholder="тег" aria-label="Тег" />}
      <button type="button" className="btn btn-primary btn-sm" disabled={!valid || busy} onClick={() => setConfirm(true)}>Применить</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>Снять выделение</button>
      {confirm && (
        <ConfirmDialog
          title="Массовая операция"
          text={`${actionText[action]}${action === 'SET_STATUS' ? ` → «${STATUS_LABELS[status]}»` : ''}${needsTag ? ` «${tag.trim()}»` : ''} для ${count} записей?`}
          busy={busy}
          onCancel={() => setConfirm(false)}
          onConfirm={async () => { await onRun(request); setConfirm(false); }}
        />
      )}
    </div>
  );
}

function BulkResultDialog({ res, rows, onClose }) {
  const codeOf = (id) => rows.find((r) => r.id === id)?.code ?? id;
  return (
    <ConfirmDialog
      title="Результат массовой операции"
      confirmLabel="Понятно"
      onConfirm={onClose}
      onCancel={onClose}
      text={(
        <>
          Запрошено: <strong>{res.requested}</strong>, успешно: <strong className="text-ok">{res.succeeded}</strong>, с ошибкой:{' '}
          <strong className={res.failures.length ? 'text-danger' : ''}>{res.failures.length}</strong>
          {res.failures.length > 0 && (
            <ul className="failure-list">
              {res.failures.map((f) => <li key={f.id}><span className="mono">{codeOf(f.id)}</span>: {f.message}</li>)}
            </ul>
          )}
        </>
      )}
    />
  );
}
