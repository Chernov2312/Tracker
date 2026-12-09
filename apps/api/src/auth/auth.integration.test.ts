import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import {
  AiStatusResponseSchema, AiTicketResponseSchema, AppendTicketsResponseSchema, AuthErrorSchema,
  CreateExamResponseSchema, ExamDetailsResponseSchema, ListExamsResponseSchema,
  LoginResponseSchema, MeResponseSchema,
  CopySharedExamResponseSchema, RefreshResponseSchema, RegisterResponseSchema, SharedExamResponseSchema, ShareTokenResponseSchema,
  TicketDetailsSchema, UpdateExamResponseSchema,
  UpdateTicketResponseSchema, UpdateTicketStatusResponseSchema,
} from '@tracker/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPostgresAiStore } from '../ai/postgresStore.js';
import { createAiConfig, type AiConfig } from '../ai/provider.js';
import { createAiService } from '../ai/service.js';
import { createApp } from '../app.js';
import { createDb, migrateDb } from '../db/index.js';
import { aiUsage, exams, refreshSessions, tickets, users } from '../db/schema.js';
import { createPostgresTrackerStore } from '../tracker/postgresStore.js';
import * as passwords from './password.js';
import { createPostgresResourceOwners } from './postgresOwnership.js';
import { createPostgresAuthStore } from './postgresStore.js';
import { createAuthService } from './service.js';
import { createTokenService } from './tokens.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe('auth with PostgreSQL', () => {
  const emails: string[] = [];
  let container: StartedPostgreSqlContainer | undefined;
  let db: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createApp>;
  let appWithAi: (config: AiConfig) => ReturnType<typeof createApp>;

  beforeAll(async () => {
    if (testDatabaseUrl) {
      db = createDb(testDatabaseUrl);
    } else {
      container = await new PostgreSqlContainer('postgres:17-alpine').start();
      db = createDb(container.getConnectionUri());
    }
    await migrateDb(db);
    const tokens = createTokenService(randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url'));
    const auth = createAuthService(createPostgresAuthStore(db), tokens, passwords);
    const owners = createPostgresResourceOwners(db);
    const tracker = createPostgresTrackerStore(db);
    const aiStore = createPostgresAiStore(db);
    appWithAi = (config) => createApp(auth, owners, tracker, createAiService(aiStore, config));
    app = appWithAi(createAiConfig({ AI_PROVIDER: 'mock', AI_DAILY_LIMIT_PER_USER: '3' }));
  }, 180_000);

  afterAll(async () => {
    try {
      if (testDatabaseUrl && db && emails.length) {
        await db.delete(users).where(inArray(users.email, emails));
      }
    } finally {
      try {
        await db?.$client.end({ timeout: 5 });
      } finally {
        await container?.stop({ timeout: 10_000 });
      }
    }
  }, 30_000);

  const emailForTest = (suffix = '@example.com') => {
    const email = `auth-test-${randomUUID()}${suffix}`;
    emails.push(email);
    return email;
  };

  const register = (email: string, password = 'test password') => app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const refresh = (cookie = '') => app.request('/api/auth/refresh', {
    method: 'POST',
    headers: { Cookie: cookie },
  });

  const cookieFrom = (response: Response) => response.headers.get('Set-Cookie')!.split(';')[0]!;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const trackerRequest = (method: string, path: string, token: string, body?: unknown) => app.request(`/api${path}`, {
    method,
    headers: { ...bearer(token), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const login = (email: string, password = 'test password') => app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const me = (token: string) => app.request('/api/auth/me', { headers: bearer(token) });
  const logout = (cookie: string) => app.request('/api/auth/logout', {
    method: 'POST',
    headers: { Cookie: cookie },
  });

  it.each([6, 128])('registers with a %i-character password', async (length) => {
    const email = emailForTest();
    const response = await register(email, 'x'.repeat(length));

    expect(response.status).toBe(201);
    expect(RegisterResponseSchema.parse(await response.json()).user.email).toBe(email);
  });

  it.each([
    { reason: 'an invalid email', emailSuffix: '', password: 'test password' },
    { reason: 'a 5-character password', password: 'x'.repeat(5) },
    { reason: 'a 129-character password', password: 'x'.repeat(129) },
  ])('rejects $reason without creating a user', async ({ emailSuffix, password }) => {
    const email = emailForTest(emailSuffix);
    const response = await register(email, password);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'INVALID_INPUT' });
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(await db.select().from(users).where(eq(users.email, email))).toEqual([]);
  });

  it('registers once for a normalized email and stores only hashes', async () => {
    const email = emailForTest();
    const responses = await Promise.all([register(email), register(` ${email.toUpperCase()} `)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const success = responses.find((response) => response.status === 201)!;
    const conflict = responses.find((response) => response.status === 409)!;
    const json = await success.json();
    const data = RegisterResponseSchema.parse(json);
    expect(json).toEqual(data);
    expect(data.user.email).toBe(email);
    expect(await conflict.json()).toEqual({ code: 'EMAIL_ALREADY_EXISTS' });
    expect(conflict.headers.get('Set-Cookie')).toBeNull();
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
    const sessions = await db.select().from(refreshSessions).where(eq(refreshSessions.userId, data.user.id));
    expect(sessions).toHaveLength(1);
    const refreshToken = cookieFrom(success).split('=')[1]!;
    expect(sessions[0]?.tokenHash).toBe(createHash('sha256').update(refreshToken).digest('hex'));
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

  it('returns identical 401 responses for a wrong password and an unknown account', async () => {
    const email = emailForTest();
    expect((await register(email)).status).toBe(201);
    const wrongPassword = await login(email, 'wrong-password');
    const unknownAccount = await login(emailForTest());
    for (const response of [wrongPassword, unknownAccount]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ code: 'INVALID_CREDENTIALS' });
      expect(response.headers.get('Set-Cookie')).toBeNull();
    }
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    expect(await db.select().from(refreshSessions).where(eq(refreshSessions.userId, user!.id))).toHaveLength(1);
  });

  it('logs in, checks the active session and returns an empty 204 on logout', async () => {
    const email = emailForTest();
    const registered = RegisterResponseSchema.parse(await (await register(email)).json());
    const auth = await login(` ${email.toUpperCase()} `);
    expect(auth.status).toBe(200);
    expect(auth.headers.get('Set-Cookie')).toContain('HttpOnly; Secure');
    expect(auth.headers.get('Cache-Control')).toBe('no-store');
    const session = LoginResponseSchema.parse(await auth.json());
    expect(session.user).toEqual(registered.user);
    const current = await me(session.accessToken);
    expect(current.status).toBe(200);
    expect(MeResponseSchema.parse(await current.json())).toEqual({ user: registered.user });
    expect((await me(cookieFrom(auth).split('=')[1]!)).status).toBe(401);

    const renewed = await refresh(cookieFrom(auth));
    expect(renewed.status).toBe(200);
    const renewedToken = RefreshResponseSchema.parse(await renewed.json()).accessToken;
    expect((await me(renewedToken)).status).toBe(200);
    const revoked = await logout(cookieFrom(renewed));
    expect(revoked.status).toBe(204);
    expect(await revoked.text()).toBe('');
    expect(revoked.headers.get('Content-Type')).toBeNull();
    expect(revoked.headers.get('Set-Cookie')).toContain('Max-Age=0');
    const unauthorized = await me(renewedToken);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.get('WWW-Authenticate')).toContain('Bearer');
    expect(await unauthorized.json()).toEqual({ code: 'UNAUTHORIZED' });
    expect((await me(session.accessToken)).status).toBe(401);
    expect((await refresh(cookieFrom(renewed))).status).toBe(401);
    expect((await logout(cookieFrom(renewed))).status).toBe(204);
    expect((await logout('')).status).toBe(204);
    expect((await me(registered.accessToken)).status).toBe(200);
  });

  it('imports 25 tickets and lists only the current user’s exams from newest to oldest', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const visitor = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [older] = await db.insert(exams).values({
      userId: owner.user.id, title: 'Older exam', examDate: '2000-01-01', createdAt: new Date('2000-01-01'),
    }).returning({ id: exams.id });
    const titles = Array.from({ length: 25 }, (_, index) => `Question ${index + 1}`);
    const response = await app.request('/api/exams', {
      method: 'POST',
      headers: { ...bearer(owner.accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Imported exam',
        examDate: '2027-01-15',
        rawTicketsText: [...titles.map((title, index) => `${index + 3}. ${title}`), '', '-'].join('\r\n'),
      }),
    });
    expect(response.status).toBe(201);
    const { exam } = CreateExamResponseSchema.parse(await response.json());
    expect(exam).toMatchObject({ userId: owner.user.id, title: 'Imported exam', examDate: '2027-01-15' });

    const details = await app.request(`/api/exams/${exam.id}`, { headers: bearer(owner.accessToken) });
    expect(details.status).toBe(200);
    const imported = ExamDetailsResponseSchema.parse(await details.json());
    expect(imported.progressPercent).toBe(0);
    expect(imported.tickets.map(({ title, orderIndex, status }) => ({ title, orderIndex, status })))
      .toEqual(titles.map((title, index) => ({ title, orderIndex: index + 1, status: 'not_started' })));

    const list = async (token: string) => {
      const response = await app.request('/api/exams', { headers: bearer(token) });
      expect(response.status).toBe(200);
      return ListExamsResponseSchema.parse(await response.json()).exams;
    };
    expect((await list(owner.accessToken)).map(({ id }) => id)).toEqual([exam.id, older!.id]);
    expect(await list(visitor.accessToken)).toEqual([]);
  });

  it('isolates tracker data and persists status changes that affect progress', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const visitor = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [exam, emptyExam] = await db.insert(exams).values([
      { userId: owner.user.id, title: 'Test exam', examDate: '2000-01-01' },
      { userId: owner.user.id, title: 'Empty exam', examDate: '2000-01-01' },
    ]).returning({ id: exams.id });
    const [ticket] = await db.insert(tickets).values([
      { examId: exam!.id, title: 'Second ticket', orderIndex: 1, updatedAt: new Date('2000-01-01T00:00:00Z') },
      { examId: exam!.id, title: 'First ticket', orderIndex: 0, status: 'repeat' },
    ]).returning({ id: tickets.id });
    const requests = [
      { method: 'GET', resource: 'exams', id: exam!.id, body: undefined },
      { method: 'DELETE', resource: 'exams', id: exam!.id, body: undefined },
      { method: 'PATCH', resource: 'exams', id: exam!.id, body: JSON.stringify({ title: 'Updated exam' }) },
      { method: 'POST', resource: 'exams', id: exam!.id, tail: '/tickets', body: JSON.stringify({ rawTicketsText: 'New' }) },
      { method: 'GET', resource: 'tickets', id: ticket!.id, body: undefined },
      { method: 'PATCH', resource: 'tickets', id: ticket!.id, body: JSON.stringify({ status: 'done' }) },
      { method: 'DELETE', resource: 'tickets', id: ticket!.id, body: undefined },
      { method: 'POST', resource: 'tickets', id: ticket!.id, tail: '/ai/notes', body: undefined },
      { method: 'POST', resource: 'tickets', id: ticket!.id, tail: '/ai/questions', body: undefined },
    ];

    expect((await app.request('/api/exams')).status).toBe(401);
    expect((await app.request('/api/exams', { headers: bearer(owner.accessToken) })).status).toBe(200);
    for (const { method, resource, id, body, tail = '' } of requests) {
      const request = (key: string, token?: string) => app.request(`/api/${resource}/${key}${tail}`, {
        method,
        body,
        headers: { ...(token ? bearer(token) : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      });
      expect((await request(id)).status).toBe(401);
      expect((await request('not-a-uuid', owner.accessToken)).status).toBe(400);
      const forbidden = await request(id, visitor.accessToken);
      expect(forbidden.status).toBe(403);
      expect(await forbidden.json()).toEqual({ code: 'FORBIDDEN' });
      const missing = await request(randomUUID(), owner.accessToken);
      expect(missing.status).toBe(404);
      expect(await missing.json()).toEqual({ code: 'NOT_FOUND' });
    }

    const getExam = (id: string) => app.request(`/api/exams/${id}`, { headers: bearer(owner.accessToken) });
    const empty = await getExam(emptyExam!.id);
    expect(empty.status).toBe(200);
    expect(ExamDetailsResponseSchema.parse(await empty.json())).toMatchObject({ tickets: [], progressPercent: 0 });

    const initial = await getExam(exam!.id);
    expect(initial.status).toBe(200);
    expect(initial.headers.get('Cache-Control')).toBe('no-store');
    const before = ExamDetailsResponseSchema.parse(await initial.json());
    expect(before).toMatchObject({ exam: { id: exam!.id, userId: owner.user.id }, progressPercent: 0, daysLeft: 0 });
    expect(before.tickets.map(({ orderIndex, status }) => [orderIndex, status])).toEqual([[0, 'repeat'], [1, 'not_started']]);

    const patch = await app.request(`/api/tickets/${ticket!.id}`, {
      method: 'PATCH',
      headers: { ...bearer(owner.accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    expect(patch.status).toBe(200);
    const { ticket: saved } = UpdateTicketStatusResponseSchema.parse(await patch.json());
    expect(saved).toMatchObject({ id: ticket!.id, status: 'done' });
    expect(Date.parse(saved.updatedAt)).toBeGreaterThan(Date.parse(before.tickets[1]!.updatedAt));

    const reloaded = await getExam(exam!.id);
    expect(reloaded.status).toBe(200);
    expect(ExamDetailsResponseSchema.parse(await reloaded.json())).toMatchObject({
      tickets: [before.tickets[0], saved], progressPercent: 50, daysLeft: 0,
    });
  });

  it('updates individual exam fields and returns the persisted sharing state', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [exam] = await db.insert(exams).values({
      userId: owner.user.id, title: 'Calculus', examDate: '2027-01-15',
    }).returning();
    const path = `/exams/${exam!.id}`;
    const patch = (body: unknown) => trackerRequest('PATCH', path, owner.accessToken, body);

    for (const invalid of [{}, { title: ' ' }, { examDate: '2027-02-29' }]) {
      const response = await patch(invalid);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ code: 'INVALID_INPUT' });
    }

    const renamed = await patch({ title: '  Linear Algebra  ' });
    expect(renamed.status).toBe(200);
    expect(UpdateExamResponseSchema.parse(await renamed.json())).toEqual({
      ...exam, title: 'Linear Algebra', createdAt: exam!.createdAt.toISOString(), shareToken: null, isShared: false,
    });

    const shareToken = randomBytes(24).toString('base64url');
    await db.update(exams).set({ shareToken }).where(eq(exams.id, exam!.id));
    const moved = await patch({ examDate: '2027-02-12' });
    expect(moved.status).toBe(200);
    expect(UpdateExamResponseSchema.parse(await moved.json())).toMatchObject({
      title: 'Linear Algebra', examDate: '2027-02-12', shareToken, isShared: true,
    });
    const details = await trackerRequest('GET', path, owner.accessToken);
    expect(ExamDetailsResponseSchema.parse(await details.json()).exam.shareToken).toBe(shareToken);
  });

  it('persists full ticket content, supports clearing it, and preserves the status-only response', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [exam] = await db.insert(exams).values({
      userId: owner.user.id, title: 'Calculus', examDate: '2027-01-15',
    }).returning({ id: exams.id });
    const [ticket] = await db.insert(tickets).values({
      examId: exam!.id, title: 'Integrals', orderIndex: 1, updatedAt: new Date('2000-01-01T00:00:00Z'),
    }).returning();
    const path = `/tickets/${ticket!.id}`;
    const request = (method: string, body?: unknown) => trackerRequest(method, path, owner.accessToken, body);
    const notes = 'я'.repeat(20_000);
    const selfCheckItems = Array.from({ length: 30 }, () => ({
      id: randomUUID(), question: 'д'.repeat(500), answer: 'а'.repeat(2000),
    }));

    for (const invalid of [{}, { notes: notes + 'я' }, { selfCheckItems: [...selfCheckItems, selfCheckItems[0]] }]) {
      const response = await request('PATCH', invalid);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ code: 'INVALID_INPUT' });
    }

    const content = { title: 'Definite integrals', notes, selfCheckItems };
    const patch = await request('PATCH', content);
    expect(patch.status).toBe(200);
    const { ticket: saved } = UpdateTicketResponseSchema.parse(await patch.json());
    expect(saved).toMatchObject({ ...content, id: ticket!.id, status: 'not_started' });
    expect(Date.parse(saved.updatedAt)).toBeGreaterThan(ticket!.updatedAt.getTime());
    const get = await request('GET');
    expect(get.status).toBe(200);
    expect(TicketDetailsSchema.parse(await get.json())).toEqual(saved);

    const legacy = await request('PATCH', { status: 'done' });
    expect(legacy.status).toBe(200);
    const legacyBody = await legacy.json();
    expect(legacyBody.ticket.status).toBe('done');
    expect(legacyBody).toEqual(UpdateTicketStatusResponseSchema.parse(legacyBody));
    expect(TicketDetailsSchema.parse(await (await request('GET')).json())).toMatchObject({ ...content, status: 'done' });

    const cleared = await request('PATCH', { notes: '', selfCheckItems: [] });
    expect(cleared.status).toBe(200);
    expect(UpdateTicketResponseSchema.parse(await cleared.json()).ticket)
      .toMatchObject({ title: content.title, status: 'done', notes: '', selfCheckItems: [] });
  });

  it('appends parsed tickets from the current maximum and serializes append and delete operations', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [exam] = await db.insert(exams).values({
      userId: owner.user.id, title: 'Calculus', examDate: '2027-01-15',
    }).returning({ id: exams.id });
    const [first, removed, last] = await db.insert(tickets).values([
      { examId: exam!.id, title: 'Limits', orderIndex: 1 },
      { examId: exam!.id, title: 'Derivatives', orderIndex: 3 },
      { examId: exam!.id, title: 'Integrals', orderIndex: 6 },
    ]).returning({ id: tickets.id });
    const append = (rawTicketsText: string) =>
      trackerRequest('POST', `/exams/${exam!.id}/tickets`, owner.accessToken, { rawTicketsText });
    const remove = (id: string) => trackerRequest('DELETE', `/tickets/${id}`, owner.accessToken);

    const empty = await append('\r\n1.\r\n*\r\n-');
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ code: 'INVALID_INPUT' });

    const appended = await append('17. Series\r\n\r\n- Series');
    expect(appended.status).toBe(201);
    expect(AppendTicketsResponseSchema.parse(await appended.json()).tickets).toMatchObject([
      { title: 'Series', orderIndex: 7, status: 'not_started', notes: '', selfCheckItems: [] },
      { title: 'Series', orderIndex: 8, status: 'not_started', notes: '', selfCheckItems: [] },
    ]);

    const [deleted, appendA, appendB] = await Promise.all([remove(removed!.id), append('A\nB'), append('C\nD')]);
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');
    expect(appendA.status).toBe(201);
    expect(appendB.status).toBe(201);
    expect((await remove(removed!.id)).status).toBe(404);

    const response = await trackerRequest('GET', `/exams/${exam!.id}`, owner.accessToken);
    const result = ExamDetailsResponseSchema.parse(await response.json()).tickets;
    expect(result.map(({ orderIndex }) => orderIndex)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(result.slice(0, 4).map(({ title }) => title)).toEqual(['Limits', 'Integrals', 'Series', 'Series']);
    expect(result.slice(0, 2).map(({ id }) => id)).toEqual([first!.id, last!.id]);
    expect(result.slice(4).map(({ title }) => title).join('')).toMatch(/^(ABCD|CDAB)$/);
  });

  it('deletes only the requested exam and its tickets', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [removed, retained] = await db.insert(exams).values([
      { userId: owner.user.id, title: 'Exam to delete', examDate: '2027-01-15' },
      { userId: owner.user.id, title: 'Exam to keep', examDate: '2027-01-15' },
    ]).returning({ id: exams.id });
    await db.insert(tickets).values([
      { examId: removed!.id, title: 'Ticket to delete', orderIndex: 1 },
      { examId: retained!.id, title: 'Ticket to keep', orderIndex: 1 },
    ]);

    const headers = bearer(owner.accessToken);
    const path = `/api/exams/${removed!.id}`;
    const response = await app.request(path, { method: 'DELETE', headers });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(await db.select().from(tickets).where(eq(tickets.examId, removed!.id))).toEqual([]);

    const repeated = await app.request(path, { method: 'DELETE', headers });
    expect(repeated.status).toBe(404);
    expect(await repeated.json()).toEqual({ code: 'NOT_FOUND' });
    const remaining = await app.request(`/api/exams/${retained!.id}`, { headers });
    expect(remaining.status).toBe(200);
    expect(ExamDetailsResponseSchema.parse(await remaining.json()).tickets)
      .toEqual([expect.objectContaining({ title: 'Ticket to keep' })]);
  });

  async function createAiTicket() {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const [exam] = await db.insert(exams).values({
      userId: owner.user.id, title: 'Calculus', examDate: '2027-01-15',
    }).returning();
    const item = { id: randomUUID(), question: 'Existing question', answer: 'Existing answer' };
    const [ticket] = await db.insert(tickets).values({
      examId: exam!.id, title: 'Integrals', orderIndex: 1, notes: 'Original notes', selfCheckItems: [item],
    }).returning();
    return { owner, ticket: ticket!, item };
  }

  it('generates, replaces and appends content in mock mode with a shared daily budget', async () => {
    const { owner, ticket, item } = await createAiTicket();
    const notesPath = `/tickets/${ticket.id}/ai/notes`;
    const status = () => trackerRequest('GET', '/ai/status', owner.accessToken);
    const request = (path: string, body?: unknown) => trackerRequest('POST', path, owner.accessToken, body);
    expect((await app.request('/api/ai/status')).status).toBe(401);
    expect(AiStatusResponseSchema.parse(await (await status()).json()))
      .toEqual({ provider: 'mock', enabled: true, dailyLimit: 3, remainingToday: 3 });
    expect((await request(notesPath, { mode: 'merge' })).status).toBe(400);

    const replaced = await request(notesPath);
    expect(replaced.status).toBe(200);
    const initial = AiTicketResponseSchema.parse(await replaced.json());
    expect(initial.remainingToday).toBe(2);
    expect(initial.ticket.notes).toContain('# Integrals');
    expect(initial.ticket.notes).not.toContain('Original notes');

    const appended = await request(notesPath, { mode: 'append' });
    expect(appended.status).toBe(200);
    const afterAppend = AiTicketResponseSchema.parse(await appended.json());
    expect(afterAppend.remainingToday).toBe(1);
    expect(afterAppend.ticket.notes).toBe(`${initial.ticket.notes}\n\n${initial.ticket.notes}`);

    const questions = await request(`/tickets/${ticket.id}/ai/questions`);
    expect(questions.status).toBe(200);
    const afterQuestions = AiTicketResponseSchema.parse(await questions.json());
    expect(afterQuestions.remainingToday).toBe(0);
    expect(afterQuestions.ticket.selfCheckItems).toHaveLength(4);
    expect(afterQuestions.ticket.selfCheckItems[0]).toEqual(item);
    expect(new Set(afterQuestions.ticket.selfCheckItems.map(({ id }) => id)).size).toBe(4);
    const limited = await request(notesPath);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ code: 'AI_RATE_LIMITED' });
    expect(TicketDetailsSchema.parse(await (await trackerRequest('GET', `/tickets/${ticket.id}`, owner.accessToken)).json()))
      .toEqual(afterQuestions.ticket);
  });

  it('returns disabled without a key and reports an upstream failure without changing the ticket', async () => {
    const { owner, ticket } = await createAiTicket();
    const headers = bearer(owner.accessToken);
    const path = `/api/tickets/${ticket.id}/ai/notes`;
    const disabled = appWithAi(createAiConfig({ AI_PROVIDER: 'openrouter' }));
    expect(AiStatusResponseSchema.parse(await (await disabled.request('/api/ai/status', { headers })).json()))
      .toEqual({ provider: 'openrouter', enabled: false, dailyLimit: 20, remainingToday: 20 });
    const unavailable = await disabled.request(path, { method: 'POST', headers });
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ code: 'AI_DISABLED' });

    const mock = createAiConfig({ AI_PROVIDER: 'mock' });
    const failing = appWithAi({
      ...mock,
      generator: { ...mock.generator!, async notes() { throw new Error('test upstream failure'); } },
    });
    const failure = await failing.request(path, { method: 'POST', headers });
    expect(failure.status).toBe(502);
    expect(await failure.json()).toEqual({ code: 'AI_UPSTREAM_ERROR' });
    const [stored] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(stored?.notes).toBe(ticket.notes);
    const usage = await db.select().from(aiUsage).where(eq(aiUsage.userId, owner.user.id));
    expect(usage).toHaveLength(1);
  });

  it('enforces quota across parallel requests and excludes other UTC days', async () => {
    const { owner, ticket } = await createAiTicket();
    const other = await createAiTicket();
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await db.insert(aiUsage).values([
      { userId: owner.user.id, kind: 'notes', createdAt: new Date(today.getTime() - 1) },
      { userId: other.owner.user.id, kind: 'notes', createdAt: today },
    ]);

    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      trackerRequest('POST', `/tickets/${ticket.id}/ai/notes`, owner.accessToken, { mode: 'append' })));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 200, 429, 429]);
    const [stored] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(stored?.notes.match(/# Integrals/g)).toHaveLength(3);
    const otherStatus = await trackerRequest('GET', '/ai/status', other.owner.accessToken);
    expect(AiStatusResponseSchema.parse(await otherStatus.json()).remainingToday).toBe(2);
  });

  it('preserves the ticket limits when concurrent generations compete for the last question slots', async () => {
    const { owner, ticket, item } = await createAiTicket();
    const existing = Array.from({ length: 26 }, () => ({ ...item, id: randomUUID() }));
    const fullNotes = 'x'.repeat(20_000);
    await db.update(tickets).set({ selfCheckItems: existing, notes: fullNotes }).where(eq(tickets.id, ticket.id));

    const tooManyNotes = await trackerRequest(
      'POST', `/tickets/${ticket.id}/ai/notes`, owner.accessToken, { mode: 'append' },
    );
    expect(tooManyNotes.status).toBe(400);
    const responses = await Promise.all(Array.from({ length: 2 }, () =>
      trackerRequest('POST', `/tickets/${ticket.id}/ai/questions`, owner.accessToken)));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
    const [stored] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(stored?.notes).toBe(fullNotes);
    expect(stored?.selfCheckItems).toHaveLength(29);
    expect(stored?.selfCheckItems.slice(0, 26)).toEqual(existing);
  });

  it('shares an exam without owner statuses and revokes the public link', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const visitor = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const created = await app.request('/api/exams', {
      method: 'POST',
      headers: { ...bearer(owner.accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Shared exam',
        examDate: '2027-01-15',
        rawTicketsText: '1. Limits\n2. Derivatives',
      }),
    });
    const { exam } = CreateExamResponseSchema.parse(await created.json());
    const question = {
      id: randomUUID(),
      question: 'Что такое предел?',
      answer: 'Значение, к которому стремится функция.',
    };
    await db.update(tickets).set({ status: 'done', notes: '# План', selfCheckItems: [question] })
      .where(eq(tickets.examId, exam.id));

    const share = (token?: string) => app.request(`/api/exams/${exam.id}/share`, {
      method: 'POST',
      headers: token ? bearer(token) : {},
    });
    expect((await share()).status).toBe(401);
    expect((await share(visitor.accessToken)).status).toBe(403);

    const enabled = await share(owner.accessToken);
    expect(enabled.status).toBe(200);
    expect(enabled.headers.get('Cache-Control')).toBe('no-store');
    const { shareToken } = ShareTokenResponseSchema.parse(await enabled.json());
    expect(shareToken.length).toBeGreaterThanOrEqual(24);
    expect(ShareTokenResponseSchema.parse(await (await share(owner.accessToken)).json()).shareToken).toBe(shareToken);
    expect(ExamDetailsResponseSchema.parse(await (await app.request(`/api/exams/${exam.id}`, {
      headers: bearer(owner.accessToken),
    })).json()).exam.shareToken).toBe(shareToken);

    const publicExam = await app.request(`/api/share/${shareToken}`);
    expect(publicExam.status).toBe(200);
    expect(publicExam.headers.get('Cache-Control')).toBe('no-store');
    const body = SharedExamResponseSchema.parse(await publicExam.json());
    expect(body).toEqual({
      exam: { title: 'Shared exam', examDate: '2027-01-15', ticketCount: 2 },
      tickets: [
        { orderIndex: 1, title: 'Limits', notes: '# План', selfCheckItems: [question] },
        { orderIndex: 2, title: 'Derivatives', notes: '# План', selfCheckItems: [question] },
      ],
    });
    expect(JSON.stringify(body)).not.toContain('done');
    expect((await app.request('/api/share/missing-token')).status).toBe(404);

    const revoked = await app.request(`/api/exams/${exam.id}/share`, {
      method: 'DELETE',
      headers: bearer(owner.accessToken),
    });
    expect(revoked.status).toBe(204);
    expect(await revoked.text()).toBe('');
    expect((await app.request(`/api/share/${shareToken}`)).status).toBe(404);
    expect(ExamDetailsResponseSchema.parse(await (await app.request(`/api/exams/${exam.id}`, {
      headers: bearer(owner.accessToken),
    })).json()).exam.shareToken).toBeNull();
  });

  it('copies a shared exam with notes and keeps the copy after the link is revoked', async () => {
    const owner = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const visitor = RegisterResponseSchema.parse(await (await register(emailForTest())).json());
    const created = await app.request('/api/exams', {
      method: 'POST',
      headers: { ...bearer(owner.accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Shared exam',
        examDate: '2027-01-15',
        rawTicketsText: '1. Limits',
      }),
    });
    const { exam } = CreateExamResponseSchema.parse(await created.json());
    const question = {
      id: randomUUID(),
      question: 'Что такое предел?',
      answer: 'Значение, к которому стремится функция.',
    };
    await db.update(tickets).set({ status: 'done', notes: '# План', selfCheckItems: [question] })
      .where(eq(tickets.examId, exam.id));
    const { shareToken } = ShareTokenResponseSchema.parse(await (await app.request(`/api/exams/${exam.id}/share`, {
      method: 'POST',
      headers: bearer(owner.accessToken),
    })).json());

    const copy = (token: string, accessToken?: string) => app.request(`/api/share/${token}/copy`, {
      method: 'POST',
      headers: accessToken ? bearer(accessToken) : {},
    });
    expect((await copy(shareToken)).status).toBe(401);
    expect((await copy('missing-token', visitor.accessToken)).status).toBe(404);

    const response = await copy(shareToken, visitor.accessToken);
    expect(response.status).toBe(201);
    const { examId } = CopySharedExamResponseSchema.parse(await response.json());
    expect(examId).not.toBe(exam.id);

    const copied = ExamDetailsResponseSchema.parse(await (await app.request(`/api/exams/${examId}`, {
      headers: bearer(visitor.accessToken),
    })).json());
    expect(copied.exam).toMatchObject({
      userId: visitor.user.id, title: 'Shared exam', examDate: '2027-01-15', shareToken: null,
    });
    expect(copied.tickets).toEqual([expect.objectContaining({ title: 'Limits', status: 'not_started' })]);
    const [stored] = await db.select({
      notes: tickets.notes,
      selfCheckItems: tickets.selfCheckItems,
      status: tickets.status,
    }).from(tickets).where(eq(tickets.examId, examId));
    expect(stored).toEqual({ notes: '# План', selfCheckItems: [question], status: 'not_started' });

    await app.request(`/api/exams/${exam.id}/share`, { method: 'DELETE', headers: bearer(owner.accessToken) });
    expect((await app.request(`/api/share/${shareToken}`)).status).toBe(404);
    expect((await app.request(`/api/exams/${examId}`, { headers: bearer(visitor.accessToken) })).status).toBe(200);
    const [original] = await db.select({ status: tickets.status }).from(tickets).where(eq(tickets.examId, exam.id));
    expect(original?.status).toBe('done');
  });
});
