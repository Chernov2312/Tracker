# План реализации импорта билетов

> Выполнение через `executing-plans`. Контракт описан в `docs/api.md`, требования — в `specs/001-mvp.md`.

## Общий парсер и контракт

- [x] Добавить тесты для маркеров, CRLF, пустых строк, повторов, десятичных чисел и начального минуса без пробела.
- [x] Экспортировать `parseTicketsText(rawTicketsText)` и тип `ParsedTicket` из `@tracker/shared`. Подключить общий парсер к существующей форме и проверке ввода.
- [x] Добавить `CreateExamInput`, `CreateExamResponseSchema` для `{ exam }` и `ListExamsResponseSchema` для `{ exams }` в `packages/shared`.

## API и PostgreSQL

- [x] Проверить на уровне Hono доступ по Bearer, обработку пустого ввода, лимит 16 КиБ и передачу 25 билетов в хранилище.
- [x] Добавить `TrackerStore.listExams(userId)` и `TrackerStore.createExam(userId, exam, parsedTickets)`. Список фильтрует по владельцу и сортирует по убыванию `createdAt` и `id`. Экзамен и билеты записываются одной транзакцией.
- [x] Добавить `GET /api/exams`, `POST /api/exams`, обновить OpenAPI и документацию. Для списка добавить индекс PostgreSQL `(user_id, created_at, id)` и миграцию Drizzle.
- [x] Интеграционно проверить запись 25 билетов, порядок, начальный статус, изоляцию по пользователям и откат при ошибке записи билета.

## Проверки и ревью

- [x] Прогнать `npm run typecheck`, `npm run build`, `npm test` и интеграционные тесты PostgreSQL.
- [ ] Запушить ветку и открыть PR в `main` с привязкой к `hack_tm3-26`. Назначить Владимира Булычева проверяющим.
