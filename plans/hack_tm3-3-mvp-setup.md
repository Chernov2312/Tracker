# Каркас монолита `hack_tm3-3`

> Выполнять последовательно по `executing-plans`.

**Цель.** Запустить каркас одной командой. `GET /api/health` возвращает HTTP 200 и `{ "ok": true }`, браузер открывает стартовую страницу.

**Архитектура.** `packages/shared` экспортирует Zod-контракты для Hono API и React-приложения. Vite проксирует `/api`. API применяет миграции Drizzle до запуска HTTP-сервера. Docker Compose запускает API, Vite и PostgreSQL с постоянным томом.

**Стек.** Node.js 22.12+, npm workspaces, TypeScript, PostgreSQL, Drizzle, React, Tailwind CSS v4, TanStack Query, Vitest.

**Спецификация и оформление.** [MVP](../specs/001-mvp.md) и [DESIGN.md](../DESIGN.md). В этой задаче реализуются каркас, модели данных и маршрут проверки работоспособности.

## Шаги и проверки

- [x] Настроить строгий TypeScript и команды `dev`, `build`, `typecheck`, `test` для трёх workspaces. Добавить `.env.example`, локальный `.env` и исключения для артефактов TypeScript и тестов. `git check-ignore .env` подтверждает исключение локальной конфигурации.
- [x] Добавить схемы запросов, DTO, статусы билетов и `HealthResponseSchema` в `packages/shared/src/schemas.ts`. `npm test -w @tracker/shared` проверяет входные данные, даты и статусы.
- [x] Добавить `createApp()` и `GET /api/health` в `apps/api/src/app.ts`, PostgreSQL-таблицы `users`, `exams`, `tickets` в `apps/api/src/db/schema.ts` и первую миграцию. `npm test -w @tracker/api` проверяет статус и тело HTTP-ответа.
- [x] Добавить стартовую страницу в `apps/web/src/App.tsx` и настроить прокси в `apps/web/vite.config.ts`. `npm test -w @tracker/web` проверяет заголовок, статус и ссылку для перехода к основному содержимому.
- [x] Добавить `Dockerfile` и `docker-compose.yml` с проверками готовности API и БД, описать запуск в `README.md`.
- [x] Проверить `npm ci`, `npm run typecheck`, `npm run build`, `npm test`. На работающем PostgreSQL проверить создание таблиц и повторный запуск API. Проверить прямой запрос к `/api/health`, запрос через Vite и стартовую страницу в браузере.
