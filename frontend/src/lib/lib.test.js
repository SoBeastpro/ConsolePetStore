// Модульные тесты чистой логики фронтенда. Запуск: npm test (встроенный node:test, без зависимостей).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFilterQuery, countActiveFilters, EMPTY_FILTER } from './filterQuery.js';
import { predictPriority } from './priority.js';
import { checkPassword, generateTemporaryPassword } from './passwordPolicy.js';

test('пустой фильтр даёт пустую строку (backend покажет активные записи)', () => {
  assert.equal(buildFilterQuery(EMPTY_FILTER), '');
  assert.equal(countActiveFilters(EMPTY_FILTER), 0);
});

test('фильтр собирается в синтаксис SmartFilterParser', () => {
  const q = buildFilterQuery({
    text: 'барсик',
    client: 'CL-001',
    status: 'CREATED',
    needsCare: 'да',
    priority: 'CRITICAL',
    tag: 'привит',
    archived: 'все',
    depositOp: '>=',
    depositValue: '5000',
  });
  assert.equal(q, 'барсик клиент:CL-001 статус:created уход:да приоритет:critical тег:привит архив:все задаток>=5000');
});

test('значения с пробелами оборачиваются в кавычки целиком, лишние кавычки удаляются', () => {
  assert.equal(buildFilterQuery({ tag: 'два слова' }), '"тег:два слова"');
  assert.equal(buildFilterQuery({ text: 'abc"; drop' }), 'abc; drop');
});

test('задаток проверяется до отправки', () => {
  assert.equal(buildFilterQuery({ depositOp: '<', depositValue: '10,5' }), 'задаток<10.5');
  assert.throws(() => buildFilterQuery({ depositOp: '>=', depositValue: 'много' }));
  assert.throws(() => buildFilterQuery({ depositOp: '!=', depositValue: '1' }));
});

test('приоритет совпадает с правилом backend PriorityCalculator', () => {
  assert.equal(predictPriority('COMPLETED', 100, true), 'NOT_APPLICABLE');
  assert.equal(predictPriority('CANCELLED', 100, false), 'NOT_APPLICABLE');
  assert.equal(predictPriority('CREATED', 3000, true), 'CRITICAL');
  assert.equal(predictPriority('CREATED', 10000, true), 'HIGH');
  assert.equal(predictPriority('CONFIRMED', 4999.99, false), 'HIGH');
  assert.equal(predictPriority('CONFIRMED', 5000, false), 'MEDIUM');
  assert.equal(predictPriority('CONFIRMED', 20000, false), 'LOW');
});

test('политика паролей повторяет backend PasswordPolicy', () => {
  assert.deepEqual(checkPassword('Short1!'), ['от 12 до 128 символов']);
  assert.ok(checkPassword('alllowercase123!').includes('заглавная буква'));
  assert.ok(checkPassword('NoSpecialChars123').includes('специальный символ'));
  assert.ok(checkPassword('Keeper-Secret-2026', 'keeper@example.org').includes('не должен содержать имя учётной записи'));
  assert.deepEqual(checkPassword('Pet$tore-Strong-2026', 'admin@example.org'), []);
});

test('сгенерированный временный пароль проходит политику', () => {
  for (let i = 0; i < 50; i += 1) {
    assert.deepEqual(checkPassword(generateTemporaryPassword(), 'user@example.org'), []);
  }
});
