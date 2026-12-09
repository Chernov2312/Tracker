import { AiNotesRequestSchema } from '@tracker/shared';
import type { AiError, AiStatusResponse, AiTicketResponse, ResourceAccessError } from '@tracker/shared';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AuthEnv } from '../auth/access.js';
import type { AiService } from './service.js';

const generationErrorStatus = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  AI_RATE_LIMITED: 429,
  AI_UPSTREAM_ERROR: 502,
  AI_DISABLED: 503,
} as const;

export function createAiRoutes(service: AiService) {
  const ai = new Hono<AuthEnv>();
  const limitJsonBody = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 413),
  });

  async function generate(c: Context<AuthEnv, '/tickets/:id'>, request: Parameters<AiService['generate']>[2]) {
    const result = await service.generate(c.get('currentUser').id, c.req.param('id'), request);
    c.header('Cache-Control', 'no-store');
    if ('code' in result) return c.json<AiError | ResourceAccessError>(result, generationErrorStatus[result.code]);
    return c.json<AiTicketResponse>(result);
  }

  ai.get('/ai/status', async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json<AiStatusResponse>(await service.status(c.get('currentUser').id));
  });

  ai.post('/tickets/:id/ai/notes', limitJsonBody, async (c) => {
    const raw = await c.req.text().catch(() => null);
    const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    if (raw === null || (raw !== '' && contentType !== 'application/json')) {
      return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);
    }

    // Missing body uses defaults. A malformed body must fail schema validation.
    const body = raw === '' ? undefined : await c.req.json().catch(() => null);
    const input = AiNotesRequestSchema.safeParse(body);
    if (!input.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    return generate(c, { kind: 'notes', mode: input.data.mode });
  });

  ai.post('/tickets/:id/ai/questions', (c) => generate(c, { kind: 'questions' }));

  return ai;
}
