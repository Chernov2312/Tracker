# Каркас TS-монолита Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` (`.agents/skills/executing-plans/SKILL.md`) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Поднять рабочий TypeScript-монолит (`packages/shared`, `apps/api`, `apps/web`) с едиными Zod-контрактами, базовой схемой SQLite/Drizzle, эндпоинтом `GET /api/health` и Docker Compose.

**Architecture:** Единый `npm workspaces` монолит: `packages/shared` экспортирует Zod-схемы и DTO-типы, `apps/api` поднимает Hono-сервер и подключение к SQLite через Drizzle ORM, `apps/web` запускает React + Vite + Tailwind CSS v4 + TanStack Query с проксированием `/api` на бэкенд.

**Tech Stack:** TypeScript, npm workspaces, Zod, Hono, Drizzle ORM, SQLite (`better-sqlite3`), React, Vite, Tailwind CSS v4, TanStack Query, Vitest, Docker Compose.

**Spec:** [specs/001-mvp.md](file:///home/lapcevichme/hackathons/hack_tm3-team3/specs/001-mvp.md)

## Global Constraints

- Язык: строго TypeScript во всех пакетах (и бэкенд, и фронтенд).
- Менеджер пакетов: `npm` (workspaces).
- Тесты: `vitest` во всех пакетах, запускаются из корня через `npm test`.
- Единый контракт: общие Zod-схемы и типы запросов/ответов живут только в `packages/shared` без дублирования в `apps/api` и `apps/web`.
- Out of Scope Спринта 1: без RAG по конспектам/PDF, без мобильного приложения, без AI-фич и вузовских интеграций.
- Git-регламент: не коммитить напрямую в `main`; формат коммитов `hack_tm3-3: <type>: <short English description>` (Conventional Commits).

## Review Focus

- Несовпадение настроек `tsconfig`/экспортов между `packages/shared`, `apps/api` и `apps/web` ломает сборку при импорте `@tracker/shared` → проверяется `npm run build` во всех workspaces.
- Невалидные данные проходят через общие Zod-схемы (пустой `title`, неверный формат `examDate`, неизвестный `status`) → проверяется unit-тестами схем в `packages/shared`.
- Отсутствие директории под файл SQLite или падение при повторном применении схемы БД → проверяется тестом инициализации БД в `apps/api`.
- Несоответствие пути или ответа `/api/health` ожиданиям прокси и smoke-проверки → проверяется тестом `app.request('/api/health')` (`200`, `{ ok: true }`).
- Корневой `npm test` пропускает тесты в одном из workspaces → проверяется явным запуском `npm test` из корня после всех задач.

---

## File Structure

- `package.json` — корневые скрипты (`dev`, `build`, `test`, `typecheck`) и конфигурация `workspaces: ["apps/*", "packages/*"]`.
- `tsconfig.base.json` — общие строгие настройки TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`).
- `.gitignore` — исключения для `node_modules`, `dist`, `.env`, локальной БД `*.sqlite*`.
- `.env.example` — шаблон переменных окружения (`PORT`, `DATABASE_URL`, `VITE_API_URL`).
- `packages/shared/package.json` — пакет `@tracker/shared`, зависимости `zod`, `vitest`.
- `packages/shared/tsconfig.json` — наследование `tsconfig.base.json`, сборка деклараций `.d.ts`.
- `packages/shared/src/schemas.ts` — статусы билетов, Zod-схемы и DTO-типы.
- `packages/shared/src/index.ts` — реэкспорт всех схем и типов.
- `packages/shared/src/schemas.test.ts` — unit-тесты валидации схем.
- `apps/api/package.json` — пакет `@tracker/api`, зависимости `hono`, `@hono/node-server`, `drizzle-orm`, `better-sqlite3`, `@tracker/shared`, `vitest`.
- `apps/api/tsconfig.json` — конфигурация TS для Node.js.
- `apps/api/drizzle.config.ts` — конфигурация Drizzle Kit для SQLite.
- `apps/api/src/db/schema.ts` — таблицы `users`, `exams`, `tickets` по `specs/001-mvp.md`.
- `apps/api/src/db/index.ts` — создание подключения SQLite + Drizzle-инстанс.
- `apps/api/src/app.ts` — фабрика `createApp()` с маршрутом `GET /api/health`.
- `apps/api/src/index.ts` — точка входа Node-сервера.
- `apps/api/src/app.test.ts` — unit-тест `GET /api/health` и подключения БД.
- `apps/web/package.json` — пакет `@tracker/web`, зависимости `react`, `react-dom`, `@tanstack/react-query`, `lucide-react`, `@tracker/shared`, `vite`, `tailwindcss`, `vitest`.
- `apps/web/tsconfig.json` — конфигурация TS для React/DOM.
- `apps/web/vite.config.ts` — Vite + Tailwind v4 плагин + прокси `/api` → `http://localhost:3001`.
- `apps/web/index.html` — корневая HTML-страница.
- `apps/web/src/index.css` — импорт Tailwind CSS v4.
- `apps/web/src/main.tsx` — монтирование React с `QueryClientProvider`.
- `apps/web/src/App.tsx` — минимальная заглушка UI, проверяющая тип `TicketStatus` из `@tracker/shared`.
- `docker-compose.yml` — сервисы `api` и `web` с volume для SQLite.

---

### Task 1: Корневой монолит и базовая конфигурация TypeScript

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `.env.example`

**Interfaces:**
- Consumes: нет.
- Produces: корневые npm-скрипты `dev`, `build`, `test`, `typecheck` и базовый `tsconfig.base.json` для всех workspaces.

- [ ] **Step 1: Создать `package.json` в корне**
  Указать `"private": true`, `"workspaces": ["apps/*", "packages/*"]` и скрипты:
  - `dev`: параллельный запуск `@tracker/api` и `@tracker/web`
  - `build`: `npm run build --workspaces --if-present`
  - `test`: `npm run test --workspaces --if-present`
  - `typecheck`: `npm run typecheck --workspaces --if-present`

- [ ] **Step 2: Создать `tsconfig.base.json`, `.gitignore`, `.env.example`**
  В `tsconfig.base.json` включить `strict: true`, `noUncheckedIndexedAccess: true`, `moduleResolution: "bundler"`, `skipLibCheck: true`.
  В `.env.example` указать `PORT=3001` и `DATABASE_URL=./data/tracker.sqlite`.

- [ ] **Step 3: Проверить валидность корневого `package.json`**
  Run: `npm run --silent`
  Expected: список скриптов (`dev`, `build`, `test`, `typecheck`) выводится без ошибок парсинга.

---

### Task 2: Общие контракты в `packages/shared`

**Files:**
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/schemas.ts`
- Create: `packages/shared/src/index.ts`
- Test: `packages/shared/src/schemas.test.ts`

**Interfaces:**
- Consumes: `tsconfig.base.json` (из Task 1).
- Produces: пакет `@tracker/shared` с экспортами:
  - `TICKET_STATUSES = ['not_started', 'in_progress', 'repeat', 'done'] as const`
  - `TicketStatusSchema`, `type TicketStatus`
  - `RegisterSchema`, `LoginSchema` (`{ email: string, password: string }`)
  - `CreateExamSchema` (`{ title: string, examDate: string (YYYY-MM-DD), rawTicketsText: string }`)
  - `UpdateTicketStatusSchema` (`{ status: TicketStatus }`)
  - `type UserDto`, `type ExamDto`, `type TicketDto`

- [ ] **Step 1: Настроить `packages/shared/package.json` и `tsconfig.json`**
  Настроить экспорт `./src/index.ts` (или `dist/index.js` + `types`) и скрипты `build` (`tsc`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`).

- [ ] **Step 2: Написать падающий тест `packages/shared/src/schemas.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  CreateExamSchema,
  LoginSchema,
  RegisterSchema,
  UpdateTicketStatusSchema,
} from './index.js';

describe('shared schemas', () => {
  it('validates register and login payloads', () => {
    expect(RegisterSchema.safeParse({ email: 'a@b.ru', password: 'secret' }).success).toBe(true);
    expect(RegisterSchema.safeParse({ email: 'bad-email', password: '123' }).success).toBe(false);
    expect(LoginSchema.safeParse({ email: 'a@b.ru', password: '' }).success).toBe(false);
  });

  it('validates CreateExamSchema date format YYYY-MM-DD and non-empty title', () => {
    expect(
      CreateExamSchema.safeParse({
        title: 'Матанализ',
        examDate: '2026-01-15',
        rawTicketsText: '1. Пределы',
      }).success,
    ).toBe(true);
    expect(
      CreateExamSchema.safeParse({ title: '', examDate: '15.01.2026', rawTicketsText: '' }).success,
    ).toBe(false);
  });

  it('validates UpdateTicketStatusSchema against spec statuses', () => {
    expect(UpdateTicketStatusSchema.safeParse({ status: 'done' }).success).toBe(true);
    expect(UpdateTicketStatusSchema.safeParse({ status: 'unknown' }).success).toBe(false);
  });
});
```

- [ ] **Step 3: Запустить тест и убедиться, что он падает**
  Run: `npm test --workspace=@tracker/shared`
  Expected: FAIL (`Cannot find module './index.js'`).

- [ ] **Step 4: Реализовать `packages/shared/src/schemas.ts` и `packages/shared/src/index.ts`**
  Определить `TICKET_STATUSES`, схемы `TicketStatusSchema`, `RegisterSchema` (валидный email, пароль минимум 6 символов), `LoginSchema` (непустые email и password), `CreateExamSchema` (`title.trim().min(1)`, `examDate` по regex `/^\d{4}-\d{2}-\d{2}$/`, `rawTicketsText: z.string()`), `UpdateTicketStatusSchema`, а также типы `UserDto`, `ExamDto`, `TicketDto` по `specs/001-mvp.md`.

- [ ] **Step 5: Проверить тесты и сборку `packages/shared`**
  Run: `npm test --workspace=@tracker/shared && npm run build --workspace=@tracker/shared`
  Expected: PASS (3 tests), `tsc` завершается с кодом 0.

---

### Task 3: Каркас бэкенда `apps/api` (Hono + Drizzle/SQLite + `/api/health`)

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/drizzle.config.ts`
- Create: `apps/api/src/db/schema.ts`
- Create: `apps/api/src/db/index.ts`
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/index.ts`
- Test: `apps/api/src/app.test.ts`

**Interfaces:**
- Consumes: `@tracker/shared` (`TICKET_STATUSES`).
- Produces:
  - `createApp(): Hono` в `apps/api/src/app.ts`
  - `createDb(dbPath?: string)` в `apps/api/src/db/index.ts`
  - Drizzle-таблицы `users`, `exams`, `tickets` в `apps/api/src/db/schema.ts`
  - HTTP-маршрут `GET /api/health` → `200 { ok: true }`

- [ ] **Step 1: Настроить `apps/api/package.json`, `tsconfig.json`, `drizzle.config.ts`**
  Подключить зависимости `hono`, `@hono/node-server`, `drizzle-orm`, `better-sqlite3`, `@tracker/shared` и dev-зависимости `drizzle-kit`, `tsx`, `vitest`, `@types/better-sqlite3`. Добавить скрипты `dev`, `build`, `typecheck`, `test`, `db:push`.

- [ ] **Step 2: Написать падающий тест `apps/api/src/app.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

describe('GET /api/health', () => {
  it('returns { ok: true } with status 200', async () => {
    const app = createApp();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
```

- [ ] **Step 3: Запустить тест и убедиться, что он падает**
  Run: `npm test --workspace=@tracker/api`
  Expected: FAIL (`Cannot find module './app.js'`).

- [ ] **Step 4: Реализовать `src/db/schema.ts` и `src/db/index.ts`**
  Описать таблицы SQLite в `schema.ts`:
  - `users`: `id` (text PK), `email` (text unique notNull), `passwordHash` (text notNull), `createdAt` (integer/timestamp notNull)
  - `exams`: `id` (text PK), `userId` (text FK → `users.id` onDelete cascade), `title` (text notNull), `examDate` (text notNull), `createdAt` (integer/timestamp notNull)
  - `tickets`: `id` (text PK), `examId` (text FK → `exams.id` onDelete cascade), `orderIndex` (integer notNull), `title` (text notNull), `status` (text enum `TICKET_STATUSES`, default `'not_started'`), `updatedAt` (integer/timestamp notNull)
  В `src/db/index.ts` гарантировать создание родительской директории через `fs.mkdirSync(path.dirname(dbPath), { recursive: true })` перед открытием `better-sqlite3` (если `dbPath !== ':memory:'`).

- [ ] **Step 5: Реализовать `src/app.ts` и `src/index.ts`**
  В `createApp()` зарегистрировать `GET /api/health`, возвращающий `c.json({ ok: true })`. В `src/index.ts` запустить `@hono/node-server` на `Number(process.env.PORT ?? 3001)`.

- [ ] **Step 6: Проверить тесты и сборку `apps/api`**
  Run: `npm test --workspace=@tracker/api && npm run build --workspace=@tracker/api`
  Expected: PASS, `tsc` завершается с кодом 0.

---

### Task 4: Каркас фронтенда `apps/web` (React + Vite + Tailwind v4 + TanStack Query)

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/index.html`
- Create: `apps/web/src/index.css`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/App.tsx`
- Test: `apps/web/src/App.test.tsx`

**Interfaces:**
- Consumes: `@tracker/shared` (`TicketStatus`, `TICKET_STATUSES`), прокси на `http://localhost:3001` для `/api`.
- Produces: работающее Vite/React-приложение и настроенный `QueryClientProvider`.

- [ ] **Step 1: Настроить `apps/web/package.json`, `tsconfig.json` и `vite.config.ts`**
  Подключить `react`, `react-dom`, `@tanstack/react-query`, `lucide-react`, `@tracker/shared` и dev-зависимости `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `vitest`.
  В `vite.config.ts` настроить `server.proxy['/api'] = 'http://localhost:3001'` (с поддержкой `process.env.VITE_API_TARGET` для Docker).

- [ ] **Step 2: Написать тест `apps/web/src/App.test.tsx`**
  Проверить импорт `TICKET_STATUSES` из `@tracker/shared` и корректный рендер/логику без падений (используя `vitest` + `react-dom/server` `renderToStaticMarkup`, чтобы не тащить тяжёлые зависимости в каркас).

- [ ] **Step 3: Запустить тест и убедиться, что он падает**
  Run: `npm test --workspace=@tracker/web`
  Expected: FAIL (`Cannot find module './App.js'`).

- [ ] **Step 4: Реализовать `index.html`, `src/index.css`, `src/main.tsx`, `src/App.tsx`**
  В `src/index.css` подключить `@import "tailwindcss";`.
  В `src/main.tsx` обернуть `<App />` в `<QueryClientProvider client={queryClient}>`.
  В `src/App.tsx` вывести минимальную стартовую страницу-заглушку трекера (используя типы из `@tracker/shared`).

- [ ] **Step 5: Проверить тесты и сборку `apps/web`**
  Run: `npm test --workspace=@tracker/web && npm run build --workspace=@tracker/web`
  Expected: PASS, `vite build` и `tsc --noEmit` завершаются с кодом 0.

---

### Task 5: Docker Compose и сквозная проверка всего монолита

**Files:**
- Create: `docker-compose.yml`

**Interfaces:**
- Consumes: `apps/api` (порт `3001`, SQLite в `/app/data/tracker.sqlite`), `apps/web` (порт `5173`).
- Produces: локальный запуск контейнеров одной командой `docker compose up`.

- [ ] **Step 1: Создать `docker-compose.yml`**
  Описать сервисы `api` (Node 22, volume `sqlite_data:/app/data`, `DATABASE_URL=/app/data/tracker.sqlite`, порт `3001:3001`) и `web` (порт `5173:5173`, `VITE_API_TARGET=http://api:3001`, `depends_on: [api]`).

- [ ] **Step 2: Установить зависимости и прогнать полную проверку из корня**
  Run: `npm install && npm run typecheck && npm run build && npm test`
  Expected: все workspaces компилируются и проходят тесты без ошибок.

- [ ] **Step 3: Проверить dev-запуск и `GET /api/health`**
  Run: запустить `npm run dev`, дождаться старта и выполнить `curl -fsS http://localhost:3001/api/health` (и проверить отдачу через Vite-прокси `curl -fsS http://localhost:5173/api/health`).
  Expected: оба запроса возвращают `{"ok":true}`.

- [ ] **Step 4: Зафиксировать изменения в ветке задачи**
  Run: `git status` и коммит в ветку `hack_tm3-3-mvp-setup` с сообщением `hack_tm3-3: feat: scaffold TS monorepo and Docker Compose`.
