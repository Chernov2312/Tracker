import { createHash, randomUUID } from 'node:crypto';
import { RegisterSchema } from '@tracker/shared';
import type { AuthError, RefreshResponse, RegisterResponse } from '@tracker/shared';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import type { Db } from '../db/index.js';
import { refreshSessions, users } from '../db/schema.js';
import { hashPassword } from './password.js';
import { REFRESH_TTL, type TokenService } from './tokens.js';

const REFRESH_COOKIE = '__Host-tracker-refresh';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function createAuthRoutes(db: Db, tokens: TokenService) {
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

    const { email, password } = credentials.data;
    const passwordHash = await hashPassword(password);
    const userId = randomUUID();
    const sessionId = randomUUID();
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + REFRESH_TTL) * 1000);
    const pair = await tokens.issue(userId, sessionId, expiresAt);

    const user = await db.transaction(async (tx) => {
      const [created] = await tx.insert(users)
        .values({ id: userId, email, passwordHash })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

      if (created) {
        await tx.insert(refreshSessions).values({
          id: sessionId,
          userId,
          tokenHash: hashToken(pair.refreshToken),
          expiresAt,
        });
      }
      return created;
    });

    if (!user) return c.json<AuthError>({ code: 'EMAIL_ALREADY_EXISTS' }, 409);

    setCookie(c, REFRESH_COOKIE, pair.refreshToken, { ...cookieOptions, expires: expiresAt });
    return c.json<RegisterResponse>({
      user: { ...user, createdAt: user.createdAt.toISOString() },
      accessToken: pair.accessToken,
    }, 201);
  });

  auth.post('/refresh', async (c) => {
    const requestSite = c.req.header('Sec-Fetch-Site');
    if (requestSite === 'cross-site' || requestSite === 'same-site') {
      return c.json<AuthError>({ code: 'FORBIDDEN_ORIGIN' }, 403);
    }

    const token = getCookie(c, REFRESH_COOKIE);
    const claims = token ? await tokens.verifyRefresh(token) : null;
    if (!token || !claims) {
      if (token !== undefined) setCookie(c, REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
      return c.json<AuthError>({ code: 'INVALID_REFRESH_TOKEN' }, 401);
    }

    const result = await db.transaction(async (tx) => {
      const [session] = await tx.select().from(refreshSessions)
        .where(and(eq(refreshSessions.id, claims.sessionId), eq(refreshSessions.userId, claims.userId)))
        .for('update');

      if (!session || session.expiresAt.getTime() <= Date.now()) return null;
      if (session.tokenHash !== hashToken(token)) {
        await tx.delete(refreshSessions).where(eq(refreshSessions.id, session.id));
        return null;
      }

      const pair = await tokens.issue(session.userId, session.id, session.expiresAt);
      await tx.update(refreshSessions)
        .set({ tokenHash: hashToken(pair.refreshToken) })
        .where(eq(refreshSessions.id, session.id));
      return { pair, expiresAt: session.expiresAt };
    });

    if (!result) {
      setCookie(c, REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
      return c.json<AuthError>({ code: 'INVALID_REFRESH_TOKEN' }, 401);
    }

    setCookie(c, REFRESH_COOKIE, result.pair.refreshToken, { ...cookieOptions, expires: result.expiresAt });
    return c.json<RefreshResponse>({ accessToken: result.pair.accessToken });
  });

  return auth;
}
