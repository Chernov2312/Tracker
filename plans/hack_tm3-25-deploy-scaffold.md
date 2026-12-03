# Заготовка деплоя

**Спецификация** [002-deploy-scaffold.md](../specs/002-deploy-scaffold.md)

- [x] Добавить `docker-compose.deploy.yml` с PostgreSQL, API и Nginx. Проверить `docker compose -f docker-compose.deploy.yml config --format json`. Только Nginx публикует порт `83`.
- [x] Добавить целевой образ Nginx в `Dockerfile` и конфигурацию `deploy/nginx/default.conf`. Проверить выдачу фронтенда на `/` и `/login`, API на `/api/health`, Swagger на `/api/docs`.
- [x] Добавить команду запуска в `README.md`, запустить сборку и тесты проекта, проверить состав ветки.
