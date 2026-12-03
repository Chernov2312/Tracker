# План реализации Swagger API

> Выполнение по шагам с `executing-plans`.

**Цель** — открыть Swagger UI и спецификацию OpenAPI 3.1 для действующих маршрутов API.

**Архитектура** — сервер Hono отдаёт OpenAPI JSON и два ресурса `swagger-ui-dist`. Формы запросов и ответов преобразуются из общих Zod-схем. Коды HTTP, заголовки и требования доступа описаны для каждой операции.

**Требования** — `hack_tm3-24`, [спецификация MVP](../specs/001-mvp.md), [контракт API](../docs/api.md).

- [x] Описать `/api/docs`, `/api/openapi.json` и Bearer-авторизацию в контракте API.
- [x] Добавить проверки OpenAPI и Swagger UI через `createApp`. Проверить состав маршрутов, UUID в путях, статус регистрации, пустой ответ выхода, статус `413`, JWT и refresh-cookie.
- [x] Собрать OpenAPI JSON в `apps/api/src/openapi/document.ts` из общих Zod-схем. Выделить `bearerAuth` и `refreshCookie`, указать обязательность cookie для обновления и опциональность для выхода.
- [x] Подключить `apps/api/src/openapi/routes.ts` к `createApp`. Отдавать HTML и CSS/JS Swagger UI с того же origin и использовать `/api/openapi.json`.
- [x] Прогнать сборку, модульные и интеграционные тесты. Проверить спецификацию официальной JSON Schema OpenAPI 3.1 и открыть Swagger UI в headless Chrome.
