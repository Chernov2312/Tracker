# Заготовка деплоя

Стек запускается отдельно через `docker-compose.deploy.yml`. Единственный опубликованный порт хоста — `83`, по которому Nginx обслуживает приложение. Nginx раздаёт production-сборку фронтенда, обрабатывает переходы по URL приложения и передаёт `/api` и `/api/*` в API. API и PostgreSQL используют внутренние адреса Compose.

```mermaid
flowchart LR
  Browser[Браузер] -->|83| Nginx[Nginx и собранный фронтенд]
  Nginx -->|/api на 3001| API[API]
  API -->|5432| DB[PostgreSQL]
```

Порт `83` обслуживает HTTP. Для внешнего доступа по HTTPS и работы защищённой refresh-cookie TLS завершается перед Nginx.
