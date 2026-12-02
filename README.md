# Трекер подготовки к сессии (Команда 3)

## Запуск через Docker Compose

Скопируйте `.env.example` в `.env`. Выполните команду дважды, чтобы получить разные ключи для `JWT_ACCESS_SECRET` и `JWT_REFRESH_SECRET`.

```sh
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

После заполнения `.env` можно запустить Compose.

```sh
docker compose up --build
```

Стартовая страница доступна на <http://localhost:5173>. API отвечает на <http://localhost:3001/api/health>. Данные PostgreSQL хранятся в томе `postgres_data`. API применяет миграции из `apps/api/drizzle` перед стартом HTTP-сервера.

Отправляйте запросы регистрации и обновления токена из браузера через origin приложения. Для локальной разработки используйте `http://localhost:5173`. При развёртывании используйте HTTPS, чтобы браузер принимал refresh-cookie с `Secure`.

## Локальная разработка

Потребуются Node.js 22.12 или новее, npm, PostgreSQL и ключи JWT в корневом `.env`. Для запуска базы через Docker используйте `docker compose up -d --wait db`. При использовании собственной базы укажите её адрес в `DATABASE_URL`.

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

Тесты схемы поднимают временный PostgreSQL 17 через Testcontainers, применяют миграции Drizzle и удаляют контейнер после прогона.

Чтобы этой же командой запустить и интеграционные тесты регистрации и обновления JWT, задайте `TEST_DATABASE_URL` с адресом отдельной тестовой PostgreSQL. Эти тесты применяют миграции и удаляют свои записи после выполнения.
