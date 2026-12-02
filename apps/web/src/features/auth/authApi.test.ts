import { afterEach, describe, expect, it, vi } from 'vitest';
import { loginAccount, logoutSession, restoreSession } from './authApi.js';

const user = {
  id: '2e77204d-e199-423c-8974-b1bd378b0712',
  email: 'student@example.com',
  createdAt: '2026-12-02T00:00:00.000Z',
};
const input = { email: user.email, password: 'secret123' };

afterEach(() => vi.unstubAllGlobals());

describe('auth API client', () => {
  it.each([200, 201])('checks the login response status %i', async (status) => {
    const data = { user, accessToken: 'access-token' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data, { status })));
    await expect(loginAccount(input)).resolves.toEqual(status === 200
      ? { success: true, data }
      : { success: false, code: 'INVALID_RESPONSE' });
  });

  it('shares one rotating refresh request and confirms the user with a Bearer token', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ accessToken: 'access-token' }))
      .mockResolvedValueOnce(Response.json({ user }));
    vi.stubGlobal('fetch', fetch);

    const first = restoreSession();
    const second = restoreSession();
    expect(first).toBe(second);
    await expect(first).resolves.toEqual({ user, accessToken: 'access-token' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/auth/me', { headers: { Authorization: 'Bearer access-token' } });
  });

  it('does not restore a session when me rejects the token', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ accessToken: 'access-token' }))
      .mockResolvedValueOnce(Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })));

    await expect(restoreSession()).resolves.toBeNull();
  });

  it('accepts only an empty 204 on logout without parsing JSON', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetch);

    await expect(logoutSession()).resolves.toBeUndefined();
    await expect(logoutSession()).rejects.toThrow();
  });
});
