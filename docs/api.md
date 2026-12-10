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

Маршруты трекера требуют `Authorization: Bearer <accessToken>`, кроме публичного `GET /api/share/:token`. Билет наследует владельца своего экзамена. Запрос без подходящей сессии возвращает `401 UNAUTHORIZED`, неверный UUID — `400 INVALID_INPUT`, чужой ресурс — `403 FORBIDDEN`, отсутствующий ресурс — `404 NOT_FOUND`. Тело ошибки имеет формат `{"code": "…"}`.

| Метод и путь | Запрос | Успех | Состояние |
| --- | --- | --- | --- |
| `GET /api/exams` | Bearer | `200`, `ListExamsResponseSchema` | `hack_tm3-26` |
| `POST /api/exams` | Bearer и `CreateExamSchema` | `201`, `CreateExamResponseSchema` | `hack_tm3-26` |
| `GET /api/exams/:id` | Bearer и UUID экзамена | `200`, `ExamDetailsResponseSchema` | `hack_tm3-18` |
| `PATCH /api/exams/:id` | Bearer, UUID экзамена и `UpdateExamSchema` | `200`, `UpdateExamResponseSchema` | `hack_tm3-36` |
| `DELETE /api/exams/:id` | Bearer и UUID экзамена | `204`, пустое тело | `hack_tm3-29` |
| `POST /api/exams/:id/share` | Bearer и UUID экзамена | `200`, `{ shareToken }` | `hack_tm3-40` |
| `DELETE /api/exams/:id/share` | Bearer и UUID экзамена | `204`, пустое тело | `hack_tm3-40` |
| `GET /api/share/:token` | Токен в пути, без Bearer | `200`, предмет, дата и билеты без статусов | `hack_tm3-40` |
| `POST /api/share/:token/copy` | Bearer и токен в пути | `201`, `{ examId }` | `hack_tm3-41` |
| `POST /api/exams/:id/tickets` | Bearer, UUID экзамена и `AppendTicketsSchema` | `201`, `AppendTicketsResponseSchema` | `hack_tm3-36` |
| `GET /api/tickets/:id` | Bearer и UUID билета | `200`, `TicketDetailsSchema` | `hack_tm3-36` |
| `PATCH /api/tickets/:id` | Bearer, UUID билета и `UpdateTicketSchema` | `200`, `UpdateTicketStatusResponseSchema` или `UpdateTicketResponseSchema` | `hack_tm3-36` |
| `DELETE /api/tickets/:id` | Bearer и UUID билета | `204`, пустое тело | `hack_tm3-36` |

### Список экзаменов

`GET /api/exams` возвращает `200` с телом `{"exams": [...]}` и заголовком `Cache-Control: no-store`. В списке только экзамены текущего пользователя. Сортировка по `createdAt` и затем по `id`, оба поля по убыванию. Если экзаменов нет, сервер возвращает `{"exams": []}`.

### Создание экзамена и разбор билетов

`POST /api/exams` принимает `application/json` по схеме `CreateExamSchema` из `@tracker/shared`. Сервер определяет владельца по Bearer-токену.

| Поле | Формат |
| --- | --- |
| `title` | Строка. Сервер убирает пробельные символы по краям. Результат должен быть непустым. |
| `examDate` | Календарная дата в формате `YYYY-MM-DD`. |
| `rawTicketsText` | Исходный текст списка. В одной строке размещается один билет. |

`title` и `rawTicketsText` не допускают символ `U+0000`. Форма и сервер применяют общие [правила разбора списка билетов](../specs/001-mvp.md#правила-парсера-списка-билетов).

```json
{
  "title": "Матанализ",
  "examDate": "2026-12-05",
  "rawTicketsText": "  1. Предел функции  \r\n\r\n3) Непрерывность\r\n- Интеграл Римана\r\n4."
}
```

В примере сохраняются «Предел функции», «Непрерывность» и «Интеграл Римана» с `orderIndex` от `1` до `3` и статусом `not_started`. Сервер отвечает `201 Created` с заголовком `Cache-Control: no-store` после завершения транзакции.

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

`GET /api/exams/:id` возвращает `exam`, `tickets`, `progressPercent` и `daysLeft` с заголовком `Cache-Control: no-store`. У `exam` есть `shareToken`: токен публичной ссылки или `null`, если ссылка выключена. Билеты идут по возрастанию `orderIndex`. `progressPercent` — доля билетов со статусом `done` в процентах, округлённая до целого через `Math.round`. Если билетов нет, прогресс равен `0`. `daysLeft` — разница между `examDate` и сегодняшней календарной датой по UTC, с минимумом `0`.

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

### Редактирование экзамена и дозагрузка билетов

`PATCH /api/exams/:id` принимает `title`, `examDate` или оба поля. Правила валидации те же, что при создании экзамена. В ответе `200` сервер возвращает обновлённый экзамен с `shareToken` и `isShared`.

`POST /api/exams/:id/tickets` принимает `{ "rawTicketsText": "…" }`. Сервер использует тот же парсер, что и при создании экзамена. Нумерация начинается с текущего максимума плюс один. Новые билеты получают `not_started`, `notes: ""` и `selfCheckItems: []`. Ответ `201` содержит `{ "tickets": [...] }` в порядке добавления. Пустой результат разбора возвращает `400 INVALID_INPUT`.

Оба маршрута принимают `application/json` с телом до 16 КиБ.

### Удаление экзамена и билета

`DELETE /api/exams/:id` удаляет экзамен и все его билеты. При успехе сервер возвращает `204 No Content`. Повторный запрос после удаления возвращает `404 NOT_FOUND`.

`DELETE /api/tickets/:id` удаляет один билет и перенумеровывает оставшиеся билеты экзамена с единицы в той же транзакции. При успехе сервер возвращает `204 No Content`.

### Чтение и редактирование билета

`GET /api/tickets/:id` возвращает полную карточку билета, включая `notes` и `selfCheckItems`.

`PATCH /api/tickets/:id` принимает одно или несколько полей из `status`, `title`, `notes` и `selfCheckItems`. Статус принимает `not_started`, `in_progress`, `repeat` или `done`. Заметки хранят до 20 000 символов Markdown. В билете может быть до 30 пунктов самопроверки, каждый с UUID, вопросом длиной 1–500 и ответом длиной до 2 000 символов. Пустая строка очищает заметки, пустой массив очищает пункты самопроверки.

При редактировании контента ответ `200` содержит полную карточку в поле `ticket`. При передаче только статуса сервер возвращает краткий билет в форме Спринта 1.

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

Неверный `Content-Type`, некорректный JSON и недопустимые поля возвращают `400 INVALID_INPUT`. При обновлении только статуса лимит тела составляет 16 КиБ. При редактировании контента лимит составляет 1 МиБ. Превышение лимита возвращает `413 INVALID_INPUT`.

## AI-помощник

| Метод и путь | Запрос | Успех |
| --- | --- | --- |
| `GET /api/ai/status` | Bearer | `200`, `AiStatusResponseSchema` |
| `POST /api/tickets/:id/ai/notes` | Bearer, UUID билета и опциональный `AiNotesRequestSchema` | `200`, `AiTicketResponseSchema` |
| `POST /api/tickets/:id/ai/questions` | Bearer и UUID билета | `200`, `AiTicketResponseSchema` |

Статус содержит `enabled`, `provider`, `dailyLimit` и `remainingToday`. Успешная генерация возвращает `{ ticket, remainingToday }`. Генерация разрешена владельцу билета и использует названия экзамена и билета.

Запрос шпаргалки принимает до 16 КиБ JSON. Режим `replace` используется по умолчанию, `append` дописывает Markdown к текущим заметкам. Предел заметок составляет 20 000 символов. Запрос вопросов добавляет 3–5 новых пар вопрос–ответ с UUID, пока в билете есть место. Всего в билете может быть до 30 пунктов самопроверки. При превышении этих ограничений API возвращает `400 INVALID_INPUT`.

Шпаргалки и вопросы расходуют один общий лимит на пользователя за календарный день UTC. Слот резервируется перед генерацией и расходуется даже при ошибке провайдера.

| HTTP | Код | Условие |
| --- | --- | --- |
| `429` | `AI_RATE_LIMITED` | Дневной лимит исчерпан |
| `502` | `AI_UPSTREAM_ERROR` | Ошибка провайдера, таймаут или неверный ответ |
| `503` | `AI_DISABLED` | Провайдер отключён или для OpenRouter отсутствует ключ |

Общее правило для новых обработчиков. Используем `200` для чтения и изменения с результатом, `201` при создании ресурса, `204` при успешном удалении или действии без тела, `400` для невалидного запроса, `401` для отсутствующих или недействительных учётных данных, `403` при запрете доступа, `404` для отсутствующего ресурса, `409` при конфликте состояния и `413` при превышении лимита тела. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes)
