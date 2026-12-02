import { randomBytes } from 'node:crypto';
import { HealthResponseSchema } from '@tracker/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createTokenService } from './auth/tokens.js';
import { createDb } from './db/index.js';

const db = createDb('postgresql://unused@localhost/unused');
const tokens = createTokenService(randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url'));
const app = createApp(db, tokens);

describe('GET /api/health', () => {
  it('returns HTTP 200 and the shared health response', async () => {
    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json())).toEqual({ ok: true });
  });
});

describe('/api/auth', () => {
  it('rejects malformed JSON and oversized registration requests before using the database', async () => {
    const register = (body: string) => app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const invalid = await register('{');
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ code: 'INVALID_INPUT' });
    expect((await register(JSON.stringify({ email: 'a@b.ru', password: 'x'.repeat(17 * 1024) }))).status).toBe(413);
  });

  it('requires a valid refresh cookie and rejects other origins', async () => {
    const missing = await app.request('/api/auth/refresh', { method: 'POST' });
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ code: 'INVALID_REFRESH_TOKEN' });

    const forbidden = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'same-site' },
    });
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ code: 'FORBIDDEN_ORIGIN' });
  });
});
