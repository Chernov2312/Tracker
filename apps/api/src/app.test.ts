import { HealthResponseSchema, RegisterResponseSchema } from '@tracker/shared';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import type { AuthService } from './auth/service.js';

const register = vi.fn<AuthService['register']>();
const refresh = vi.fn<AuthService['refresh']>();
const login = vi.fn<AuthService['login']>();
const logout = vi.fn<AuthService['logout']>();
const authenticate = vi.fn<AuthService['authenticate']>();
const app = createApp({ register, refresh, login, logout, authenticate }, { exam: vi.fn(), ticket: vi.fn() });

describe('GET /api/health', () => {
  it('returns HTTP 200 and the shared health response', async () => {
    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json())).toEqual({ ok: true });
  });
});

describe('/api/auth', () => {
  const registerRequest = (body: string) => app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

  it('rejects malformed JSON and oversized registration requests before calling the service', async () => {
    register.mockClear();
    const invalid = await registerRequest('{');
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ code: 'INVALID_INPUT' });
    expect((await registerRequest(JSON.stringify({ email: 'a@b.ru', password: 'x'.repeat(17 * 1024) }))).status).toBe(413);
    expect(register).not.toHaveBeenCalled();
  });

  it('passes normalized credentials to the service and keeps the refresh token in the cookie', async () => {
    const user = {
      id: '2e77204d-e199-423c-8974-b1bd378b0712',
      email: 'student@example.com',
      createdAt: '2026-12-02T00:00:00.000Z',
    };
    register.mockResolvedValueOnce({
      user,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date('2026-12-09T00:00:00.000Z'),
    });

    const response = await registerRequest(JSON.stringify({ email: ' Student@example.com ', password: 'secret123' }));
    expect(register).toHaveBeenLastCalledWith({ email: user.email, password: 'secret123' });
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toContain('__Host-tracker-refresh=refresh-token');
    const body: unknown = await response.json();
    expect(RegisterResponseSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({ user, accessToken: 'access-token' });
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

  it('returns documented validation errors for login', async () => {
    const post = (body: string, site?: string) => app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(site ? { 'Sec-Fetch-Site': site } : {}) },
      body,
    });
    const valid = JSON.stringify({ email: 'student@example.com', password: 'secret123' });

    expect((await post('{')).status).toBe(400);
    expect((await post(JSON.stringify({ email: 'student@example.com', password: 'x'.repeat(17 * 1024) }))).status)
      .toBe(413);
    expect((await post(valid, 'cross-site')).status).toBe(403);
    expect(login).not.toHaveBeenCalled();
  });

  it('rejects cross-site logout before touching the session', async () => {
    const response = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site', Cookie: '__Host-tracker-refresh=token' },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'FORBIDDEN_ORIGIN' });
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(logout).not.toHaveBeenCalled();
  });
});
