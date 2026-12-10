# Трекер подготовки к сессии (Команда 3)

[Контракт API для фронтенда и бэкенда](docs/api.md)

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

Отправляйте запросы авторизации из браузера через origin приложения. Для локальной разработки используйте `http://localhost:5173`. При развёртывании используйте HTTPS, чтобы браузер принимал refresh-cookie с `Secure`.

## Заготовка деплоя через Nginx

Используйте Docker Compose v2 с BuildKit. Сервис `web` берёт сборку фронтенда из образа приложения через `additional_contexts`.

В корневом `.env` задайте `POSTGRES_PASSWORD` и сгенерируйте два разных JWT-ключа командой из раздела выше. Для пароля PostgreSQL используйте буквы, цифры, дефисы и подчёркивания, чтобы его можно было подставить в `DATABASE_URL`.

```sh
docker compose -f docker-compose.deploy.yml up -d --build --wait
```

Отдельное имя проекта `tracker-deploy` изолирует контейнеры и том PostgreSQL от локального Compose. На <http://127.0.0.1:81> Nginx проксирует запросы к собранному фронтенду в сервисе `web` и к API, включая [проверку состояния](http://127.0.0.1:81/api/health) и [Swagger](http://127.0.0.1:81/api/docs). Этот порт доступен с хоста.

Запросы к API распределяются между `api` и `api-2`. `api-backup` запущен и принимает трафик, когда оба основных экземпляра недоступны.

### Доступ по HTTPS

Настройте DNS для `sparkwork.dpdns.org` и укажите в `.env` абсолютный путь `TRACKER_TLS_CERT_DIR` к каталогу с сертификатом `fullchain.pem` и приватным ключом `privkey.pem`. Храните их вне репозитория. Добавьте второй Compose-файл при запуске.

```sh
docker compose -f docker-compose.deploy.yml -f docker-compose.deploy.https.yml up -d --build --wait
```

Этот вариант публикует порт `443`. Открывайте приложение по адресу `https://sparkwork.dpdns.org`, чтобы браузер мог отправлять refresh-cookie с атрибутом `Secure`. После обновления сертификата перезагрузите конфигурацию TLS-прокси.

```sh
docker compose -f docker-compose.deploy.yml -f docker-compose.deploy.https.yml exec nginx-https nginx -s reload
```

## CI и выкладка

GitHub Actions запускает проверки при push в `main` и ветки `hack_tm3-*` и при pull request в `main`. Workflow `ci.yml` вызывает `ci_typescript.yml` для проверки типов и сборки и `ci_linter_test.yml` для линтинга и тестов. При push в `main` оба прогона должны пройти, чтобы запустился `cd_deploy.yml`.

CI требует не менее 80% покрытия строк по `apps/api/src`, `apps/web/src` и `packages/shared/src` в общем прогоне модульных и интеграционных тестов. Покрытие учитывает и файлы, которые тесты не импортируют.

В GitHub Environment `production.env` настройте следующие значения.

| Имя | Значение |
| --- | --- |
| `ENV_SECRET` | Секрет с полным текстом файла `production.env`, включая `TRACKER_TLS_CERT_DIR`. |
| `HOST`, `HOST_USERNAME` | SSH-хост и пользователь. Можно задать переменными окружения или секретами. |
| `SSH_PRIVATE_KEY` | Секрет с приватным ключом для входа на сервер. Его публичная часть должна быть разрешена для `HOST_USERNAME` в `authorized_keys`. |

`SSH_PUBLIC_KEY` в GitHub Deploy keys даёт серверу доступ к репозиторию. Соответствующий приватный ключ должен быть настроен для `github.com` у пользователя `HOST_USERNAME` на сервере.

На Linux-сервере нужны Git, Docker Compose v2 с BuildKit, `curl` и доступ SSH-пользователя к Docker. Сервер получает `main` с GitHub в `~/Tracker` и выкладывает проверенный SHA в Compose-проект `tracker-deploy`. После проверки `/api/health` настройки сохраняются в `~/Tracker/.env` с правами `0600`.

## Локальная разработка

`npm run dev` и локальный Compose по умолчанию используют `mock` для генерации без ключа. Compose для выкладки по умолчанию использует `disabled`. Для OpenRouter укажите `AI_PROVIDER=openrouter` и `OPENROUTER_API_KEY` в серверном окружении. По умолчанию `openrouter/free` выбирает доступную бесплатную модель. В `OPENROUTER_MODEL` можно указать конкретную модель с суффиксом `:free`. При других значениях используется `openrouter/free`. Для каждого запроса допустимая цена равна нулю. `AI_DAILY_LIMIT_PER_USER` задаёт лимит на пользователя за день по UTC, по умолчанию 20. [Бесплатный маршрутизатор OpenRouter](https://openrouter.ai/docs/guides/routing/routers/free-router)

Потребуются Node.js ветки 22 начиная с 22.13 или Node.js 24 и новее, npm, PostgreSQL и ключи JWT в корневом `.env`. Для запуска базы через Docker используйте `docker compose up -d --wait db`. При использовании собственной базы укажите её адрес в `DATABASE_URL`.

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
npm run lint
npm run typecheck
npm run build
npm test
```

Для интеграционных тестов запустите Docker с поддержкой Linux-контейнеров:

```sh
npm run test:integration
```

Чтобы проверить порог CI локально, запустите `npm run test:coverage` с работающим Docker.

Тесты схемы, регистрации и обновления JWT поднимают временный PostgreSQL 17 через Testcontainers, применяют миграции Drizzle и удаляют контейнеры после прогона.

Чтобы проверить регистрацию и обновление JWT на отдельной тестовой базе, задайте её адрес в `TEST_DATABASE_URL`. Эти тесты применят миграции к указанной базе и удалят свои записи после выполнения.
