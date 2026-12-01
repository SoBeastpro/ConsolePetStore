import { useEffect, useRef, useState } from 'react';
import { PRIORITY_LABELS, STATUS_LABELS, label } from '../lib/format.js';

/** Набор небольших переиспользуемых компонентов интерфейса. */

export function Modal({ title, onClose, children, footer, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, select, textarea, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Закрыть" onClick={onClose}>×</button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, confirmLabel = 'Подтвердить', danger = false, onConfirm, onCancel, busy }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={(
        <>
          <button type="button" className="btn" onClick={onCancel}>Отмена</button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onConfirm}>
            {busy ? 'Выполняется…' : confirmLabel}
          </button>
        </>
      )}
    >
      <div className="dialog-text">{text}</div>
    </Modal>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge status-${String(status).toLowerCase()}`}>{label(STATUS_LABELS, status)}</span>;
}

export function PriorityBadge({ priority }) {
  return <span className={`badge priority-${String(priority).toLowerCase()}`}>{label(PRIORITY_LABELS, priority)}</span>;
}

export function Tag({ children, onRemove }) {
  return (
    <span className="tag">
      #{children}
      {onRemove && <button type="button" aria-label={`Удалить тег ${children}`} onClick={onRemove}>×</button>}
    </span>
  );
}

export function Spinner({ text = 'Загрузка…' }) {
  return <div className="spinner" role="status"><span className="spinner-dot" />{text}</div>;
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function ErrorNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="notice notice-error" role="alert">
      <div>
        <strong>{error.message}</strong>
        {error.correlationId && <div className="muted small">ID запроса: {error.correlationId}</div>}
      </div>
      {onRetry && <button type="button" className="btn btn-sm" onClick={onRetry}>Повторить</button>}
    </div>
  );
}

/** Поле формы с подписью и ошибкой валидации (клиентской или из validationErrors сервера). */
export function Field({ label: text, error, hint, children, required }) {
  return (
    <label className={`field ${error ? 'field-invalid' : ''}`}>
      <span className="field-label">{text}{required && <span className="req" aria-hidden="true"> *</span>}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** Ввод набора тегов: Enter или запятая добавляют тег. */
export function TagInput({ value, onChange, max = 20, placeholder = 'Введите тег и нажмите Enter' }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim().replace(/,+$/, '');
    if (!tag) return;
    if (tag.length > 50) return;
    if (!value.includes(tag) && value.length < max) onChange([...value, tag]);
    setDraft('');
  };
  return (
    <div className="tag-input">
      {value.map((tag) => <Tag key={tag} onRemove={() => onChange(value.filter((t) => t !== tag))}>{tag}</Tag>)}
      <input
        value={draft}
        maxLength={50}
        placeholder={value.length >= max ? `Максимум ${max} тегов` : placeholder}
        disabled={value.length >= max}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={add}
      />
    </div>
  );
}

/** Заголовок колонки с серверной сортировкой. sort — строка «поле,направление». */
export function SortHeader({ field, sort, onSort, children, className }) {
  const [current, dir] = (sort || '').split(',');
  const active = current === field;
  const next = active && dir === 'asc' ? 'desc' : 'asc';
  return (
    <th className={className} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={`sort-btn ${active ? 'active' : ''}`} onClick={() => onSort(`${field},${next}`)}>
        {children}
        <span className="sort-arrow" aria-hidden="true">{active ? (dir === 'asc' ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  );
}

/** Серверная пагинация по PageResponse { page, size, totalElements, totalPages, first, last }. */
export function Pagination({ data, onPage, size, onSize, sizes = [10, 20, 50, 100] }) {
  if (!data) return null;
  const from = data.totalElements === 0 ? 0 : data.page * data.size + 1;
  const to = Math.min((data.page + 1) * data.size, data.totalElements);
  return (
    <div className="pagination">
      <span className="muted">{from}–{to} из {data.totalElements}</span>
      <div className="pagination-controls">
        {onSize && (
          <label className="inline-label">
            На странице
            <select value={size} onChange={(e) => onSize(Number(e.target.value))}>
              {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-sm" disabled={data.first} onClick={() => onPage(0)} aria-label="Первая страница">«</button>
        <button type="button" className="btn btn-sm" disabled={data.first} onClick={() => onPage(data.page - 1)}>Назад</button>
        <span className="page-indicator">{data.totalPages === 0 ? 0 : data.page + 1} / {data.totalPages}</span>
        <button type="button" className="btn btn-sm" disabled={data.last} onClick={() => onPage(data.page + 1)}>Вперёд</button>
        <button type="button" className="btn btn-sm" disabled={data.last} onClick={() => onPage(data.totalPages - 1)} aria-label="Последняя страница">»</button>
      </div>
    </div>
  );
}

/** Горизонтальная столбчатая диаграмма для аналитики. */
export function BarList({ rows, labels = {}, tone = 'accent' }) {
  if (!rows?.length) return <p className="muted">Нет данных</p>;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.name}>
          <span className="bar-label">{labels[row.name] ?? row.name}</span>
          <span className="bar-track">
            <span className={`bar-fill bar-${tone}`} style={{ width: `${(row.count / max) * 100}%` }} />
          </span>
          <span className="bar-value">{row.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** Хук загрузки данных с состоянием loading/error и функцией перезагрузки. */
export function useLoader(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader()
      .then((data) => { if (!cancelled) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (!cancelled) setState((s) => ({ ...s, loading: false, error })); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1), setData: (data) => setState((s) => ({ ...s, data })) };
}
