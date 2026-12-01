import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);
let nextId = 1;

/** Всплывающие уведомления. Для ошибок API показывает Correlation ID — по нему запрос ищется в аудите. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback((toast) => {
    const id = nextId++;
    setToasts((list) => [...list.slice(-3), { id, ...toast }]);
    setTimeout(() => dismiss(id), toast.kind === 'error' ? 8000 : 4000);
  }, [dismiss]);

  const api = useMemo(() => ({
    success: (text) => push({ kind: 'success', text }),
    info: (text) => push({ kind: 'info', text }),
    error: (error) => push({
      kind: 'error',
      text: typeof error === 'string' ? error : error?.message || 'Ошибка',
      correlationId: error?.correlationId,
    }),
  }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <div>
              {t.text}
              {t.correlationId && <div className="toast-meta">ID запроса: {t.correlationId}</div>}
            </div>
            <button type="button" className="toast-close" aria-label="Закрыть" onClick={() => dismiss(t.id)}>×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
