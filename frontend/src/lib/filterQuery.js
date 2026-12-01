/**
 * Сборка строки фильтра q для GET /api/reservations и GET /api/reservations/export.
 *
 * Backend (SmartFilterParser) принимает «умную» строку вида:
 *   барсик клиент:CL-001 статус:created уход:да приоритет:high тег:привит архив:нет задаток>=5000
 *
 * Значения не склеиваются в SQL — сервер разбирает строку в типизированный фильтр.
 * Здесь мы только аккуратно формируем строку из полей формы:
 *  - пара «ключ:значение» с пробелами оборачивается в кавычки целиком: "тег:два слова";
 *  - кавычки внутри значений удаляются, чтобы не сломать разбор токенов.
 */

export const EMPTY_FILTER = Object.freeze({
  text: '',
  client: '',
  status: '',
  needsCare: '', // '' | 'да' | 'нет'
  priority: '',
  tag: '',
  archived: 'нет', // 'нет' — активные, 'да' — архив, 'все'
  depositOp: '>=',
  depositValue: '',
});

export const DEPOSIT_OPERATORS = ['<', '<=', '=', '>=', '>'];

function clean(value) {
  return String(value ?? '').replace(/"/g, '').trim();
}

function pair(key, value) {
  const v = clean(value);
  if (!v) return null;
  const token = `${key}:${v}`;
  return /\s/.test(v) ? `"${token}"` : token;
}

/** Строит q из объекта фильтра. Пустой фильтр → '' (backend покажет активные записи). */
export function buildFilterQuery(filter = {}) {
  const f = { ...EMPTY_FILTER, ...filter };
  const parts = [];

  const text = clean(f.text);
  if (text) parts.push(text);

  parts.push(
    pair('клиент', f.client),
    pair('статус', f.status ? f.status.toLowerCase() : ''),
    pair('уход', f.needsCare),
    pair('приоритет', f.priority ? f.priority.toLowerCase() : ''),
    pair('тег', f.tag),
  );

  if (f.archived && f.archived !== 'нет') parts.push(`архив:${f.archived}`);

  const deposit = String(f.depositValue ?? '').trim().replace(',', '.');
  if (deposit !== '') {
    if (!DEPOSIT_OPERATORS.includes(f.depositOp)) throw new Error('Неизвестный оператор сравнения');
    if (!/^\d+(\.\d{1,2})?$/.test(deposit)) throw new Error('Задаток: введите число, максимум 2 знака после точки');
    parts.push(`задаток${f.depositOp}${deposit}`);
  }

  return parts.filter(Boolean).join(' ');
}

/** Количество активных условий (для бейджа «Фильтры: N»). */
export function countActiveFilters(filter = {}) {
  const f = { ...EMPTY_FILTER, ...filter };
  let n = 0;
  for (const key of ['client', 'status', 'needsCare', 'priority', 'tag']) if (clean(f[key])) n += 1;
  if (f.archived !== 'нет') n += 1;
  if (String(f.depositValue ?? '').trim() !== '') n += 1;
  return n;
}
