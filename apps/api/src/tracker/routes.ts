import { CreateExamSchema, parseTicketsText, UpdateTicketStatusSchema } from '@tracker/shared';
import type {
  CreateExamResponse, ExamDetailsResponse, ListExamsResponse, ResourceAccessError, UpdateTicketStatusResponse,
} from '@tracker/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AuthEnv } from '../auth/access.js';
import type { TrackerStore } from './postgresStore.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function createTrackerRoutes(store: TrackerStore) {
  const tracker = new Hono<AuthEnv>();

  const limitJsonBody = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 413),
  });

  tracker.get('/exams', async (c) => {
    const exams = await store.listExams(c.get('currentUser').id);
    c.header('Cache-Control', 'no-store');
    return c.json<ListExamsResponse>({ exams });
  });

  tracker.post('/exams', limitJsonBody, async (c) => {
    const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const input = CreateExamSchema.safeParse(await c.req.json().catch(() => undefined));
    if (!input.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const { title, examDate, rawTicketsText } = input.data;
    const tickets = parseTicketsText(rawTicketsText);
    if (tickets.length === 0) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const exam = await store.createExam(c.get('currentUser').id, { title, examDate }, tickets);
    c.header('Cache-Control', 'no-store');
    return c.json<CreateExamResponse>({ exam }, 201);
  });

  tracker.get('/exams/:id', async (c) => {
    const details = await store.findExam(c.get('currentUser').id, c.req.param('id'));
    if (!details) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    const { exam, tickets } = details;
    const doneTickets = tickets.filter((ticket) => ticket.status === 'done').length;
    const progressPercent = tickets.length === 0 ? 0 : Math.round((doneTickets / tickets.length) * 100);
    const today = new Date().toISOString().slice(0, 10);
    const daysLeft = Math.max(0, (Date.parse(exam.examDate) - Date.parse(today)) / MILLISECONDS_PER_DAY);

    c.header('Cache-Control', 'no-store');
    return c.json<ExamDetailsResponse>({ exam, tickets, progressPercent, daysLeft });
  });

  tracker.patch('/tickets/:id', limitJsonBody, async (c) => {
    const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const status = UpdateTicketStatusSchema.safeParse(await c.req.json().catch(() => undefined));
    if (!status.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const ticket = await store.updateTicketStatus(c.get('currentUser').id, c.req.param('id'), status.data.status);
    if (!ticket) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    return c.json<UpdateTicketStatusResponse>({ ticket });
  });

  tracker.delete('/exams/:id', async (c) => {
    const deleted = await store.deleteExam(c.get('currentUser').id, c.req.param('id'));
    if (!deleted) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    return c.body(null, 204);
  });

  return tracker;
}
