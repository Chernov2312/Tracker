# Контент билетов и учёт AI

> Выполнять последовательно через executing-plans.

**Цель.** Подготовить PostgreSQL и общие контракты для редактирования билетов и AI. Обновить адрес HTTP-входа Nginx для выкладки.

**Подход.** Расширить таблицу билетов аддитивной миграцией и хранить обращения к AI в отдельной таблице. Для новых маршрутов расширить текущие схемы в `@tracker/shared`, а для действующих маршрутов выбирать прежний набор полей билета.

**Спецификации.** [Спринт 2, разделы 1, 3 и 4](../specs/003-sprint2.md), [MVP](../specs/001-mvp.md) и [деплой](../specs/002-deploy-scaffold.md).

## Контракты в shared

- [x] В `packages/shared/src/schemas.test.ts` проверить UUID, длины вопроса 1–500 и ответа 0–2000, до 30 пунктов и до 20 000 символов заметок. Проверить частичные обновления, пустые запросы, совместимость обновления статуса, ответы редактирования и параметры AI.
- [x] В `packages/shared/src/schemas.ts` добавить `SelfCheckItemSchema`, `UpdateExamSchema`, `AppendTicketsSchema`, `TicketDetailsSchema`, `UpdateTicketSchema` и их схемы ответов. Добавить `AiStatusResponseSchema`, `AiNotesRequestSchema`, `AiTicketResponseSchema`, `AiErrorSchema` и общий перечень `AI_USAGE_KINDS`. Сохранить форму `{ ticket }` для PATCH и применять `replace` по умолчанию для AI-заметок.
- [x] Выполнить `npm test -w @tracker/shared`.

## PostgreSQL

- [x] В `apps/api/src/db/schema.ts` добавить `tickets.notes`, `tickets.selfCheckItems` и `aiUsage`, используя `SelfCheckItem` и `AI_USAGE_KINDS` из shared. Установить пустые значения по умолчанию для контента и индекс `(user_id, created_at)` для обращений. Сгенерировать миграцию через `npm run db:generate -w @tracker/api -- --name=ticket_content_ai_usage`.
- [x] В `apps/api/src/tracker/postgresStore.ts` выбирать прежние поля билета в списке и при изменении статуса.
- [x] В `apps/api/src/db/postgres.integration.test.ts` проверить чистую миграцию, апгрейд с существующим билетом, пустые значения по умолчанию, ограничения AI-таблицы и каскадное удаление. Выполнить `npm run test:integration`.

## Nginx и выпуск

- [x] В `docker-compose.deploy.yml` указать `127.0.0.1:81:80`. Обновить адрес в `README.md` и `specs/002-deploy-scaffold.md`.
- [x] Проверить итоговый Compose с HTTPS, выполнить `npm run build`, `npm test` и `npm run lint`.
