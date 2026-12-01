import { Fragment, useEffect, useState } from 'react';
import { auditApi } from '../api/endpoints.js';
import { EmptyState, ErrorNotice, Pagination, SortHeader, Spinner, useLoader } from '../components/ui.jsx';
import { formatDateTime, shortId } from '../lib/format.js';

/** Журнал аудита: GET /api/admin/audit (только ADMIN) — поиск, сортировка, пагинация. */
export function AuditPage() {
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [sort, setSort] = useState('occurred,desc');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => { setQ(draft.trim()); setPage(0); }, 400);
    return () => clearTimeout(t);
  }, [draft]);

  const audit = useLoader(() => auditApi.list({ q, page, size, sort }), [q, page, size, sort]);
  const rows = audit.data?.content ?? [];
  const onSort = (s) => { setSort(s); setPage(0); };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Журнал аудита</h1>
          <p className="muted">Входы и важные изменения данных. Correlation ID совпадает с заголовком X-Correlation-ID HTTP-запроса.</p>
        </div>
        <button type="button" className="btn" onClick={audit.reload}>Обновить</button>
      </div>

      <section className="card filters">
        <input type="search" className="search" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200}
          placeholder="Поиск по пользователю, типу события, сущности, описанию или Correlation ID" aria-label="Поиск в аудите" />
      </section>

      <ErrorNotice error={audit.error} onRetry={audit.reload} />
      <section className="card card-flush">
        {audit.loading && !audit.data ? <Spinner /> : rows.length === 0 ? <EmptyState title="Событий не найдено" /> : (
          <div className={`table-wrap ${audit.loading ? 'is-loading' : ''}`}>
            <table className="table table-compact">
              <thead>
                <tr>
                  <SortHeader field="occurred" sort={sort} onSort={onSort}>Время</SortHeader>
                  <SortHeader field="actor" sort={sort} onSort={onSort}>Пользователь</SortHeader>
                  <SortHeader field="event" sort={sort} onSort={onSort}>Событие</SortHeader>
                  <th>Сущность</th>
                  <th>Описание</th>
                  <th>Correlation ID</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <Fragment key={e.id}>
                    <tr className="row-clickable" onClick={() => setOpen(open === e.id ? null : e.id)}>
                      <td className="nowrap">{formatDateTime(e.occurredAt)}</td>
                      <td>{e.actorEmail || <span className="muted">система</span>}</td>
                      <td><span className={`event event-${eventTone(e.eventType)}`}>{e.eventType}</span></td>
                      <td>
                        {e.entityType || '—'}
                        {e.entityId && (e.entityType === 'RESERVATION'
                          ? <> <a className="mono small" href={`#/reservations/${e.entityId}`} onClick={(ev) => ev.stopPropagation()}>{shortId(e.entityId)}</a></>
                          : <span className="mono small muted"> {shortId(e.entityId)}</span>)}
                      </td>
                      <td>{e.summary}</td>
                      <td className="mono small" title={e.correlationId}>{shortId(e.correlationId)}</td>
                      <td className="mono small">{e.ipAddress || '—'}</td>
                    </tr>
                    {open === e.id && (
                      <tr className="row-details">
                        <td colSpan={7}>
                          <dl className="props props-meta">
                            <dt>ID события</dt><dd className="mono">{e.id}</dd>
                            <dt>Пользователь</dt><dd className="mono">{e.actorId || '—'}</dd>
                            <dt>Сущность</dt><dd className="mono">{e.entityId || '—'}</dd>
                            <dt>Correlation ID</dt><dd className="mono">{e.correlationId || '—'}</dd>
                            <dt>Детали</dt><dd><pre className="json">{prettyJson(e.detailsJson)}</pre></dd>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination data={audit.data} size={size} sizes={[10, 25, 50, 100]} onPage={setPage} onSize={(s) => { setSize(s); setPage(0); }} />
      </section>
    </div>
  );
}

function eventTone(type = '') {
  if (/DELETE|REUSE|FAIL|LOCK/.test(type)) return 'danger';
  if (/LOGIN|PASSWORD/.test(type)) return 'auth';
  if (/CREATE|IMPORT|RESTORE/.test(type)) return 'ok';
  return 'neutral';
}

function prettyJson(value) {
  if (!value) return '—';
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
}
