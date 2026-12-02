import { Hono } from 'hono';
import type { HealthResponse } from '@tracker/shared';
import { createAuthRoutes } from './auth/routes.js';
import type { AuthService } from './auth/service.js';

export function createApp(auth: AuthService) {
  const app = new Hono();

  app.get('/api/health', (c) => c.json<HealthResponse>({ ok: true }));
  app.route('/api/auth', createAuthRoutes(auth));

  return app;
}
