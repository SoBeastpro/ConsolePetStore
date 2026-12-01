import { useMemo, useState } from 'react';
import { reservationsApi } from '../api/endpoints.js';
import { predictPriority } from '../lib/priority.js';
import { STATUSES, STATUS_LABELS, todayIso } from '../lib/format.js';
import { Field, Modal, PriorityBadge, TagInput } from './ui.jsx';

const EMPTY = {
  code: '', animalName: '', comment: '', reservationDate: todayIso(), clientId: '',
  status: 'CREATED', depositAmount: '', needsCare: false, tags: [],
};

/** Клиентская валидация — те же ограничения, что Bean Validation в ReservationRequest. */
function validate(f) {
  const e = {};
  if (!f.code.trim()) e.code = 'Обязательное поле';
  else if (f.code.length > 100) e.code = 'Не длиннее 100 символов';
  if (!f.animalName.trim()) e.animalName = 'Обязательное поле';
  else if (f.animalName.length > 100) e.animalName = 'Не длиннее 100 символов';
  if (f.comment.length > 500) e.comment = 'Не длиннее 500 символов';
  if (!f.reservationDate) e.reservationDate = 'Укажите дату';
  if (!f.clientId) e.clientId = 'Выберите клиента';
  if (!f.status) e.status = 'Выберите статус';
  const amount = Number(String(f.depositAmount).replace(',', '.'));
  if (f.depositAmount === '' || Number.isNaN(amount)) e.depositAmount = 'Введите сумму';
  else if (amount < 0 || amount > 1000000) e.depositAmount = 'От 0 до 1 000 000';
  else if (!/^\d+([.,]\d{1,2})?$/.test(String(f.depositAmount))) e.depositAmount = 'Не больше 2 знаков после запятой';
  if (f.tags.length > 20) e.tags = 'Не больше 20 тегов';
  return e;
}

/**
 * Создание (POST) и изменение (PUT) заявки.
 * При изменении отправляется version — backend отвечает 409, если запись уже изменил кто-то другой.
 */
export function ReservationFormModal({ reservation, clients, onClose, onSaved }) {
  const editing = Boolean(reservation);
  const [form, setForm] = useState(() => (reservation ? {
    code: reservation.code,
    animalName: reservation.animalName,
    comment: reservation.comment ?? '',
    reservationDate: reservation.reservationDate,
    clientId: reservation.clientId,
    status: reservation.status,
    depositAmount: String(reservation.depositAmount ?? ''),
    needsCare: reservation.needsCare,
    tags: [...(reservation.tags ?? [])].sort(),
  } : EMPTY));
  const [version, setVersion] = useState(reservation?.version ?? null);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    const value = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  // В списке — активные клиенты и текущий клиент заявки (даже если его уже отключили).
  const clientOptions = useMemo(
    () => (clients ?? []).filter((c) => c.active || c.id === reservation?.clientId),
    [clients, reservation],
  );
  const predicted = predictPriority(form.status, String(form.depositAmount).replace(',', '.'), form.needsCare);

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setServerError(null);
    const body = {
      code: form.code.trim(),
      animalName: form.animalName.trim(),
      comment: form.comment.trim() || null,
      reservationDate: form.reservationDate,
      clientId: form.clientId,
      status: form.status,
      depositAmount: Number(String(form.depositAmount).replace(',', '.')),
      needsCare: form.needsCare,
      tags: form.tags,
      version,
    };
    try {
      const saved = editing ? await reservationsApi.update(reservation.id, body) : await reservationsApi.create(body);
      onSaved(saved);
    } catch (err) {
      if (err.status === 409) setConflict(true);
      setErrors(err.validationErrors ?? {});
      setServerError(err);
    } finally {
      setBusy(false);
    }
  };

  /** После конфликта версий подтягиваем актуальную запись и даём пользователю решить, что сохранить. */
  const reloadActual = async () => {
    const actual = await reservationsApi.get(reservation.id);
    setVersion(actual.version);
    setForm((f) => ({ ...f, _actual: actual }));
    setConflict(false);
    setServerError(null);
  };

  return (
    <Modal
      title={editing ? `Изменение заявки ${reservation.code}` : 'Новая заявка'}
      onClose={onClose}
      wide
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" form="reservation-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Сохранение…' : editing ? 'Сохранить' : 'Создать'}
          </button>
        </>
      )}
    >
      <form id="reservation-form" onSubmit={submit} noValidate>
        {serverError && (
          <div className="notice notice-error" role="alert">
            <div>
              <strong>{serverError.message}</strong>
              {conflict && <div>Запись уже изменил другой пользователь (version не совпадает).</div>}
            </div>
            {conflict && <button type="button" className="btn btn-sm" onClick={reloadActual}>Загрузить актуальную версию</button>}
          </div>
        )}
        {form._actual && (
          <div className="notice notice-info">
            Актуальная версия {form._actual.version}: статус «{STATUS_LABELS[form._actual.status]}», задаток {form._actual.depositAmount}.
            Ваши правки сохранены в форме — проверьте их и сохраните снова.
          </div>
        )}
        <div className="form-grid">
          <Field label="Номер заявки" required error={errors.code} hint="Внешний идентификатор, уникальный (например RS-010)">
            <input value={form.code} onChange={set('code')} maxLength={100} />
          </Field>
          <Field label="Кличка животного" required error={errors.animalName}>
            <input value={form.animalName} onChange={set('animalName')} maxLength={100} />
          </Field>
          <Field label="Клиент" required error={errors.clientId}>
            <select value={form.clientId} onChange={set('clientId')}>
              <option value="">— выберите —</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>{c.code} · {c.fullName}{c.active ? '' : ' (отключён)'}</option>
              ))}
            </select>
          </Field>
          <Field label="Дата резерва" required error={errors.reservationDate}>
            <input type="date" value={form.reservationDate} onChange={set('reservationDate')} />
          </Field>
          <Field label="Статус" required error={errors.status}>
            <select value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </Field>
          <Field label="Задаток, ₽" required error={errors.depositAmount}>
            <input inputMode="decimal" value={form.depositAmount} onChange={set('depositAmount')} placeholder="0.00" />
          </Field>
          <label className="checkbox field-span">
            <input type="checkbox" checked={form.needsCare} onChange={set('needsCare')} />
            Требуется особый уход
          </label>
          <Field label="Теги" error={errors.tags}>
            <TagInput value={form.tags} onChange={set('tags')} />
          </Field>
          <Field label="Комментарий" error={errors.comment} hint={`${form.comment.length}/500`}>
            <textarea rows={3} value={form.comment} onChange={set('comment')} maxLength={500} />
          </Field>
        </div>
        <p className="priority-hint">
          Расчётный приоритет: <PriorityBadge priority={predicted} />
          <span className="muted small">итоговое значение вычисляет сервер по статусу, задатку и признаку ухода</span>
        </p>
      </form>
    </Modal>
  );
}
