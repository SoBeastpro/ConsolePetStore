/**
 * Низкоуровневый HTTP-клиент.
 *
 * - access JWT хранится только в памяти (не в localStorage), чтобы его нельзя было
 *   украсть через XSS из хранилища браузера;
 * - refresh-токен лежит в HttpOnly-cookie, которую ставит backend (clientType=WEB),
 *   JavaScript её не видит;
 * - при ответе 401 клиент один раз пробует обновить access JWT и повторяет запрос;
 * - параллельные запросы используют ОДИН общий refresh: backend ротирует refresh-токен
 *   и считает повторное предъявление старого токена атакой (отзывает все сессии).
 */

let accessToken = null;
let refreshPromise = null;
let onSessionLost = () => {};

// Для этих адресов 401 означает «неверные данные», а не «истёк access JWT» — повторять нечего.
const NO_RETRY = new Set(['/api/auth/login', '/api/auth/refresh', '/api/auth/logout']);

export class ApiError extends Error {
  constructor({ status, code, message, correlationId, validationErrors, path }) {
    super(message || 'Ошибка запроса');
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.correlationId = correlationId;
    this.validationErrors = validationErrors || {};
    this.path = path;
  }
}

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

/** Колбэк, который вызывается, когда сессию восстановить не удалось. */
export function setSessionLostHandler(handler) {
  onSessionLost = handler;
}

function newCorrelationId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function toApiError(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* тело не JSON — например, ответ прокси */
  }
  return new ApiError({
    status: response.status,
    code: body?.code || `HTTP_${response.status}`,
    message: body?.message || defaultMessage(response.status),
    correlationId: body?.correlationId || response.headers.get('X-Correlation-ID'),
    validationErrors: body?.validationErrors,
    path: body?.path,
  });
}

function defaultMessage(status) {
  switch (status) {
    case 400: return 'Некорректные данные';
    case 401: return 'Требуется авторизация';
    case 403: return 'Недостаточно прав для операции';
    case 404: return 'Запись не найдена';
    case 409: return 'Запись изменена другим пользователем';
    case 413: return 'Файл слишком большой';
    default: return status >= 500 ? 'Сервер временно недоступен' : 'Ошибка запроса';
  }
}

/**
 * Обновляет access JWT по refresh-cookie. Возвращает AuthResponse или бросает ApiError.
 * Повторные вызовы во время выполнения получают тот же Promise.
 */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Correlation-ID': newCorrelationId() },
      });
      if (!response.ok) {
        accessToken = null;
        throw await toApiError(response);
      }
      const data = await response.json();
      accessToken = data.accessToken;
      return data;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * Универсальный запрос к API.
 * @param {string} path адрес, начинающийся с /api
 * @param {object} options method, body (объект → JSON, FormData → multipart), query, headers, raw
 */
export async function request(path, options = {}) {
  const { method = 'GET', body, query, headers = {}, raw = false, retry = true } = options;

  const url = new URL(path, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
    });
  }

  const finalHeaders = { 'X-Correlation-ID': newCorrelationId(), ...headers };
  let payload = body;
  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (accessToken) finalHeaders.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(url.pathname + url.search, {
    method,
    headers: finalHeaders,
    body: payload,
    credentials: 'same-origin',
  });

  if (response.status === 401 && retry && !NO_RETRY.has(path)) {
    try {
      await refreshSession();
    } catch {
      onSessionLost();
      throw await toApiError(response);
    }
    return request(path, { ...options, retry: false });
  }

  if (!response.ok) throw await toApiError(response);
  if (raw) return response;
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
