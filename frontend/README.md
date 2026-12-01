# Web-клиент питомника (КР №3, frontend)

Клиентская часть информационной системы «Питомник — заявки на резерв животных».
Работает поверх REST API из папки [`backend`](../backend): вход по JWT, роли, заявки, справочник клиентов,
заметки, массовые операции, импорт и экспорт CSV, аналитика, пользователи и журнал аудита.

**Стек:** React 19 и Vite 7, без UI-библиотек и без роутера: hash-роутер и компоненты написаны вручную,
так что любую строку можно объяснить на защите. Из зависимостей только `react` и `react-dom`.

| Термин Student Hub | В нашем проекте | REST |
|---|---|---|
| Student | Заявка на резерв (`Reservation`) | `/api/reservations` |
| StudyGroup | Клиент питомника (`ShelterClient`) | `/api/clients` |
| StudentStatus | Статус заявки: Создана / Подтверждена / Завершена / Отменена | — |
| RiskLevel | Расчётный приоритет: Критический … Не применяется | — |
| StudentNote | Заметка к заявке | `/api/reservations/{id}/notes` |
| student_tag | Теги заявки | — |

---

## Запуск

### Вариант 1. Всё в Docker (PostgreSQL + Spring Boot + web-клиент)

Нужны Docker Desktop и файл `.env` в корне проекта (скопировать из `.env.example` и заполнить пароли).

```powershell
powershell -ExecutionPolicy Bypass -File .\frontend\start-all.ps1
```

или напрямую:

```powershell
docker compose --env-file .env -f backend/docker-compose.yml -f frontend/docker-compose.frontend.yml up -d --build --wait
```

| Что | Адрес |
|---|---|
| Web-клиент | http://localhost:3000 |
| REST API | http://localhost:8080/api |
| Swagger UI | http://localhost:3000/swagger-ui.html (после входа администратором) |
| Health | http://localhost:8080/actuator/health |

Остановка: `docker compose -f backend/docker-compose.yml -f frontend/docker-compose.frontend.yml down`.
Данные PostgreSQL сохраняются в volume, обычный `down` их не удаляет.

### Вариант 2. Режим разработки (горячая перезагрузка)

Backend запускается как обычно (`.\backend\start-compose.ps1`), а фронтенд так:

```powershell
cd frontend
npm install
npm run dev
```

Откроется http://localhost:5173. Vite проксирует `/api`, `/actuator` и `/swagger-ui` на `http://localhost:8080`
(другой адрес задаётся переменной `BACKEND_URL`).

### Вариант 3. Раздача из самого Spring Boot (http://localhost:8080/)

```powershell
cd frontend
npm run build:backend
```

Сборка кладётся в `backend/src/main/resources/static`. Spring Security уже разрешает `/`, `/index.html`
и `/errors/**`. В той же сборке лежат страницы ошибок `errors/401.html`, `404.html` и т.д., которые
`GlobalExceptionHandler` и `SecurityConfig` отдают браузеру. После сборки перезапустите контейнер backend.

### Тесты

```powershell
npm test
```

Это модульные тесты чистой логики (`src/lib/lib.test.js`, встроенный `node:test`):
- сборка строки фильтра в синтаксис `SmartFilterParser`;
- совпадение расчёта приоритета с `PriorityCalculator`;
- совпадение проверки пароля с `PasswordPolicy`;
- генератор временных паролей.

---

## Структура

```
frontend/
├── index.html                 точка входа Vite
├── vite.config.js             dev-прокси на backend
├── Dockerfile, docker/        сборка и nginx (статика + прокси /api)
├── docker-compose.frontend.yml  дополнение к backend/docker-compose.yml
├── public/
│   ├── favicon.svg
│   └── errors/*.html          статические страницы ошибок без JS (для CSP)
└── src/
    ├── main.jsx               монтирование React, провайдеры
    ├── App.jsx                выбор экрана по маршруту и состоянию входа
    ├── api/
    │   ├── http.js            fetch-обёртка: JWT, авто-refresh, Correlation ID, ApiError
    │   └── endpoints.js       все вызовы REST API в одном месте
    ├── auth/AuthContext.jsx   состояние входа, роли, восстановление сессии
    ├── lib/
    │   ├── filterQuery.js     фильтры → строка q для /api/reservations
    │   ├── priority.js        копия правила PriorityCalculator (подсказка в форме)
    │   ├── passwordPolicy.js  копия PasswordPolicy + генератор паролей
    │   ├── format.js          подписи enum, даты, деньги
    │   ├── router.js          hash-роутер
    │   └── lib.test.js        тесты
    ├── components/            ui.jsx (модалки, пагинация, бейджи…), Layout, формы, импорт, уведомления
    └── pages/                 экраны: заявки, карточка, клиенты, аналитика, пользователи, аудит, профиль, вход
```

---

## Как устроена авторизация

1. **Вход:** `POST /api/auth/login` с `clientType: "WEB"`. Backend возвращает access JWT (15 минут) в теле,
   а refresh-токен кладёт в cookie `petstore_refresh` с флагами HttpOnly, SameSite=Strict и path=/api/auth.
   JavaScript эту cookie не видит, поэтому её нельзя украсть через XSS.
2. **Access JWT хранится только в памяти** (переменная в `http.js`), не в localStorage.
   Каждый запрос идёт с заголовком `Authorization: Bearer …`.
3. **Обновление:** если API ответил 401, `http.js` вызывает `POST /api/auth/refresh` (браузер сам
   отправит cookie) и повторяет исходный запрос. Параллельные запросы ждут **одного общего** refresh.
   Это важно: backend ротирует refresh-токен, а повторное предъявление старого считает атакой и отзывает
   все сессии пользователя (`REFRESH_REUSE_DETECTED`).
4. **Перезагрузка страницы:** токена в памяти нет, поэтому `AuthContext` сразу делает refresh по cookie,
   и сессия восстанавливается без повторного ввода пароля.
5. **Временный пароль:** если `user.passwordChangeRequired = true`, вместо приложения показывается экран
   смены пароля (`POST /api/auth/change-initial-password`). Backend до смены пароля и сам отвечает 403
   `PASSWORD_CHANGE_REQUIRED` на любые рабочие запросы.
6. **Выход:** `POST /api/auth/logout` отзывает серверную refresh-сессию и очищает cookie.
   После смены постоянного пароля backend отзывает все сессии, и клиент отправляет на повторный вход.

**Роли** (уровни доступа из задания):

| Возможность | VIEWER (просмотр) | KEEPER (редактирование) | ADMIN (администрирование) |
|---|:-:|:-:|:-:|
| Список, карточка, аналитика, экспорт CSV | ✓ | ✓ | ✓ |
| Создание и изменение заявок, архив, массовые операции, импорт, заметки | | ✓ | ✓ |
| Изменение справочника клиентов | | | ✓ |
| Безвозвратное удаление заявки | | | ✓ |
| Пользователи, журнал аудита, Swagger | | | ✓ |

Скрытые кнопки в интерфейсе нужны только для удобства. Настоящую проверку делает сервер (`@PreAuthorize`):
если отправить запрос вручную, придёт 403.

---

## Требования КР №3 → где это в интерфейсе

| Требование | Экран / файл | Запрос |
|---|---|---|
| Вход, текущий пользователь, выход | `LoginPage`, `Layout`, `AuthContext` | `/api/auth/login`, `/me`, `/logout` |
| Refresh JWT | `api/http.js → refreshSession()` | `/api/auth/refresh` |
| Смена пароля и обязательная смена временного | `PasswordPages.jsx` | `/change-password`, `/change-initial-password` |
| Защита от перебора | сообщение на `LoginPage` (блокировка после 5 попыток делается на сервере) | — |
| Список с серверной пагинацией и ограничением размера (≤100) | `ReservationsPage`, `Pagination` | `GET /api/reservations?page&size&sort` |
| Сортировка (7 колонок) | клик по заголовку колонки | `sort=deposit,desc` |
| Свободный поиск | строка поиска (задержка 400 мс) | `q=барсик` |
| Фильтры: клиент, статус, уход, приоритет, тег, архив, задаток с `< <= = >= >` | панель «Фильтры» и переключатель «Активные / Архив / Все» | `q=клиент:CL-001 статус:created задаток>=5000` |
| Карточка по UUID | `ReservationDetailsPage` | `GET /api/reservations/{id}` |
| Создание и изменение с проверкой version (409) | `ReservationForm.jsx` | `POST`, `PUT /api/reservations/{id}` |
| Архив и восстановление | кнопки в карточке | `DELETE /{id}`, `POST /{id}/restore` |
| Окончательное удаление (только ADMIN) | «Удалить навсегда» | `DELETE /{id}/permanent` с заголовком `X-Confirm-Delete` |
| Массовые операции | чекбоксы в таблице → тёмная панель | `POST /api/reservations/bulk` |
| Заметки: история, автор и время, закрепление | правая колонка карточки | `/api/reservations/{id}/notes` |
| Импорт CSV: проверка → применение, два режима | `ImportModal.jsx` | `/import/preview`, `/import/apply` |
| Экспорт CSV с текущим фильтром | «Экспорт CSV» | `GET /api/reservations/export?q=…` |
| Справочник: список, создание, изменение, включение и отключение | `ClientsPage` | `/api/clients`, `PATCH /{id}/active` |
| Аналитика | `AnalyticsPage` | `GET /api/analytics/summary` |
| Пользователи: пагинация, создание, роли, активность, сброс пароля | `UsersPage` | `/api/admin/users` |
| Аудит: поиск, сортировка, пагинация, Correlation ID | `AuditPage` | `/api/admin/audit` |
| Единый формат ошибок | `http.js → ApiError`, подсветка полей из `validationErrors`, ID запроса во всплывающем уведомлении | — |
| Health | индикатор «API: UP» внизу меню (опрос раз в 30 секунд) | `/actuator/health` |

---

## Сценарий показа на защите (≈10 минут)

1. `start-all.ps1` → `docker ps` (три контейнера healthy) → http://localhost:8080/actuator/health.
2. Вход администратором (`admin@example.org` и временный пароль из `.env`) → экран обязательной смены пароля.
   Показать, что подсказка политики паролей реагирует при вводе.
3. **Заявки:** сортировка по задатку, переход на страницу 2, смена размера страницы.
4. **Фильтры:** статус «Создана», уход «Да», задаток `< 5000`. Под панелью видна итоговая строка `q=…`,
   которая уходит на сервер.
5. **Новая заявка:** отправить пустую форму (валидация) → заполнить → расчётный приоритет меняется
   при переключении «уход» и при изменении задатка.
6. **Конфликт версий:** открыть одну и ту же заявку в двух вкладках, сохранить в первой, затем во второй.
   Получаем 409 → «Загрузить актуальную версию».
7. **Заметки:** добавить, закрепить, изменить, удалить.
8. **Архив:** «В архив» → вкладка «Архив» → «Восстановить».
9. **Массовая операция:** выбрать несколько записей → «Сменить статус». Потом «Восстановить» на активных
   записях: в результате видны отдельно успешные операции и ошибки.
10. **CSV:** экспорт с фильтром → «Скачать шаблон» → импорт файла с ошибками → «Проверить» → «Применить».
11. **Аналитика**, **Клиенты** (отключить клиента), **Пользователи** (создать KEEPER с временным паролем).
12. Выйти, войти созданным KEEPER-ом: нет меню администрирования, `#/admin/users` показывает
    «Недостаточно прав».
13. **Журнал аудита:** найти события входа и импорта, раскрыть строку, сравнить Correlation ID.
14. **Swagger:** ссылка в меню администратора.

## Вероятные вопросы

- **Почему токен не в localStorage?** Любой скрипт на странице может прочитать localStorage. Access JWT
  живёт только в памяти, refresh лежит в HttpOnly-cookie, которую JavaScript прочитать не может.
- **Что будет, если два запроса одновременно получат 401?** Оба дождутся одного `refreshPromise`
  (см. `refreshSession()` в `http.js`). Иначе второй refresh предъявил бы уже использованный токен,
  и сервер отозвал бы все сессии.
- **Зачем `StrictMode` и глобальная переменная `bootstrap` в `AuthContext`?** В режиме разработки React
  дважды вызывает эффекты. Без защиты при загрузке страницы ушли бы два refresh-запроса.
- **Как фронтенд защищён от SQL-инъекций в фильтре?** Никак, и это не его задача: строка `q`
  разбирается на сервере (`SmartFilterParser`) в типизированный фильтр, а SQL строится через
  JPA Criteria. Фронтенд только убирает кавычки, чтобы не сломать разбор токенов.
- **Почему hash-роутинг (`#/reservations`)?** Серверу не нужен fallback на `index.html`. Одинаково
  работает при раздаче из Spring Boot и из nginx.
- **Почему без CORS?** Браузер видит фронтенд и API на одном адресе: Vite-прокси в разработке, nginx в Docker.
  Поэтому cookie с `SameSite=Strict` отправляется, а preflight-запросов нет.
- **Где проверяется version?** Форма отправляет `version`, полученную вместе с записью.
  `ReservationService.verifyVersion` сравнивает её с текущей версией в базе и при расхождении отвечает 409.
  Дополнительно поле помечено `@Version` (`AuditedVersionedEntity`), поэтому Hibernate защищает и от
  одновременных транзакций.

## Идеи для лайвкодинга (куда вносить изменения)

- **Новая колонка в таблице заявок:** `pages/ReservationsPage.jsx`, добавить `<th>` и `<td>`.
  Если по ней нужна сортировка, используйте `<SortHeader field="…">` и проверьте, что поле есть
  в белом списке `PageableFactory` на backend.
- **Новый фильтр:** добавить поле в `EMPTY_FILTER` и `buildFilterQuery` (`lib/filterQuery.js`),
  написать тест в `lib.test.js` и добавить `<select>` в панель фильтров.
- **Новый статус:** `STATUS_LABELS` в `lib/format.js` и цвет `.status-…` в `styles.css`.
- **Новое поле заявки:** `ReservationForm.jsx` (состояние, валидация, тело запроса) и `ReservationDetailsPage.jsx`.
  Backend запрещает неизвестные поля JSON (`fail-on-unknown-properties`), поэтому поле должно появиться
  и в `ReservationRequest`.
