import { LoginSchema, RegisterSchema } from '@tracker/shared';
import type { AuthError, LoginResponse, MeResponse, RefreshResponse, RegisterResponse } from '@tracker/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import { requireUser, type AuthEnv } from './access.js';
import type { AuthService } from './service.js';

export const REFRESH_COOKIE = '__Host-tracker-refresh';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;

const sameOrigin: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const site = c.req.header('Sec-Fetch-Site');
  if (site === 'cross-site' || site === 'same-site') {
    return c.json<AuthError>({ code: 'FORBIDDEN_ORIGIN' }, 403);
  }
  await next();
};

function readCredentials(c: Context<AuthEnv>) {
  const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  return contentType === 'application/json' ? c.req.json().catch(() => undefined) : undefined;
}

export function createAuthRoutes(service: AuthService) {
  const auth = new Hono<AuthEnv>();

  auth.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  });

  const limitCredentials = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json<AuthError>({ code: 'INVALID_INPUT' }, 413),
  });

  auth.post('/register', limitCredentials, async (c) => {
    const credentials = RegisterSchema.safeParse(await readCredentials(c));
    if (!credentials.success) return c.json<AuthError>({ code: 'INVALID_INPUT' }, 400);

    const result = await service.register(credentials.data);
    if (!result) return c.json<AuthError>({ code: 'EMAIL_ALREADY_EXISTS' }, 409);

    const { user, accessToken, refreshToken, expiresAt } = result;
    setCookie(c, REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: expiresAt });
    return c.json<RegisterResponse>({ user, accessToken }, 201);
  });

  auth.post('/login', sameOrigin, limitCredentials, async (c) => {
    const credentials = LoginSchema.safeParse(await readCredentials(c));
    if (!credentials.success) return c.json<AuthError>({ code: 'INVALID_INPUT' }, 400);

    const result = await service.login(credentials.data);
    if (!result) return c.json<AuthError>({ code: 'INVALID_CREDENTIALS' }, 401);

    const { user, accessToken, refreshToken, expiresAt } = result;
    setCookie(c, REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: expiresAt });
    return c.json<LoginResponse>({ user, accessToken }, 200);
  });

  auth.post('/refresh', sameOrigin, async (c) => {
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

  auth.post('/logout', sameOrigin, async (c) => {
    const token = getCookie(c, REFRESH_COOKIE);
    if (token) await service.logout(token);
    setCookie(c, REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
    return c.body(null, 204);
  });

  auth.get('/me', requireUser(service.authenticate), (c) => c.json<MeResponse>({ user: c.get('currentUser') }, 200));

  return auth;
}
