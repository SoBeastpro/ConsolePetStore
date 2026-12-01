/**
 * Клиентская копия правила PriorityCalculator из backend.
 * Нужна только для подсказки в форме («какой приоритет получится»);
 * настоящее значение всегда считает и сохраняет сервер.
 */
const LOW_DEPOSIT = 5000;
const COMFORT_DEPOSIT = 20000;

export function predictPriority(status, deposit, needsCare) {
  if (status === 'COMPLETED' || status === 'CANCELLED') return 'NOT_APPLICABLE';
  const amount = deposit === '' || deposit === null || deposit === undefined ? null : Number(deposit);
  const low = amount === null || Number.isNaN(amount) || amount < LOW_DEPOSIT;
  if (needsCare && low) return 'CRITICAL';
  if (needsCare || (amount !== null && !Number.isNaN(amount) && amount < LOW_DEPOSIT)) return 'HIGH';
  if (amount === null || Number.isNaN(amount) || amount < COMFORT_DEPOSIT) return 'MEDIUM';
  return 'LOW';
}
