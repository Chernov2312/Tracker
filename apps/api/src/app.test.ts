import { HealthResponseSchema, RegisterResponseSchema } from '@tracker/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AiService } from './ai/service.js';
import { createApp } from './app.js';
import type { AuthService } from './auth/service.js';
import type { TrackerStore } from './tracker/postgresStore.js';

const register = vi.fn<AuthService['register']>();
const refresh = vi.fn<AuthService['refresh']>();
const login = vi.fn<AuthService['login']>();
const logout = vi.fn<AuthService['logout']>();
const authenticate = vi.fn<AuthService['authenticate']>();
const examOwner = vi.fn();
const ticketOwner = vi.fn();
const findExam = vi.fn<TrackerStore['findExam']>();
const deleteExam = vi.fn<TrackerStore['deleteExam']>();
const updateTicketStatus = vi.fn<TrackerStore['updateTicketStatus']>();
const listExams = vi.fn<TrackerStore['listExams']>();
const createExam = vi.fn<TrackerStore['createExam']>();
const updateExam = vi.fn<TrackerStore['updateExam']>();
const appendTickets = vi.fn<TrackerStore['appendTickets']>();
const findTicket = vi.fn<TrackerStore['findTicket']>();
const updateTicket = vi.fn<TrackerStore['updateTicket']>();
const deleteTicket = vi.fn<TrackerStore['deleteTicket']>();
const enableShare = vi.fn<TrackerStore['enableShare']>();
const disableShare = vi.fn<TrackerStore['disableShare']>();
const findSharedExam = vi.fn<TrackerStore['findSharedExam']>();
const copySharedExam = vi.fn<TrackerStore['copySharedExam']>();
const aiStatus = vi.fn<AiService['status']>();
const aiGenerate = vi.fn<AiService['generate']>();
const app = createApp(
  { register, refresh, login, logout, authenticate },
  { exam: examOwner, ticket: ticketOwner },
  {
    findExam, updateTicketStatus, listExams, createExam, deleteExam, updateExam, appendTickets, findTicket, updateTicket, deleteTicket,
    enableShare, disableShare, findSharedExam, copySharedExam,
  },
  { status: aiStatus, generate: aiGenerate },
);

describe('GET /api/health', () => {
  it('returns HTTP 200 and the shared health response', async () => {
    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json())).toEqual({ ok: true });
  });
});

describe('Swagger API', () => {
  it('serves the OpenAPI contract for the implemented routes', async () => {
    const response = await app.request('/api/openapi.json');
    expect(response.status).toBe(200);
    const document = await response.json();

    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual([
      '/api/ai/status',
      '/api/auth/login', '/api/auth/logout', '/api/auth/me', '/api/auth/refresh', '/api/auth/register',
      '/api/exams', '/api/exams/{id}', '/api/exams/{id}/share', '/api/exams/{id}/tickets', '/api/health',
      '/api/share/{token}', '/api/share/{token}/copy', '/api/tickets/{id}',
      '/api/tickets/{id}/ai/notes', '/api/tickets/{id}/ai/questions',
    ]);
    expect(document.paths['/api/auth/register'].post.responses['201'].headers).toHaveProperty('Set-Cookie');
    expect(document.paths['/api/auth/refresh'].post.security).toEqual([{ refreshCookie: [] }]);
    expect(document.paths['/api/auth/logout'].post.security).toContainEqual({});
    expect(document.paths['/api/auth/logout'].post.responses['204']).not.toHaveProperty('content');
    expect(document.paths['/api/auth/me'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(document.paths['/api/exams'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(document.paths['/api/exams'].post.responses)).toEqual(['201', '400', '401', '413']);
    expect(document.paths['/api/exams/{id}'].get.parameters[0]).toMatchObject({
      name: 'id', in: 'path', required: true, schema: { format: 'uuid' },
    });
    const removeExam = document.paths['/api/exams/{id}'].delete;
    expect(removeExam.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(removeExam.responses)).toEqual(['204', '400', '401', '403', '404']);
    expect(removeExam.responses['204']).not.toHaveProperty('content');
    const editExam = document.paths['/api/exams/{id}'].patch;
    const append = document.paths['/api/exams/{id}/tickets'].post;
    const { get: getTicket, patch, delete: deleteTicket } = document.paths['/api/tickets/{id}'];
    for (const [operation, status] of [
      [editExam, '200'], [append, '201'], [getTicket, '200'], [patch, '200'], [deleteTicket, '204'],
    ]) {
      expect(operation.security).toEqual([{ bearerAuth: [] }]);
      expect(Object.keys(operation.responses)).toEqual(expect.arrayContaining([status, '400', '401', '403', '404']));
    }
    expect(deleteTicket.responses['204']).not.toHaveProperty('content');
    expect(Object.keys(patch.responses)).toEqual(['200', '400', '401', '403', '404', '413']);
    const schemas = document.components.schemas;
    expect(schemas.UpdateTicket.properties.status.enum).toEqual(['not_started', 'in_progress', 'repeat', 'done']);
    expect(schemas.UpdateTicket.properties.notes.maxLength).toBe(20_000);
    expect(schemas.UpdateTicket.properties.selfCheckItems.maxItems).toBe(30);
    expect(schemas.UpdateExam.anyOf).toContainEqual({ required: ['title'] });
    expect(schemas.TicketUpdateResult.oneOf).toHaveLength(2);
    expect(document.paths['/api/ai/status'].get.security).toEqual([{ bearerAuth: [] }]);
    const generateNotes = document.paths['/api/tickets/{id}/ai/notes'].post;
    const generateQuestions = document.paths['/api/tickets/{id}/ai/questions'].post;
    expect(generateNotes.requestBody.required).toBe(false);
    expect(schemas.AiNotesRequest.properties.mode.default).toBe('replace');
    for (const operation of [generateNotes, generateQuestions]) {
      expect(operation.security).toEqual([{ bearerAuth: [] }]);
      expect(Object.keys(operation.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '403', '404', '429', '502', '503']));
    }
    expect(document.components.securitySchemes.refreshCookie).toMatchObject({
      type: 'apiKey', in: 'cookie', name: '__Host-tracker-refresh',
    });
  });

  it('serves Swagger UI and its assets from the API origin', async () => {
    const response = await app.request('/api/docs');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/html');
    const html = await response.text();
    expect(html).toContain('/api/openapi.json');
    expect(html).toContain('/api/docs/swagger-ui.css');
    expect(html).toContain('/api/docs/swagger-ui-bundle.js');

    const css = await app.request('/api/docs/swagger-ui.css');
    expect(css.status).toBe(200);
    expect(css.headers.get('Content-Type')).toContain('text/css');
    await css.body?.cancel();
    const bundle = await app.request('/api/docs/swagger-ui-bundle.js');
    expect(bundle.status).toBe(200);
    expect(bundle.headers.get('Content-Type')).toContain('javascript');
    await bundle.body?.cancel();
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

describe('/api tracker', () => {
  const user = {
    id: '2e77204d-e199-423c-8974-b1bd378b0712',
    email: 'student@example.com',
    createdAt: '2026-12-02T00:00:00.000Z',
  };
  const exam = {
    id: 'd70d52c6-f049-4ed3-a561-1386c55046d7',
    userId: user.id,
    title: 'Test exam',
    examDate: '2026-12-05',
    createdAt: user.createdAt,
  };
  const ticket = {
    id: '0c03b005-7fd0-4643-a45d-742d617d6c0d',
    examId: exam.id,
    title: 'Test ticket',
    orderIndex: 0,
    status: 'done',
    updatedAt: user.createdAt,
  } as const;
  const bearer = { Authorization: 'Bearer access-token' };

  const postExam = (body: string, headers: Record<string, string> = bearer) => app.request('/api/exams', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body,
  });

  it('requires authentication to list or create exams', async () => {
    expect((await app.request('/api/exams')).status).toBe(401);
    expect((await postExam('{}', {})).status).toBe(401);
  });

  it('lists exams for the current user', async () => {
    authenticate.mockResolvedValueOnce(user);
    listExams.mockResolvedValueOnce([exam]);

    const response = await app.request('/api/exams', { headers: bearer });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ exams: [exam] });
    expect(listExams).toHaveBeenLastCalledWith(user.id);
  });

  it('creates an exam with 25 ordered tickets and uses the authenticated owner', async () => {
    authenticate.mockResolvedValueOnce(user);
    createExam.mockResolvedValueOnce(exam);
    const questions = Array.from({ length: 25 }, (_, index) => `${index + 9}) Question ${index + 1}`);
    const response = await postExam(JSON.stringify({
      title: ` ${exam.title} `, examDate: exam.examDate, userId: ticket.id,
      rawTicketsText: ['  ', ...questions, '50.'].join('\r\n'),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ exam });
    expect(createExam).toHaveBeenLastCalledWith(user.id, { title: exam.title, examDate: exam.examDate },
      questions.map((_, index) => ({ orderIndex: index + 1, title: `Question ${index + 1}` })));
  });

  it.each([
    ['malformed JSON', '{', 400],
    ['an empty parsed list', JSON.stringify({ title: 'Math', examDate: '2026-12-05', rawTicketsText: '1.\n-\n*' }), 400],
    ['an invalid date', JSON.stringify({ title: 'Math', examDate: '2026-02-29', rawTicketsText: 'Question' }), 400],
    ['a null character', JSON.stringify({ title: 'Math', examDate: '2026-12-05', rawTicketsText: 'A\0B' }), 400],
    ['a body over 16 KiB', JSON.stringify({ title: 'Math', examDate: '2026-12-05', rawTicketsText: 'é'.repeat(8192) }), 413],
  ])('rejects %s when creating an exam', async (_name, body, status) => {
    authenticate.mockResolvedValueOnce(user);
    createExam.mockClear();

    const response = await postExam(body);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ code: 'INVALID_INPUT' });
    expect(createExam).not.toHaveBeenCalled();
  });

  it.each([
    [true, 204, ''],
    [false, 404, '{"code":"NOT_FOUND"}'],
  ])('returns the delete result (store returned %s)', async (deleted, status, body) => {
    authenticate.mockResolvedValueOnce(user);
    examOwner.mockResolvedValueOnce(user.id);
    deleteExam.mockResolvedValueOnce(deleted);

    const response = await app.request(`/api/exams/${exam.id}`, { method: 'DELETE', headers: bearer });

    expect(response.status).toBe(status);
    expect(await response.text()).toBe(body);
    expect(deleteExam).toHaveBeenLastCalledWith(user.id, exam.id);
  });

  it('rounds progress and counts calendar days from UTC midnight', async () => {
    vi.setSystemTime(new Date('2026-12-03T23:59:00Z'));
    try {
      authenticate.mockResolvedValueOnce(user);
      examOwner.mockResolvedValueOnce(user.id);
      const tickets = [ticket, { ...ticket, status: 'repeat' as const }, { ...ticket, status: 'in_progress' as const }];
      findExam.mockResolvedValueOnce({ exam, tickets });

      const response = await app.request(`/api/exams/${exam.id}`, { headers: bearer });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ exam, tickets, progressPercent: 33, daysLeft: 2 });
      expect(findExam).toHaveBeenLastCalledWith(user.id, exam.id);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['2026-12-02', '2026-12-03'])('returns zero progress and days left on %s for an empty exam', async (examDate) => {
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    try {
      authenticate.mockResolvedValueOnce(user);
      examOwner.mockResolvedValueOnce(user.id);
      const emptyExam = { ...exam, examDate };
      findExam.mockResolvedValueOnce({ exam: emptyExam, tickets: [] });

      const response = await app.request(`/api/exams/${exam.id}`, { headers: bearer });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ exam: emptyExam, tickets: [], progressPercent: 0, daysLeft: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['{', 'application/json', 400],
    ['{"status":"unknown"}', 'application/json', 400],
    ['{"status":"done"}', 'text/plain', 400],
    [JSON.stringify({ status: 'done', padding: 'x'.repeat(16 * 1024) }), 'application/json', 413],
    [JSON.stringify({ notes: 'x'.repeat(1024 * 1024) }), 'application/json', 413],
  ])('rejects malformed or oversized ticket updates before saving', async (body, contentType, status) => {
    authenticate.mockResolvedValueOnce(user);
    ticketOwner.mockResolvedValueOnce(user.id);

    const response = await app.request(`/api/tickets/${ticket.id}`, {
      method: 'PATCH', headers: { ...bearer, 'Content-Type': contentType }, body,
    });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ code: 'INVALID_INPUT' });
    expect(updateTicketStatus).not.toHaveBeenCalled();
    expect(updateTicket).not.toHaveBeenCalled();
  });
});
