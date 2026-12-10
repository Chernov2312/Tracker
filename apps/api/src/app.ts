import { Hono } from 'hono';
import type { HealthResponse } from '@tracker/shared';
import { createAiRoutes } from './ai/routes.js';
import type { AiService } from './ai/service.js';
import { requireOwner, requireUser, type AuthEnv, type ResourceOwners } from './auth/access.js';
import { createAuthRoutes } from './auth/routes.js';
import type { AuthService } from './auth/service.js';
import { openApiRoutes } from './openapi/routes.js';
import type { TrackerStore } from './tracker/postgresStore.js';
import { createTrackerRoutes } from './tracker/routes.js';

export function createApp(auth: AuthService, owners: ResourceOwners, tracker: TrackerStore, ai: AiService) {
  const app = new Hono<AuthEnv>();

  app.get('/api/health', (c) => c.json<HealthResponse>({ ok: true }));
  app.route('/api', openApiRoutes);
  app.route('/api/auth', createAuthRoutes(auth));
  const requireAccess = requireUser(auth.authenticate);
  app.use('/api/ai/*', requireAccess);
  app.use('/api/exams/*', requireAccess);
  app.use('/api/tickets/*', requireAccess);
  app.use('/api/exams/:id/*', requireOwner(owners.exam));
  app.use('/api/share/:token/copy', requireAccess);
  app.use('/api/tickets/:id/*', requireOwner(owners.ticket));
  app.route('/api', createTrackerRoutes(tracker));
  app.route('/api', createAiRoutes(ai));

  return app;
}
