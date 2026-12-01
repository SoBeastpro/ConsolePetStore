/** Подписи перечислений backend и форматирование значений для интерфейса. */

export const STATUS_LABELS = {
  CREATED: 'Создана',
  CONFIRMED: 'Подтверждена',
  COMPLETED: 'Завершена',
  CANCELLED: 'Отменена',
};

export const PRIORITY_LABELS = {
  CRITICAL: 'Критический',
  HIGH: 'Высокий',
  MEDIUM: 'Средний',
  LOW: 'Низкий',
  NOT_APPLICABLE: 'Не применяется',
};

export const ROLE_LABELS = {
  VIEWER: 'Просмотр',
  KEEPER: 'Сотрудник',
  ADMIN: 'Администратор',
};

export const ROLE_HINTS = {
  VIEWER: 'только чтение заявок, справочника и аналитики',
  KEEPER: 'создание и изменение заявок, заметки, импорт',
  ADMIN: 'справочник, пользователи, аудит, удаление',
};

export const STATUSES = Object.keys(STATUS_LABELS);
export const PRIORITIES = Object.keys(PRIORITY_LABELS);
export const ROLES = Object.keys(ROLE_LABELS);

const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '—';
  return money.format(Number(value));
}

/** LocalDate «2026-02-01» → «01.02.2026» без сдвига часового пояса. */
export function formatDate(value) {
  if (!value) return '—';
  const [y, m, d] = String(value).split('-').map(Number);
  return dateFmt.format(new Date(y, m - 1, d));
}

export function formatDateTime(value) {
  if (!value) return '—';
  return dateTimeFmt.format(new Date(value));
}

export function label(map, key) {
  return map[key] ?? key ?? '—';
}

export function todayIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shortId(uuid) {
  return uuid ? String(uuid).slice(0, 8) : '—';
}
