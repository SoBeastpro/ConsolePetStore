import { useState } from 'react';
import { reservationsApi } from '../api/endpoints.js';
import { Modal } from './ui.jsx';

const TEMPLATE = [
  'code,animalName,comment,reservationDate,client,status,depositAmount,needsCare,tags',
  'RS-100,Пушок,Пример строки,2026-12-01,CL-001,CREATED,4500.00,true,привит|котёнок',
].join('\n');

/**
 * Импорт CSV в два шага, как требует backend:
 *  1) POST /import/preview — проверка без изменения данных (сколько строк корректно, какие ошибки);
 *  2) POST /import/apply   — применение того же файла.
 * Режимы: CREATE_ONLY (только новые) и UPSERT_BY_EXTERNAL_ID (обновление по номеру заявки).
 */
export function ImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('CREATE_ONLY');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const reset = () => { setPreview(null); setResult(null); setError(null); };

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      if (action === 'preview') {
        setPreview(await reservationsApi.importPreview(file, mode));
      } else {
        const res = await reservationsApi.importApply(file, mode);
        setResult(res);
        onImported?.(res);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob(['﻿' + TEMPLATE], { type: 'text/csv;charset=utf-8' });
    saveBlob(blob, 'reservations-template.csv');
  };

  const issues = (result ?? preview)?.issues ?? [];

  return (
    <Modal
      title="Импорт заявок из CSV"
      onClose={onClose}
      wide
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>{result ? 'Готово' : 'Отмена'}</button>
          {!result && (
            <>
              <button type="button" className="btn" disabled={!file || busy} onClick={() => run('preview')}>
                1. Проверить файл
              </button>
              <button type="button" className="btn btn-primary" disabled={!preview || preview.validRows === 0 || busy}
                onClick={() => run('apply')}>
                2. Применить импорт
              </button>
            </>
          )}
        </>
      )}
    >
      <div className="import-grid">
        <label className="field">
          <span className="field-label">CSV-файл (UTF-8, до 5 МБ, до 5000 строк)</span>
          <input type="file" accept=".csv,text/csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
        </label>
        <fieldset className="field radio-group">
          <legend className="field-label">Режим</legend>
          <label className="checkbox">
            <input type="radio" name="mode" checked={mode === 'CREATE_ONLY'} onChange={() => { setMode('CREATE_ONLY'); reset(); }} />
            Только новые записи
          </label>
          <label className="checkbox">
            <input type="radio" name="mode" checked={mode === 'UPSERT_BY_EXTERNAL_ID'}
              onChange={() => { setMode('UPSERT_BY_EXTERNAL_ID'); reset(); }} />
            Создать или обновить по номеру заявки (code)
          </label>
        </fieldset>
      </div>
      <p className="muted small">
        Колонки: code, animalName, comment, reservationDate (ГГГГ-ММ-ДД), client (код клиента), status, depositAmount,
        needsCare (true/false), tags (через |). <button type="button" className="link-btn" onClick={downloadTemplate}>Скачать шаблон</button>
      </p>

      {error && <div className="notice notice-error" role="alert">{error.message}</div>}

      {preview && !result && (
        <div className="stat-row">
          <Stat label="Всего строк" value={preview.totalRows} />
          <Stat label="Корректных" value={preview.validRows} tone="ok" />
          <Stat label="С ошибками" value={preview.invalidRows} tone={preview.invalidRows ? 'bad' : undefined} />
        </div>
      )}
      {result && (
        <div className="stat-row">
          <Stat label="Всего строк" value={result.totalRows} />
          <Stat label="Создано" value={result.created} tone="ok" />
          <Stat label="Обновлено" value={result.updated} tone="ok" />
          <Stat label="Пропущено" value={result.skipped} tone={result.skipped ? 'bad' : undefined} />
        </div>
      )}

      {issues.length > 0 && (
        <div className="table-wrap issues">
          <table className="table table-compact">
            <thead><tr><th>Строка</th><th>Поле</th><th>Проблема</th></tr></thead>
            <tbody>
              {issues.map((i, idx) => (
                <tr key={`${i.row}-${i.field}-${idx}`}><td>{i.row}</td><td className="mono">{i.field}</td><td>{i.message}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
