# Заготовка деплоя

Стек запускается отдельно через `docker-compose.deploy.yml`. Единственный опубликованный порт хоста — `83`, по которому Nginx принимает запросы. Для `/api` и `/api/*` Nginx распределяет запросы по кругу между `api` и `api-2`. Если оба активных экземпляра недоступны, трафик принимает `api-backup`. Для остальных запросов Nginx использует `web`, который раздаёт production-сборку фронтенда, с переходом на `index.html` для клиентских маршрутов. Сервисы приложения и PostgreSQL используют внутренние адреса Compose.

Три экземпляра API используют один образ, PostgreSQL и общие ключи JWT. При запуске `api` первым применяет миграции. Compose ждёт его готовности перед запуском `api-2` и `api-backup`.

```mermaid
flowchart LR
  Browser[Браузер] -->|83| Nginx[Nginx]
  Nginx -->|80| Web[web]
  Nginx -->|/api| API[api:3001]
  Nginx -->|/api| API2[api-2:3001]
  Nginx -.->|резерв| Backup[api-backup:3001]
  API --> DB[PostgreSQL]
  API2 --> DB
  Backup --> DB
```

Порт `83` обслуживает HTTP. Для внешнего доступа по HTTPS и работы защищённой refresh-cookie TLS завершается перед Nginx.
