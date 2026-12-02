import { Hono } from 'hono';
import type { HealthResponse } from '@tracker/shared';
import { createAuthRoutes } from './auth/routes.js';
import type { TokenService } from './auth/tokens.js';
import type { Db } from './db/index.js';

export function createApp(db: Db, tokens: TokenService) {
  const app = new Hono();

  app.get('/api/health', (c) => c.json<HealthResponse>({ ok: true }));
  app.route('/api/auth', createAuthRoutes(db, tokens));

  return app;
}
