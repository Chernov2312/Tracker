# Контракт API между фронтендом и бэкендом

Фронтенд обращается к относительным URL под `/api` на том же origin. Запросы с JSON отправляются с `Content-Type: application/json`. Схемы запросов, ответов и ошибок экспортируются из [`@tracker/shared`](../packages/shared/src/schemas.ts).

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

## Маршруты трекера в спецификации MVP

Защита Bearer уже подключена. Чтение и запись данных трекера реализуются в отдельных задачах. Контракты этих операций развиваются в [спецификации MVP](../specs/001-mvp.md).

| Метод и путь | Запрос | Планируемый успех |
| --- | --- | --- |
| `GET /api/exams` | Bearer | `200`, список экзаменов текущего пользователя |
| `POST /api/exams` | Bearer и `CreateExamSchema` | `201`, созданный экзамен |
| `GET /api/exams/:id` | Bearer и UUID экзамена | `200`, экзамен, билеты и прогресс |
| `PATCH /api/tickets/:id` | Bearer, UUID билета и `UpdateTicketStatusSchema` | `200`, обновлённый билет |

Защита возвращает `401 UNAUTHORIZED` без подходящей сессии, `400 INVALID_INPUT` для неверного UUID, `403 FORBIDDEN` для чужого ресурса и `404 NOT_FOUND` для отсутствующего. Билет наследует владельца своего экзамена.

Общее правило для новых обработчиков. Используем `200` для чтения и изменения с результатом, `201` при создании ресурса, `204` при успешном удалении или действии без тела, `400` для невалидного запроса, `401` для отсутствующих или недействительных учётных данных, `403` при запрете доступа, `404` для отсутствующего ресурса, `409` при конфликте состояния и `413` при превышении лимита тела. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes)
