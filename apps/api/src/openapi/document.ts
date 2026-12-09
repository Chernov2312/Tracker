import {
  AiNotesRequestSchema, AiStatusResponseSchema, AiTicketResponseSchema,
  AppendTicketsResponseSchema, AppendTicketsSchema, AuthErrorSchema, CreateExamResponseSchema, CreateExamSchema, ExamDetailsResponseSchema,
  CopySharedExamResponseSchema, SharedExamResponseSchema, ShareTokenResponseSchema,
  HealthResponseSchema, ListExamsResponseSchema, LoginSchema, MeResponseSchema,
  RefreshResponseSchema, RegisterResponseSchema, RegisterSchema, ResourceIdSchema, TicketDetailsSchema,
  UpdateExamResponseSchema, UpdateExamSchema, UpdateTicketResponseSchema, UpdateTicketSchema, UpdateTicketStatusResponseSchema,
  type AiError, type AuthError, type ResourceAccessError,
} from '@tracker/shared';
import { z } from 'zod';
import { REFRESH_COOKIE } from '../auth/routes.js';

const schemas = {
  HealthResponse: z.toJSONSchema(HealthResponseSchema),
  Register: z.toJSONSchema(RegisterSchema, { io: 'input' }),
  Login: z.toJSONSchema(LoginSchema, { io: 'input' }),
  AuthSession: z.toJSONSchema(RegisterResponseSchema),
  RefreshResponse: z.toJSONSchema(RefreshResponseSchema),
  CurrentUser: z.toJSONSchema(MeResponseSchema),
  CreateExam: z.toJSONSchema(CreateExamSchema, { io: 'input' }),
  CreatedExam: z.toJSONSchema(CreateExamResponseSchema),
  ExamList: z.toJSONSchema(ListExamsResponseSchema),
  ExamDetails: z.toJSONSchema(ExamDetailsResponseSchema),
  UpdateExam: {
    ...z.toJSONSchema(UpdateExamSchema, { io: 'input' }),
    anyOf: Object.keys(UpdateExamSchema.shape).map((field) => ({ required: [field] })),
  },
  UpdatedExam: z.toJSONSchema(UpdateExamResponseSchema),
  AppendTickets: z.toJSONSchema(AppendTicketsSchema, { io: 'input' }),
  AppendedTickets: z.toJSONSchema(AppendTicketsResponseSchema),
  TicketDetails: z.toJSONSchema(TicketDetailsSchema),
  UpdateTicket: {
    ...z.toJSONSchema(UpdateTicketSchema, { io: 'input' }),
    anyOf: Object.keys(UpdateTicketSchema.shape).map((field) => ({ required: [field] })),
  },
  UpdatedTicketStatus: z.toJSONSchema(UpdateTicketStatusResponseSchema),
  UpdatedTicket: z.toJSONSchema(UpdateTicketResponseSchema),
  TicketUpdateResult: { oneOf: [
    { $ref: '#/components/schemas/UpdatedTicketStatus' },
    { $ref: '#/components/schemas/UpdatedTicket' },
  ] },
  AiStatus: z.toJSONSchema(AiStatusResponseSchema),
  AiNotesRequest: z.toJSONSchema(AiNotesRequestSchema, { io: 'input' }),
  AiTicket: z.toJSONSchema(AiTicketResponseSchema),
  ShareToken: z.toJSONSchema(ShareTokenResponseSchema),
  SharedExam: z.toJSONSchema(SharedExamResponseSchema),
  CopiedExam: z.toJSONSchema(CopySharedExamResponseSchema),
};

function jsonContent(schema: keyof typeof schemas, example?: Record<string, string>) {
  return { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` }, example } };
}

function jsonResponse(description: string, schema: keyof typeof schemas) {
  return { description, content: jsonContent(schema) };
}

function errorResponse(code: AiError['code'] | AuthError['code'] | ResourceAccessError['code'], description: string) {
  const schema = z.toJSONSchema(AuthErrorSchema.extend({ code: z.literal(code) }));
  return { description: `${code}. ${description}`, content: { 'application/json': { schema } } };
}

const noStore = {
  'Cache-Control': { schema: { type: 'string', const: 'no-store' } },
};
const refreshCookieHeader = {
  description: `Cookie ${REFRESH_COOKIE} с атрибутами HttpOnly, Secure, SameSite=Strict и Path=/.`,
  schema: { type: 'string' },
};
const sessionHeaders = { ...noStore, 'Set-Cookie': refreshCookieHeader };
const bearerAuth = [{ bearerAuth: [] }];
const refreshCookie = { refreshCookie: [] };
const bearerError = {
  ...errorResponse('UNAUTHORIZED', 'Access-токен отсутствует, недействителен или сессия отозвана.'),
  headers: {
    'WWW-Authenticate': { description: 'Предложение Bearer-аутентификации.', schema: { type: 'string' } },
  },
};
const bodyTooLarge = errorResponse('INVALID_INPUT', 'Тело запроса больше 16 КиБ.');
const authBodyErrors = {
  400: { ...errorResponse('INVALID_INPUT', 'Неверный Content-Type или тело запроса.'), headers: noStore },
  413: { ...bodyTooLarge, headers: noStore },
};
const forbiddenOrigin = {
  ...errorResponse('FORBIDDEN_ORIGIN', 'Заголовок Sec-Fetch-Site содержит same-site или cross-site.'),
  headers: noStore,
};
const trackerAccessErrors = {
  401: bearerError,
  403: errorResponse('FORBIDDEN', 'Ресурс принадлежит другому пользователю.'),
  404: errorResponse('NOT_FOUND', 'Ресурс не найден.'),
};
const credentialsExample = { email: 'student@example.com', password: 'example-password' };
const idParameter = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(ResourceIdSchema) };
const examIdParameter = { ...idParameter, description: 'UUID экзамена.' };
const ticketIdParameter = { ...idParameter, description: 'UUID билета.' };
const invalidExamId = errorResponse('INVALID_INPUT', 'Неверный UUID экзамена.');
const invalidTicketId = errorResponse('INVALID_INPUT', 'Неверный UUID билета.');
const aiGenerationResponses = {
  200: { ...jsonResponse('Билет с сохранённым контентом и остаток дневного лимита.', 'AiTicket'), headers: noStore },
  ...trackerAccessErrors,
  429: errorResponse('AI_RATE_LIMITED', 'Исчерпан дневной лимит пользователя.'),
  502: errorResponse('AI_UPSTREAM_ERROR', 'Провайдер не ответил вовремя или вернул ошибку либо неверный формат.'),
  503: errorResponse('AI_DISABLED', 'Генерация отключена или отсутствует ключ OpenRouter.'),
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: { title: 'Трекер подготовки к сессии API', version: '0.1.0' },
  servers: [{ url: '/' }],
  components: {
    schemas,
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: REFRESH_COOKIE,
        description: 'Браузер отправляет cookie, полученную при входе или регистрации.',
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Сервис'], summary: 'Проверить доступность API',
        responses: { 200: jsonResponse('Сервис отвечает.', 'HealthResponse') },
      },
    },
    '/api/ai/status': {
      get: {
        tags: ['AI'], summary: 'Получить статус AI и дневной лимит', security: bearerAuth,
        responses: {
          200: { ...jsonResponse('Режим работы AI и остаток лимита за день по UTC.', 'AiStatus'), headers: noStore },
          401: bearerError,
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Авторизация'], summary: 'Создать пользователя',
        requestBody: {
          required: true,
          description: 'Email нормализуется. Пароль от 6 до 128 символов. Тело до 16 КиБ.',
          content: jsonContent('Register', credentialsExample),
        },
        responses: {
          201: { ...jsonResponse('Пользователь создан. Access JWT действует 15 минут.', 'AuthSession'), headers: sessionHeaders },
          409: { ...errorResponse('EMAIL_ALREADY_EXISTS', 'Email уже занят.'), headers: noStore },
          ...authBodyErrors,
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Авторизация'], summary: 'Войти',
        requestBody: {
          required: true,
          description: 'Email нормализуется. Пароль должен быть непустым. Тело до 16 КиБ.',
          content: jsonContent('Login', credentialsExample),
        },
        responses: {
          200: { ...jsonResponse('Создана новая сессия на 7 дней.', 'AuthSession'), headers: sessionHeaders },
          401: { ...errorResponse('INVALID_CREDENTIALS', 'Неверный email или пароль.'), headers: noStore },
          403: forbiddenOrigin,
          ...authBodyErrors,
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Авторизация'], summary: 'Обновить access-токен', security: [refreshCookie],
        description: 'Refresh-токен заменяется без продления срока сессии. Предъявление прежнего refresh-токена отзывает сессию.',
        responses: {
          200: { ...jsonResponse('Выдан новый access-токен и обновлена cookie.', 'RefreshResponse'), headers: sessionHeaders },
          401: { ...errorResponse('INVALID_REFRESH_TOKEN', 'Cookie отсутствует, токен недействителен или сессия истекла.'), headers: noStore },
          403: forbiddenOrigin,
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Авторизация'], summary: 'Получить текущего пользователя', security: bearerAuth,
        responses: {
          200: { ...jsonResponse('Пользователь активной сессии.', 'CurrentUser'), headers: noStore },
          401: { ...bearerError, headers: { ...noStore, ...bearerError.headers } },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Авторизация'], summary: 'Выйти из текущей сессии', security: [refreshCookie, {}],
        responses: {
          204: {
            description: 'Текущая cookie очищена. Повторный выход также возвращает 204.',
            headers: { ...noStore, 'Set-Cookie': { ...refreshCookieHeader, description: `Очистка cookie ${REFRESH_COOKIE}.` } },
          },
          403: forbiddenOrigin,
        },
      },
    },
    '/api/exams': {
      get: {
        tags: ['Трекер'], summary: 'Получить список своих экзаменов', security: bearerAuth,
        responses: {
          200: { ...jsonResponse('Экзамены от новых к старым.', 'ExamList'), headers: noStore },
          401: bearerError,
        },
      },
      post: {
        tags: ['Трекер'], summary: 'Создать экзамен со списком билетов', security: bearerAuth,
        requestBody: {
          required: true,
          description: 'Один билет на строку. Тело до 16 КиБ.',
          content: jsonContent('CreateExam', {
            title: 'Матанализ', examDate: '2026-12-05', rawTicketsText: '1. Предел функции\n2. Непрерывность',
          }),
        },
        responses: {
          201: { ...jsonResponse('Экзамен и билеты сохранены.', 'CreatedExam'), headers: noStore },
          400: errorResponse('INVALID_INPUT', 'Неверный Content-Type, JSON, поля или пустой список билетов.'),
          401: bearerError,
          413: bodyTooLarge,
        },
      },
    },
    '/api/exams/{id}': {
      get: {
        tags: ['Трекер'], summary: 'Получить экзамен и прогресс', security: bearerAuth,
        parameters: [examIdParameter],
        description: 'Билеты отсортированы по orderIndex. Прогресс — округлённая доля готовых билетов. Остаток дней рассчитывается по UTC.',
        responses: {
          200: { ...jsonResponse('Экзамен, билеты, процент готовности и остаток дней.', 'ExamDetails'), headers: noStore },
          400: invalidExamId,
          ...trackerAccessErrors,
        },
      },
      patch: {
        tags: ['Трекер'], summary: 'Изменить название или дату экзамена', security: bearerAuth,
        parameters: [examIdParameter],
        requestBody: {
          required: true,
          description: 'Укажите хотя бы одно поле. Тело до 16 КиБ.',
          content: jsonContent('UpdateExam', { title: 'Матанализ II' }),
        },
        responses: {
          200: { ...jsonResponse('Обновлённый экзамен и состояние шеринга.', 'UpdatedExam'), headers: noStore },
          400: errorResponse('INVALID_INPUT', 'Неверный UUID, Content-Type, JSON или поля.'),
          ...trackerAccessErrors,
          413: bodyTooLarge,
        },
      },
      delete: {
        tags: ['Трекер'], summary: 'Удалить экзамен и его билеты', security: bearerAuth,
        parameters: [examIdParameter],
        responses: {
          204: { description: 'Экзамен и его билеты удалены.' },
          400: invalidExamId,
          ...trackerAccessErrors,
        },
      },
    },
    '/api/exams/{id}/share': {
      post: {
        tags: ['Трекер'], summary: 'Включить публичную ссылку', security: bearerAuth,
        parameters: [examIdParameter],
        description: 'Если ссылка уже включена, возвращает прежний токен. Новый токен содержит не меньше 24 URL-safe символов.',
        responses: {
          200: { ...jsonResponse('Токен публичной ссылки.', 'ShareToken'), headers: noStore },
          400: invalidExamId,
          ...trackerAccessErrors,
        },
      },
      delete: {
        tags: ['Трекер'], summary: 'Выключить публичную ссылку', security: bearerAuth,
        parameters: [examIdParameter],
        responses: {
          204: { description: 'Токен сброшен. Публичная ссылка сразу перестаёт открываться.' },
          400: invalidExamId,
          ...trackerAccessErrors,
        },
      },
    },
    '/api/share/{token}/copy': {
      post: {
        tags: ['Трекер'], summary: 'Скопировать расшаренный экзамен себе', security: bearerAuth,
        parameters: [{
          name: 'token', in: 'path', required: true,
          schema: { type: 'string', minLength: 1 },
          description: 'Токен публичной ссылки.',
        }],
        description: 'Создаёт независимый экзамен. Статусы билетов становятся not_started. Конспект и вопросы копируются. Несколько копий одного экзамена не блокируют друг друга.',
        responses: {
          201: { ...jsonResponse('Идентификатор нового экзамена.', 'CopiedExam'), headers: noStore },
          401: bearerError,
          404: errorResponse('NOT_FOUND', 'Токен неверный или шеринг выключен.'),
        },
      },
    },
    '/api/share/{token}': {
      get: {
        tags: ['Трекер'], summary: 'Открыть экзамен по публичной ссылке',
        parameters: [{
          name: 'token', in: 'path', required: true,
          schema: { type: 'string', minLength: 1 },
          description: 'Токен публичной ссылки.',
        }],
        description: 'Авторизация не нужна. В ответе нет статусов билетов владельца. Конспект и вопросы самопроверки берутся из билетов.',
        responses: {
          200: { ...jsonResponse('Актуальные название, дата и билеты без статусов.', 'SharedExam'), headers: noStore },
          404: errorResponse('NOT_FOUND', 'Токен неверный или шеринг выключен.'),
        },
      },
    },
    '/api/exams/{id}/tickets': {
      post: {
        tags: ['Трекер'], summary: 'Добавить билеты в существующий экзамен', security: bearerAuth,
        parameters: [examIdParameter],
        requestBody: {
          required: true,
          description: 'Один билет на строку. Тело до 16 КиБ.',
          content: jsonContent('AppendTickets', { rawTicketsText: '1. Предел функции\n2. Непрерывность' }),
        },
        responses: {
          201: { ...jsonResponse('Билеты добавлены в конец списка.', 'AppendedTickets'), headers: noStore },
          400: errorResponse('INVALID_INPUT', 'Неверный UUID, Content-Type, JSON, поля или пустой список билетов.'),
          ...trackerAccessErrors,
          413: bodyTooLarge,
        },
      },
    },
    '/api/tickets/{id}': {
      get: {
        tags: ['Трекер'], summary: 'Получить полную карточку билета', security: bearerAuth,
        parameters: [ticketIdParameter],
        responses: {
          200: { ...jsonResponse('Билет, заметки и вопросы самопроверки.', 'TicketDetails'), headers: noStore },
          400: invalidTicketId,
          ...trackerAccessErrors,
        },
      },
      patch: {
        tags: ['Трекер'], summary: 'Изменить статус или содержимое билета', security: bearerAuth,
        parameters: [ticketIdParameter],
        requestBody: {
          required: true,
          description: 'Укажите хотя бы одно поле. Тело до 16 КиБ для смены статуса или до 1 МиБ при редактировании контента.',
          content: jsonContent('UpdateTicket', { status: 'done' }),
        },
        responses: {
          200: jsonResponse('При смене только статуса возвращается краткий билет. При редактировании контента возвращается полная карточка.', 'TicketUpdateResult'),
          400: errorResponse('INVALID_INPUT', 'Неверный UUID, Content-Type, JSON или поля.'),
          ...trackerAccessErrors,
          413: errorResponse('INVALID_INPUT', 'Тело больше 16 КиБ для смены статуса или 1 МиБ для редактирования контента.'),
        },
      },
      delete: {
        tags: ['Трекер'], summary: 'Удалить билет', security: bearerAuth,
        parameters: [ticketIdParameter],
        responses: {
          204: { description: 'Билет удалён, оставшиеся билеты перенумерованы.' },
          400: invalidTicketId,
          ...trackerAccessErrors,
        },
      },
    },
    '/api/tickets/{id}/ai/notes': {
      post: {
        tags: ['AI'], summary: 'Сгенерировать и сохранить шпаргалку', security: bearerAuth,
        parameters: [ticketIdParameter],
        requestBody: {
          required: false,
          description: 'По умолчанию replace. Режим append дописывает сгенерированный Markdown.',
          content: jsonContent('AiNotesRequest', { mode: 'append' }),
        },
        responses: {
          ...aiGenerationResponses,
          400: errorResponse('INVALID_INPUT', 'Неверный UUID, Content-Type, JSON, режим или превышен лимит заметок.'),
          413: bodyTooLarge,
        },
      },
    },
    '/api/tickets/{id}/ai/questions': {
      post: {
        tags: ['AI'], summary: 'Сгенерировать и добавить вопросы самопроверки', security: bearerAuth,
        parameters: [ticketIdParameter],
        responses: {
          ...aiGenerationResponses,
          400: errorResponse('INVALID_INPUT', 'Неверный UUID или недостаточно места для вопросов.'),
        },
      },
    },
  },
};
