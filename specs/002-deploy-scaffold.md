# Заготовка деплоя

Стек запускается отдельно через `docker-compose.deploy.yml`. Единственный опубликованный порт хоста — `83`, по которому Nginx принимает запросы. Он направляет `/api` и `/api/*` в `api`, остальные запросы — в `web`. Сервис `web` раздаёт production-сборку фронтенда. Для URL приложения внешний Nginx загружает `index.html`. `web`, `api` и `db` используют внутренние адреса Compose.

```mermaid
flowchart LR
  Browser[Браузер] -->|83| Nginx[Nginx]
  Nginx -->|80| Web[web]
  Nginx -->|/api на 3001| API[API]
  API -->|5432| DB[PostgreSQL]
```

Порт `83` обслуживает HTTP. Для внешнего доступа по HTTPS и работы защищённой refresh-cookie TLS завершается перед Nginx.
