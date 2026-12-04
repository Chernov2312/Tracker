# Контракт API между фронтендом и бэкендом

Фронтенд обращается к относительным URL под `/api` на том же origin. Запросы с JSON отправляются с `Content-Type: application/json`. Схемы запросов, ответов и ошибок экспортируются из [`@tracker/shared`](../packages/shared/src/schemas.ts).

## Swagger UI

На запущенном сервере `/api/docs` открывает Swagger UI, а `/api/openapi.json` отдаёт спецификацию OpenAPI 3.1 действующих маршрутов.

Для вызова защищённых маршрутов выполните вход или регистрацию, скопируйте `accessToken` из ответа и вставьте его в диалог **Authorize**. Swagger UI подставляет префикс `Bearer` автоматически. Для обновления сессии и выхода браузер отправляет установленную сервером refresh-cookie.

## Реализованные маршруты

| Метод и путь | Вход | Успех | Ошибки |
| --- | --- | --- | --- |
| `GET /api/health` | — | `200` и `{"ok": true}` | — |
| `POST /api/auth/register` | `RegisterSchema`, поля `email` и `password` | `201`, `RegisterResponseSchema`, refresh-cookie | `400 INVALID_INPUT`, `409 EMAIL_ALREADY_EXISTS`, `413 INVALID_INPUT` |
| `POST /api/auth/login` | `LoginSchema`, поля `email` и `password` | `200`, `LoginResponseSchema`, refresh-cookie | `400 INVALID_INPUT`, `401 INVALID_CREDENTIALS`, `403 FORBIDDEN_ORIGIN`, `413 INVALID_INPUT` |
| `POST /api/auth/refresh` | Refresh-cookie | `200` и `RefreshResponseSchema`, новая refresh-cookie | `401 INVALID_REFRESH_TOKEN`, `403 FORBIDDEN_ORIGIN` |
| `GET /api/auth/me` | `Authorization: Bearer <accessToken>` | `200` и `MeResponseSchema` | `401 UNAUTHORIZED` |
| `POST /api/auth/logout` | Refresh-cookie, если есть | `204`, пустое тело, очистка refresh-cookie | `403 FORBIDDEN_ORIGIN` |

Регистрация и вход нормализуют email. Регистрация принимает пароль длиной от 6 до 128 символов. Вход принимает непустой пароль. Максимальный размер тела обоих запросов — 16 КиБ.

Пример тела запроса входа и регистрации.

```json
{
  "email": "student@example.com",
  "password": "example-password"
}
```

Пример успешного ответа регистрации и входа.

```json
{
  "user": {
    "id": "2e77204d-e199-423c-8974-b1bd378b0712",
    "email": "student@example.com",
    "createdAt": "2026-12-02T00:00:00.000Z"
  },
  "accessToken": "<access JWT>"
}
```

`GET /api/auth/me` возвращает объект с полем `user`. Обновление сессии возвращает `{"accessToken": "<access JWT>"}`. Прикладные ошибки из таблицы возвращают JSON с полем `code`. Например, `{"code": "INVALID_CREDENTIALS"}`.

## Маршруты интерфейса

- `/login` отправляет запрос на `POST /api/auth/login` и открывает рабочую область после `200`.
- `/register` отправляет запрос на `POST /api/auth/register` и открывает рабочую область после `201`.
- `/` показывает рабочую область после проверки сессии. При открытии страницы фронтенд вызывает `refresh`, затем `me`. При отсутствии активной сессии посетитель попадает на `/login`.

## Правила сессии

- Access JWT действует 15 минут и привязан к сессии. Клиент хранит его в памяти. `401 UNAUTHORIZED` на маршрутах с Bearer сопровождается `WWW-Authenticate`. После обновления страницы клиент получает новый access JWT через `refresh` и запрашивает пользователя через `me`.
- Refresh JWT передаётся в host-only cookie `__Host-tracker-refresh` с `HttpOnly`, `Secure`, `SameSite=Strict` и `Path=/`. Сессия действует 7 дней со входа или регистрации. Успешный `refresh` меняет JWT без продления исходного срока. Повторное предъявление предыдущего JWT отзывает сессию.
- Выход отзывает текущую сессию и очищает cookie, включая повторный вызов. Клиент обрабатывает `204` без вызова `response.json()`. Другие сессии пользователя остаются действительны.
- Вход, обновление и выход отклоняют запросы с `Sec-Fetch-Site: same-site` или `cross-site`. Ответы auth-маршрутов содержат `Cache-Control: no-store`.

## Маршруты трекера

Все маршруты трекера требуют `Authorization: Bearer <accessToken>`. Билет наследует владельца своего экзамена. Запрос без подходящей сессии возвращает `401 UNAUTHORIZED`, неверный UUID — `400 INVALID_INPUT`, чужой ресурс — `403 FORBIDDEN`, отсутствующий ресурс — `404 NOT_FOUND`. Тело ошибки имеет формат `{"code": "…"}`.

| Метод и путь | Запрос | Успех | Состояние |
| --- | --- | --- | --- |
| `GET /api/exams` | Bearer | `200`, `ListExamsResponseSchema` | `hack_tm3-26` |
| `POST /api/exams` | Bearer и `CreateExamSchema` | `201`, `CreateExamResponseSchema` | `hack_tm3-26` |
| `GET /api/exams/:id` | Bearer и UUID экзамена | `200`, `ExamDetailsResponseSchema` | `hack_tm3-18` |
| `PATCH /api/tickets/:id` | Bearer, UUID билета и `UpdateTicketStatusSchema` | `200`, `UpdateTicketStatusResponseSchema` | `hack_tm3-18` |
| `DELETE /api/exams/:id` | Bearer и UUID экзамена | `204`, пустое тело | `hack_tm3-29` |

### Список экзаменов

`GET /api/exams` возвращает `200` с телом `{"exams": [...]}` и заголовком `Cache-Control: no-store`. В списке только экзамены текущего пользователя. Сортировка по `createdAt` и затем по `id`, оба поля по убыванию. Если экзаменов нет, сервер возвращает `{"exams": []}`.

### Создание экзамена и разбор билетов

`POST /api/exams` принимает `application/json` по схеме `CreateExamSchema` из `@tracker/shared`. `title` должен быть непустым после удаления пробелов по краям. `examDate` — календарная дата в формате `YYYY-MM-DD`. `rawTicketsText` — многострочная строка. Сервер определяет владельца экзамена по Bearer-токену. Форма показывает предпросмотр локально, а сервер разбирает исходный текст при сохранении по тем же правилам.

```json
{
  "title": "Матанализ",
  "examDate": "2026-12-05",
  "rawTicketsText": "  1. Предел функции  \r\n\r\n3) Непрерывность\r\n- Интеграл Римана\r\n4."
}
```

1. Разделить текст по `LF` или `CRLF`, убрать пробельные символы по краям каждой строки и отбросить пустые строки.
2. Удалить один начальный маркер вида `N.`, `N)`, `N -`, `-` или `*`, где `N` — одна или несколько цифр. Сразу после маркера должен быть пробельный символ или конец строки. Например, `3.14 в вычислениях` и `-производная` сохраняются целиком.
3. Повторно убрать пробельные символы по краям и отбросить строки без текста. Сохранить порядок и повторяющиеся формулировки. Назначить `orderIndex` последовательно с `1`.

В примере получатся три билета с номерами `1`, `2` и `3`. Каждый получает статус `not_started`. Экзамен и билеты сохраняются в одной транзакции. Сервер отвечает `201 Created` с заголовком `Cache-Control: no-store` после успешного сохранения.

```json
{
  "exam": {
    "id": "d70d52c6-f049-4ed3-a561-1386c55046d7",
    "userId": "2e77204d-e199-423c-8974-b1bd378b0712",
    "title": "Матанализ",
    "examDate": "2026-12-05",
    "createdAt": "2026-12-04T08:00:00.000Z"
  }
}
```

Фронтенд получает сохранённые билеты и прогресс через `GET /api/exams/:id`.

| HTTP | Код в JSON | Условие |
| --- | --- | --- |
| `400` | `INVALID_INPUT` | Неверный `Content-Type`, некорректный JSON, ошибка `CreateExamSchema` или пустой список после разбора |
| `401` | `UNAUTHORIZED` | Bearer-токен отсутствует или сессия недействительна |
| `413` | `INVALID_INPUT` | Тело запроса превышает 16 КиБ |

### Чтение экзамена

`GET /api/exams/:id` возвращает `exam`, `tickets`, `progressPercent` и `daysLeft` с заголовком `Cache-Control: no-store`. Билеты идут по возрастанию `orderIndex`. `progressPercent` — доля билетов со статусом `done` в процентах, округлённая до целого через `Math.round`. Если билетов нет, прогресс равен `0`. `daysLeft` — разница между `examDate` и сегодняшней календарной датой по UTC, с минимумом `0`.

```json
{
  "exam": {
    "id": "d70d52c6-f049-4ed3-a561-1386c55046d7",
    "userId": "2e77204d-e199-423c-8974-b1bd378b0712",
    "title": "Матанализ",
    "examDate": "2026-12-05",
    "createdAt": "2026-12-02T00:00:00.000Z"
  },
  "tickets": [
    {
      "id": "0c03b005-7fd0-4643-a45d-742d617d6c0d",
      "examId": "d70d52c6-f049-4ed3-a561-1386c55046d7",
      "orderIndex": 1,
      "title": "Предел функции",
      "status": "done",
      "updatedAt": "2026-12-03T12:00:00.000Z"
    }
  ],
  "progressPercent": 100,
  "daysLeft": 2
}
```

### Удаление экзамена

`DELETE /api/exams/:id` удаляет экзамен и все его билеты. При успехе сервер возвращает `204 No Content`. Повторный запрос после удаления возвращает `404 NOT_FOUND`.

Без действующей сессии сервер возвращает `401 UNAUTHORIZED`. Для неверного UUID возвращает `400 INVALID_INPUT`, для чужого экзамена — `403 FORBIDDEN`.

### Изменение статуса билета

`PATCH /api/tickets/:id` принимает JSON с полем `status`. Допустимые значения — `not_started`, `in_progress`, `repeat`, `done`.

Пример тела запроса.

```json
{
  "status": "done"
}
```

Сервер сохраняет статус, выставляет `updatedAt` и возвращает `200` с обновлённым билетом.

Пример успешного ответа.

```json
{
  "ticket": {
    "id": "0c03b005-7fd0-4643-a45d-742d617d6c0d",
    "examId": "d70d52c6-f049-4ed3-a561-1386c55046d7",
    "orderIndex": 1,
    "title": "Предел функции",
    "status": "done",
    "updatedAt": "2026-12-03T12:00:00.000Z"
  }
}
```

Для получения пересчитанного прогресса клиент повторяет `GET /api/exams/:id`.

Неверный `Content-Type`, некорректный JSON и недопустимый статус возвращают `400 INVALID_INPUT`. Тело больше 16 КиБ возвращает `413 INVALID_INPUT`.

Общее правило для новых обработчиков. Используем `200` для чтения и изменения с результатом, `201` при создании ресурса, `204` при успешном удалении или действии без тела, `400` для невалидного запроса, `401` для отсутствующих или недействительных учётных данных, `403` при запрете доступа, `404` для отсутствующего ресурса, `409` при конфликте состояния и `413` при превышении лимита тела. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes)
