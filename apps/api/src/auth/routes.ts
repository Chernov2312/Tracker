import { RegisterSchema } from '@tracker/shared';
import type { AuthError, RefreshResponse, RegisterResponse } from '@tracker/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import type { AuthService } from './service.js';

const REFRESH_COOKIE = '__Host-tracker-refresh';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;

export function createAuthRoutes(service: AuthService) {
  const auth = new Hono();

  auth.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  });

  const limitRegistration = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json<AuthError>({ code: 'INVALID_INPUT' }, 413),
  });

  auth.post('/register', limitRegistration, async (c) => {
    const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') return c.json<AuthError>({ code: 'INVALID_INPUT' }, 400);

    const credentials = RegisterSchema.safeParse(await c.req.json().catch(() => undefined));
    if (!credentials.success) return c.json<AuthError>({ code: 'INVALID_INPUT' }, 400);

    const result = await service.register(credentials.data);
    if (!result) return c.json<AuthError>({ code: 'EMAIL_ALREADY_EXISTS' }, 409);

    const { user, accessToken, refreshToken, expiresAt } = result;
    setCookie(c, REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: expiresAt });
    return c.json<RegisterResponse>({ user, accessToken }, 201);
  });

  auth.post('/refresh', async (c) => {
    const requestSite = c.req.header('Sec-Fetch-Site');
    if (requestSite === 'cross-site' || requestSite === 'same-site') {
      return c.json<AuthError>({ code: 'FORBIDDEN_ORIGIN' }, 403);
    }

    const token = getCookie(c, REFRESH_COOKIE);
    const result = token ? await service.refresh(token) : null;
    if (!result) {
      if (token !== undefined) setCookie(c, REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
      return c.json<AuthError>({ code: 'INVALID_REFRESH_TOKEN' }, 401);
    }

    const { accessToken, refreshToken, expiresAt } = result;
    setCookie(c, REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: expiresAt });
    return c.json<RefreshResponse>({ accessToken });
  });

  return auth;
}
