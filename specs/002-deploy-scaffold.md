# Заготовка деплоя

Стек запускается через `docker-compose.deploy.yml`. Для локальной проверки Nginx принимает HTTP по адресу `127.0.0.1:81`. Для `/api` и `/api/*` Nginx распределяет запросы по кругу между `api` и `api-2`. Если оба активных экземпляра недоступны, трафик принимает `api-backup`. Для остальных запросов Nginx использует `web`, который раздаёт production-сборку фронтенда с переходом на `index.html` для клиентских маршрутов. Сервисы приложения и PostgreSQL используют внутренние адреса Compose.

Три экземпляра API используют образ `tracker-deploy-api`, общую PostgreSQL и общие ключи JWT. При запуске `api` первым применяет миграции. Compose ждёт его готовности перед запуском `api-2` и `api-backup`. Все сервисы деплоя используют политику `restart: unless-stopped`.

```mermaid
flowchart LR
  Browser[Браузер] -->|443| HTTPS[Nginx TLS]
  HTTPS -->|8080| Nginx[Nginx]
  Browser -->|127.0.0.1:81| Nginx
  Nginx -->|80| Web[web]
  Nginx -->|/api| API[api:3001]
  Nginx -->|/api| API2[api-2:3001]
  Nginx -.->|резерв| Backup[api-backup:3001]
  API --> DB[PostgreSQL]
  API2 --> DB
  Backup --> DB
```

Для внешнего доступа Compose-файл `docker-compose.deploy.https.yml` добавляет Nginx с TLS на порту `443` для `sparkwork.dpdns.org`. Сертификат и ключ подаются из каталога `TRACKER_TLS_CERT_DIR`. TLS-прокси передаёт адрес клиента и схему на внутренний порт `8080`. Внутренний Nginx принимает эти заголовки только на этом порту и передаёт их в API через `X-Real-IP`, `X-Forwarded-For` и `X-Forwarded-Proto`. Браузер обращается к фронтенду и API с одного HTTPS-origin и может отправлять защищённую refresh-cookie.

## GitHub Actions

- На push в `main` и ветки `hack_tm3-*` и на pull request в `main` выполняются ESLint для TypeScript, проверка типов, сборка, обычные тесты и интеграционные тесты PostgreSQL.
- Обычные и интеграционные тесты вместе должны покрывать не менее 80% строк исходного кода API, веб-приложения и shared. При меньшем покрытии CI завершается ошибкой.
- При push в `main` успешный прогон проверок разрешает выкладку этого коммита. Job использует GitHub Environment `production.env`. Секрет `ENV_SECRET` содержит текст `.env`.
- Сервер получает `main` с GitHub после подключения по SSH. Выкладка выполняется, если SHA на GitHub совпадает с проверенным SHA. Compose обновляет проект `tracker-deploy` после проверки конфигурации и сборки образов. После готовности сервисов и ответа `/api/health` через HTTPS-прокси настройки сохраняются как `.env`.
