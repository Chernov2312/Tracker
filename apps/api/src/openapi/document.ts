import {
  AuthErrorSchema, CreateExamResponseSchema, CreateExamSchema, ExamDetailsResponseSchema,
  HealthResponseSchema, ListExamsResponseSchema, LoginSchema, MeResponseSchema,
  RefreshResponseSchema, RegisterResponseSchema, RegisterSchema, ResourceIdSchema,
  UpdateTicketStatusResponseSchema, UpdateTicketStatusSchema,
  type AuthError, type ResourceAccessError,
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
  UpdateTicketStatus: z.toJSONSchema(UpdateTicketStatusSchema, { io: 'input' }),
  UpdatedTicket: z.toJSONSchema(UpdateTicketStatusResponseSchema),
};

function jsonContent(schema: keyof typeof schemas, example?: Record<string, string>) {
  return { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` }, example } };
}

function jsonResponse(description: string, schema: keyof typeof schemas) {
  return { description, content: jsonContent(schema) };
}

function errorResponse(code: AuthError['code'] | ResourceAccessError['code'], description: string) {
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
        parameters: [{ ...idParameter, description: 'UUID экзамена.' }],
        description: 'Билеты отсортированы по orderIndex. Прогресс — округлённая доля готовых билетов. Остаток дней рассчитывается по UTC.',
        responses: {
          200: { ...jsonResponse('Экзамен, билеты, процент готовности и остаток дней.', 'ExamDetails'), headers: noStore },
          400: errorResponse('INVALID_INPUT', 'Неверный UUID экзамена.'),
          ...trackerAccessErrors,
        },
      },
      delete: {
        tags: ['Трекер'], summary: 'Удалить экзамен и его билеты', security: bearerAuth,
        parameters: [{ ...idParameter, description: 'UUID экзамена.' }],
        responses: {
          204: { description: 'Экзамен и его билеты удалены.' },
          400: errorResponse('INVALID_INPUT', 'Неверный UUID экзамена.'),
          ...trackerAccessErrors,
        },
      },
    },
    '/api/tickets/{id}': {
      patch: {
        tags: ['Трекер'], summary: 'Изменить статус билета', security: bearerAuth,
        parameters: [{ ...idParameter, description: 'UUID билета.' }],
        requestBody: {
          required: true,
          description: 'Тело до 16 КиБ.',
          content: jsonContent('UpdateTicketStatus', { status: 'done' }),
        },
        responses: {
          200: jsonResponse('Билет с сохранённым статусом и временем обновления.', 'UpdatedTicket'),
          400: errorResponse('INVALID_INPUT', 'Неверный UUID, Content-Type, JSON или статус.'),
          ...trackerAccessErrors,
          413: bodyTooLarge,
        },
      },
    },
  },
};
