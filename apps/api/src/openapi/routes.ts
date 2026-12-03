import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { openApiDocument } from './document.js';

const require = createRequire(import.meta.url);
const swaggerAssets = dirname(require.resolve('swagger-ui-dist/swagger-ui-bundle.js'));

const swaggerPage = `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Swagger UI | Трекер подготовки к сессии</title>
    <link rel="stylesheet" href="/api/docs/swagger-ui.css">
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api/docs/swagger-ui-bundle.js"></script>
    <script>
      SwaggerUIBundle({
        dom_id: '#swagger-ui',
        url: '/api/openapi.json',
        validatorUrl: null,
        persistAuthorization: false,
        withCredentials: true,
      });
    </script>
  </body>
</html>`;

export const openApiRoutes = new Hono()
  .get('/openapi.json', (c) => c.json(openApiDocument))
  .get('/docs', (c) => c.html(swaggerPage))
  .get('/docs/swagger-ui.css', serveStatic({ root: swaggerAssets, path: 'swagger-ui.css' }))
  .get('/docs/swagger-ui-bundle.js', serveStatic({ root: swaggerAssets, path: 'swagger-ui-bundle.js' }));
