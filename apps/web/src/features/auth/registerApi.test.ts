import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerAccount } from './registerApi.js';

const user = {
  id: '2e77204d-e199-423c-8974-b1bd378b0712',
  email: 'student@example.com',
  createdAt: '2026-12-02T00:00:00.000Z',
};
const input = { email: user.email, password: 'secret123' };

afterEach(() => vi.unstubAllGlobals());

describe('registerAccount', () => {
  it('sends credentials as JSON and accepts a response matching the shared contract', async () => {
    const data = { user, accessToken: 'access-token' };
    const fetch = vi.fn().mockResolvedValue(Response.json(data, { status: 201 }));
    vi.stubGlobal('fetch', fetch);

    await expect(registerAccount(input)).resolves.toEqual({ success: true, data });
    expect(fetch).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });

  it('rejects a successful response missing the access token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user }, { status: 201 })));

    await expect(registerAccount(input)).resolves.toEqual({ success: false, code: 'INVALID_RESPONSE' });
  });

  it('rejects a response that does not use the creation status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user, accessToken: 'token' })));
    await expect(registerAccount(input)).resolves.toEqual({ success: false, code: 'INVALID_RESPONSE' });
  });

  it('returns the API error code for invalid credentials', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code: 'INVALID_INPUT' }, { status: 400 })));

    await expect(registerAccount(input)).resolves.toEqual({ success: false, code: 'INVALID_INPUT' });
  });
});
