import { HealthResponseSchema } from '@tracker/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

describe('GET /api/health', () => {
  it('returns HTTP 200 and the shared health response', async () => {
    const response = await createApp().request('/api/health');

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json())).toEqual({ ok: true });
  });
});
