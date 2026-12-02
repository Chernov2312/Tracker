# Трекер подготовки к сессии (Команда 3)

## Запуск через Docker Compose

Скопируйте `.env.example` в `.env` и запустите:

```sh
docker compose up --build
```

Стартовая страница доступна на <http://localhost:5173>. API отвечает на <http://localhost:3001/api/health>. Данные PostgreSQL хранятся в томе `postgres_data`. API применяет миграции из `apps/api/drizzle` перед стартом HTTP-сервера.

## Локальная разработка

Потребуются Node.js 22.12 или новее, npm и PostgreSQL. Для запуска базы через Docker используйте `docker compose up -d --wait db`. При использовании собственной базы укажите её адрес в `DATABASE_URL` в корневом `.env`.

```sh
npm ci
npm run dev
```

Vite проксирует `/api` на API. При изменении `PORT` перезапустите оба процесса. Если меняете параметры PostgreSQL, обновите `DATABASE_URL` для локального запуска. Используйте пароль из букв, цифр, дефисов и подчёркиваний для подстановки в адрес подключения Compose.

Сгенерировать миграцию после изменений схемы:

```sh
npm run build -w @tracker/shared
npm run db:generate -w @tracker/api
```

Проверки из корня:

```sh
npm run typecheck
npm run build
npm test
```

Для интеграционных тестов запустите Docker с поддержкой Linux-контейнеров:

```sh
npm run test:integration
```

Набор поднимает временный PostgreSQL 17 через Testcontainers, применяет миграции Drizzle и удаляет контейнер после прогона. Адрес тестовой БД определяется автоматически.
