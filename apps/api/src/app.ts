import { Hono } from 'hono';
import type { HealthResponse } from '@tracker/shared';

export function createApp() {
  const app = new Hono();

  app.get('/api/health', (c) => c.json<HealthResponse>({ ok: true }));

  return app;
}
