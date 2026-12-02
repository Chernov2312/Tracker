import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AuthErrorSchema, RefreshResponseSchema, RegisterResponseSchema } from '@tracker/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDb, migrateDb } from '../db/index.js';
import { refreshSessions, users } from '../db/schema.js';
import { hashPassword } from './password.js';
import { createPostgresAuthStore } from './postgresStore.js';
import { createAuthService } from './service.js';
import { createTokenService } from './tokens.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('auth with PostgreSQL', () => {
  const emails: string[] = [];
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    db = createDb(testDatabaseUrl!);
    await migrateDb(db);
    const tokens = createTokenService(randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url'));
    app = createApp(createAuthService(createPostgresAuthStore(db), tokens, hashPassword));
  });

  afterAll(async () => {
    try {
      if (emails.length) await db.delete(users).where(inArray(users.email, emails));
    } finally {
      await db?.$client.end();
    }
  });

  const emailForTest = () => {
    const email = `auth-test-${randomUUID()}@example.com`;
    emails.push(email);
    return email;
  };

  const register = (email: string) => app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test password' }),
  });

  const refresh = (cookie = '') => app.request('/api/auth/refresh', {
    method: 'POST',
    headers: { Cookie: cookie },
  });

  const cookieFrom = (response: Response) => response.headers.get('Set-Cookie')!.split(';')[0]!;

  it('registers once for a normalized email and stores only hashes', async () => {
    const email = emailForTest();
    const responses = await Promise.all([register(email), register(` ${email.toUpperCase()} `)]);
    const success = responses.find((response) => response.status === 201)!;
    const conflict = responses.find((response) => response.status === 409)!;
    const json = await success.json();
    const data = RegisterResponseSchema.parse(json);
    expect(json).toEqual(data);
    expect(data.user.email).toBe(email);
    expect(AuthErrorSchema.parse(await conflict.json()).code).toBe('EMAIL_ALREADY_EXISTS');
    expect(success.headers.get('Cache-Control')).toBe('no-store');
    const cookie = success.headers.get('Set-Cookie');
    expect(cookie).toMatch(/^__Host-tracker-refresh=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toMatch(/;\s*Domain=/i);

    const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, data.user.id));
    expect(user?.passwordHash).toMatch(/^scrypt\$/);
    expect(user?.passwordHash).not.toContain('test password');
    const [session] = await db.select().from(refreshSessions).where(eq(refreshSessions.userId, data.user.id));
    const refreshToken = cookieFrom(success).split('=')[1]!;
    expect(session?.tokenHash).toBe(createHash('sha256').update(refreshToken).digest('hex'));
  });

  it('rotates the cookie and revokes the replacement after reuse', async () => {
    const initial = cookieFrom(await register(emailForTest()));
    const renewed = await refresh(initial);
    expect(renewed.status).toBe(200);
    expect(renewed.headers.get('Cache-Control')).toBe('no-store');
    const json = await renewed.json();
    expect(json).toEqual(RefreshResponseSchema.parse(json));
    const replacement = cookieFrom(renewed);
    expect(replacement).not.toBe(initial);

    const replay = await refresh(initial);
    expect(replay.status).toBe(401);
    expect(AuthErrorSchema.parse(await replay.json()).code).toBe('INVALID_REFRESH_TOKEN');
    expect(replay.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((await refresh(replacement)).status).toBe(401);
  });

  it('allows one of two concurrent refreshes and revokes its replacement', async () => {
    const initial = cookieFrom(await register(emailForTest()));
    const responses = await Promise.all([refresh(initial), refresh(initial)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const successful = responses.find((response) => response.status === 200)!;
    expect((await refresh(cookieFrom(successful))).status).toBe(401);
  });
});
