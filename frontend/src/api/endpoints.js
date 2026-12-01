import { request, setAccessToken } from './http.js';

/**
 * Все вызовы REST API backend питомника в одном месте.
 * Названия методов повторяют контроллеры Spring Boot.
 */

// ---------- AuthController: /api/auth ----------
export const authApi = {
  async login(email, password) {
    const data = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password, clientType: 'WEB' },
    });
    setAccessToken(data.accessToken);
    return data;
  },
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    request('/api/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  changeInitialPassword: (newPassword) =>
    request('/api/auth/change-initial-password', { method: 'POST', body: { newPassword } }),
};

// ---------- ReservationController: /api/reservations ----------
export const reservationsApi = {
  list: ({ q, page, size, sort }) => request('/api/reservations', { query: { q, page, size, sort } }),
  get: (id) => request(`/api/reservations/${id}`),
  create: (body) => request('/api/reservations', { method: 'POST', body }),
  update: (id, body) => request(`/api/reservations/${id}`, { method: 'PUT', body }),
  archive: (id) => request(`/api/reservations/${id}`, { method: 'DELETE' }),
  restore: (id) => request(`/api/reservations/${id}/restore`, { method: 'POST' }),
  permanentDelete: (id) =>
    request(`/api/reservations/${id}/permanent`, {
      method: 'DELETE',
      headers: { 'X-Confirm-Delete': 'PERMANENTLY_DELETE' },
    }),
  bulk: (body) => request('/api/reservations/bulk', { method: 'POST', body }),
  importPreview: (file, mode) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/reservations/import/preview', { method: 'POST', body: form, query: { mode } });
  },
  importApply: (file, mode) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/reservations/import/apply', { method: 'POST', body: form, query: { mode } });
  },
  /** Возвращает Blob с CSV; фильтр q тот же, что и у списка. */
  async exportCsv(q) {
    const response = await request('/api/reservations/export', { query: { q }, raw: true });
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = match ? decodeURIComponent(match[1]) : 'reservations.csv';
    return { blob: await response.blob(), filename };
  },
};

// ---------- NoteController: /api/reservations/{id}/notes ----------
export const notesApi = {
  list: (reservationId) => request(`/api/reservations/${reservationId}/notes`),
  create: (reservationId, body) =>
    request(`/api/reservations/${reservationId}/notes`, { method: 'POST', body }),
  update: (reservationId, noteId, body) =>
    request(`/api/reservations/${reservationId}/notes/${noteId}`, { method: 'PUT', body }),
  remove: (reservationId, noteId) =>
    request(`/api/reservations/${reservationId}/notes/${noteId}`, { method: 'DELETE' }),
};

// ---------- ClientController: /api/clients (справочник) ----------
export const clientsApi = {
  list: (activeOnly = false) => request('/api/clients', { query: { activeOnly } }),
  create: (body) => request('/api/clients', { method: 'POST', body }),
  update: (id, body) => request(`/api/clients/${id}`, { method: 'PUT', body }),
  setActive: (id, active, version) =>
    request(`/api/clients/${id}/active`, { method: 'PATCH', query: { active, version } }),
};

// ---------- AnalyticsController ----------
export const analyticsApi = {
  summary: () => request('/api/analytics/summary'),
};

// ---------- AdminUserController: /api/admin/users ----------
export const usersApi = {
  list: ({ page, size, sort }) => request('/api/admin/users', { query: { page, size, sort } }),
  create: (body) => request('/api/admin/users', { method: 'POST', body }),
  update: (id, body) => request(`/api/admin/users/${id}`, { method: 'PUT', body }),
  resetPassword: (id, temporaryPassword) =>
    request(`/api/admin/users/${id}/reset-password`, { method: 'POST', body: { temporaryPassword } }),
};

// ---------- AuditController: /api/admin/audit ----------
export const auditApi = {
  list: ({ q, page, size, sort }) => request('/api/admin/audit', { query: { q, page, size, sort } }),
};

// ---------- Actuator ----------
export async function fetchHealth() {
  try {
    const response = await fetch('/actuator/health', { headers: { Accept: 'application/json' } });
    if (!response.ok) return 'DOWN';
    const data = await response.json();
    return data.status || 'UNKNOWN';
  } catch {
    return 'DOWN';
  }
}
