import { AppendTicketsSchema, CreateExamSchema, parseTicketsText, UpdateExamSchema, UpdateTicketSchema } from '@tracker/shared';
import type {
  AppendTicketsResponse, CopySharedExamResponse, CreateExamResponse, ExamDetailsResponse, ListExamsResponse, ResourceAccessError,
  SharedExamResponse, ShareTokenResponse, TicketDetails, UpdateExamResponse, UpdateTicketResponse, UpdateTicketStatusResponse,
} from '@tracker/shared';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AuthEnv } from '../auth/access.js';
import type { TrackerStore } from './postgresStore.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const JSON_BODY_LIMIT = 16 * 1024;
const TICKET_CONTENT_BODY_LIMIT = 1024 * 1024;

const bodyTooLarge = (c: Context<AuthEnv>) => c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 413);

async function readJson(c: Context<AuthEnv>): Promise<unknown> {
  const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  return contentType === 'application/json' ? c.req.json().catch(() => undefined) : undefined;
}

export function createTrackerRoutes(store: TrackerStore) {
  const tracker = new Hono<AuthEnv>();

  const limitJsonBody = bodyLimit({ maxSize: JSON_BODY_LIMIT, onError: bodyTooLarge });
  const limitTicketBody = bodyLimit({ maxSize: TICKET_CONTENT_BODY_LIMIT, onError: bodyTooLarge });

  tracker.get('/exams', async (c) => {
    const exams = await store.listExams(c.get('currentUser').id);
    c.header('Cache-Control', 'no-store');
    return c.json<ListExamsResponse>({ exams });
  });

  tracker.post('/exams', limitJsonBody, async (c) => {
    const input = CreateExamSchema.safeParse(await readJson(c));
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

  tracker.patch('/exams/:id', limitJsonBody, async (c) => {
    const input = UpdateExamSchema.safeParse(await readJson(c));
    if (!input.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const exam = await store.updateExam(c.get('currentUser').id, c.req.param('id'), input.data);
    if (!exam) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<UpdateExamResponse>(exam);
  });

  tracker.delete('/exams/:id', async (c) => {
    const deleted = await store.deleteExam(c.get('currentUser').id, c.req.param('id'));
    if (!deleted) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    return c.body(null, 204);
  });

  tracker.post('/exams/:id/share', async (c) => {
    const shareToken = await store.enableShare(c.get('currentUser').id, c.req.param('id'));
    if (!shareToken) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<ShareTokenResponse>({ shareToken });
  });

  tracker.delete('/exams/:id/share', async (c) => {
    const disabled = await store.disableShare(c.get('currentUser').id, c.req.param('id'));
    if (!disabled) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    return c.body(null, 204);
  });

  tracker.post('/share/:token/copy', async (c) => {
    const examId = await store.copySharedExam(c.get('currentUser').id, c.req.param('token'));
    if (!examId) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<CopySharedExamResponse>({ examId }, 201);
  });

  tracker.get('/share/:token', async (c) => {
    const shared = await store.findSharedExam(c.req.param('token'));
    if (!shared) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<SharedExamResponse>(shared);
  });

  tracker.post('/exams/:id/tickets', limitJsonBody, async (c) => {
    const input = AppendTicketsSchema.safeParse(await readJson(c));
    if (!input.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const parsedTickets = parseTicketsText(input.data.rawTicketsText);
    if (parsedTickets.length === 0) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const tickets = await store.appendTickets(c.get('currentUser').id, c.req.param('id'), parsedTickets);
    if (!tickets) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<AppendTicketsResponse>({ tickets }, 201);
  });

  tracker.get('/tickets/:id', async (c) => {
    const ticket = await store.findTicket(c.get('currentUser').id, c.req.param('id'));
    if (!ticket) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<TicketDetails>(ticket);
  });

  tracker.patch('/tickets/:id', limitTicketBody, async (c) => {
    // Keep the original byte limit for requests without ticket content fields.
    const raw = await c.req.arrayBuffer().catch(() => undefined);
    const body = await readJson(c);
    const editsContent = typeof body === 'object' && body !== null
      && Object.keys(UpdateTicketSchema.shape).some((field) => field !== 'status' && Object.hasOwn(body, field));
    if (!editsContent && raw && raw.byteLength > JSON_BODY_LIMIT) return bodyTooLarge(c);

    const input = UpdateTicketSchema.safeParse(body);
    if (!input.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const userId = c.get('currentUser').id;
    const ticketId = c.req.param('id');
    if (!editsContent && input.data.status !== undefined) {
      const ticket = await store.updateTicketStatus(userId, ticketId, input.data.status);
      if (!ticket) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

      return c.json<UpdateTicketStatusResponse>({ ticket });
    }

    const ticket = await store.updateTicket(userId, ticketId, input.data);
    if (!ticket) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    c.header('Cache-Control', 'no-store');
    return c.json<UpdateTicketResponse>({ ticket });
  });

  tracker.delete('/tickets/:id', async (c) => {
    const deleted = await store.deleteTicket(c.get('currentUser').id, c.req.param('id'));
    if (!deleted) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);

    return c.body(null, 204);
  });

  return tracker;
}
