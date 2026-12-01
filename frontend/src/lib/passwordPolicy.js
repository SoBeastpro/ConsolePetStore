/**
 * Клиентская проверка пароля — повторяет PasswordPolicy из backend,
 * чтобы пользователь видел ошибку до отправки формы. Сервер всё равно проверяет сам.
 * Возвращает массив сообщений; пустой массив — пароль подходит.
 */
export function checkPassword(password, email = '') {
  const problems = [];
  const value = password ?? '';
  if (value.length < 12 || value.length > 128) problems.push('от 12 до 128 символов');
  if (!/\p{Lu}/u.test(value)) problems.push('заглавная буква');
  if (!/\p{Ll}/u.test(value)) problems.push('строчная буква');
  if (!/\p{Nd}/u.test(value)) problems.push('цифра');
  if (!/[^\p{L}\p{Nd}]/u.test(value)) problems.push('специальный символ');
  const local = String(email).toLowerCase().split('@')[0];
  if (local.length >= 4 && value.toLowerCase().includes(local)) problems.push('не должен содержать имя учётной записи');
  return problems;
}

/** Генерирует временный пароль, проходящий политику (для админки). */
export function generateTemporaryPassword(length = 16) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + special;
  const pick = (set) => set[randomInt(set.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function randomInt(max) {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] % max;
}
