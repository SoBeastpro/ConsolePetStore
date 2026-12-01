import { analyticsApi } from '../api/endpoints.js';
import { BarList, ErrorNotice, Spinner, useLoader } from '../components/ui.jsx';
import { PRIORITY_LABELS, STATUS_LABELS, formatMoney } from '../lib/format.js';

const PRIORITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NOT_APPLICABLE'];
const STATUS_ORDER = ['CREATED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

function ordered(rows, order) {
  return [...(rows ?? [])].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
}

/** Аналитическая панель: GET /api/analytics/summary. Группировки считаются по активным заявкам. */
export function AnalyticsPage() {
  const summary = useLoader(() => analyticsApi.summary(), []);
  const s = summary.data;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Аналитика</h1>
          <p className="muted">Сводные показатели по заявкам. Группировки и средний задаток — по активным (неархивным) заявкам.</p>
        </div>
        <button type="button" className="btn" onClick={summary.reload}>Обновить</button>
      </div>
      <ErrorNotice error={summary.error} onRetry={summary.reload} />
      {summary.loading && !s ? <Spinner /> : s && (
        <>
          <div className="kpis">
            <Kpi label="Всего заявок" value={s.total} />
            <Kpi label="Активные" value={s.active} />
            <Kpi label="В архиве" value={s.archived} />
            <Kpi label="Требуют ухода" value={s.needsCare} hint="активные с признаком ухода" />
            <Kpi label="Средний задаток" value={formatMoney(s.averageDeposit)} hint="по активным" />
          </div>
          <div className="grid-3">
            <section className="card">
              <h2>По статусу</h2>
              <BarList rows={ordered(s.byStatus, STATUS_ORDER)} labels={STATUS_LABELS} />
            </section>
            <section className="card">
              <h2>По приоритету</h2>
              <BarList rows={ordered(s.byPriority, PRIORITY_ORDER)} labels={PRIORITY_LABELS} tone="warm" />
            </section>
            <section className="card">
              <h2>По клиентам</h2>
              <BarList rows={[...(s.byClient ?? [])].sort((a, b) => b.count - a.count)} tone="neutral" />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  );
}
