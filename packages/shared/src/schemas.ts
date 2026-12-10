import { z } from 'zod';

export const TICKET_STATUSES = ['not_started', 'in_progress', 'repeat', 'done'] as const;
export const TicketStatusSchema = z.enum(TICKET_STATUSES);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const HealthResponseSchema = z.object({ ok: z.literal(true) });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;
export const RegisterSchema = LoginSchema.extend({ password: z.string().min(6).max(128) });
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const UserDtoSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  createdAt: z.iso.datetime(),
});
export type UserDto = z.infer<typeof UserDtoSchema>;

export const RefreshResponseSchema = z.object({ accessToken: z.string().min(1) });
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;

export const RegisterResponseSchema = RefreshResponseSchema.extend({ user: UserDtoSchema });
export type RegisterResponse = z.infer<typeof RegisterResponseSchema>;
export const LoginResponseSchema = RegisterResponseSchema;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const MeResponseSchema = z.object({ user: UserDtoSchema });
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const AuthErrorSchema = z.object({
  code: z.enum([
    'INVALID_INPUT', 'EMAIL_ALREADY_EXISTS', 'INVALID_CREDENTIALS', 'INVALID_REFRESH_TOKEN',
    'FORBIDDEN_ORIGIN', 'UNAUTHORIZED',
  ]),
});
export type AuthError = z.infer<typeof AuthErrorSchema>;

export const ResourceAccessErrorSchema = z.object({
  code: z.enum(['INVALID_INPUT', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND']),
});
export type ResourceAccessError = z.infer<typeof ResourceAccessErrorSchema>;
export const ResourceIdSchema = z.uuid();

const postgresText = z.string().regex(/^[^\u0000]*$/);

export const CreateExamSchema = z.object({
  title: postgresText.trim().min(1),
  examDate: z.iso.date(),
  rawTicketsText: postgresText,
});
export type CreateExamInput = z.infer<typeof CreateExamSchema>;

export const UpdateExamSchema = CreateExamSchema.pick({ title: true, examDate: true }).partial()
  .refine(({ title, examDate }) => title !== undefined || examDate !== undefined, 'At least one field is required');
export type UpdateExamInput = z.infer<typeof UpdateExamSchema>;

export const AppendTicketsSchema = CreateExamSchema.pick({ rawTicketsText: true });
export type AppendTicketsInput = z.infer<typeof AppendTicketsSchema>;

export const UpdateTicketStatusSchema = z.object({ status: TicketStatusSchema });

export const ExamDtoSchema = z.object({
  id: ResourceIdSchema,
  userId: ResourceIdSchema,
  title: z.string(),
  examDate: z.iso.date(),
  createdAt: z.iso.datetime(),
});
export type ExamDto = z.infer<typeof ExamDtoSchema>;

export const CreateExamResponseSchema = z.object({ exam: ExamDtoSchema });
export type CreateExamResponse = z.infer<typeof CreateExamResponseSchema>;

export const UpdateExamResponseSchema = ExamDtoSchema.extend({
  shareToken: z.string().min(24).nullable(),
  isShared: z.boolean(),
});
export type UpdateExamResponse = z.infer<typeof UpdateExamResponseSchema>;

export const ListExamsResponseSchema = z.object({ exams: z.array(ExamDtoSchema) });
export type ListExamsResponse = z.infer<typeof ListExamsResponseSchema>;

export const TicketDtoSchema = z.object({
  id: ResourceIdSchema,
  examId: ResourceIdSchema,
  orderIndex: z.int(),
  title: z.string(),
  status: TicketStatusSchema,
  updatedAt: z.iso.datetime(),
});
export type TicketDto = z.infer<typeof TicketDtoSchema>;

export const SelfCheckItemSchema = z.object({
  id: ResourceIdSchema,
  question: postgresText.min(1).max(500),
  answer: postgresText.max(2000),
});
export type SelfCheckItem = z.infer<typeof SelfCheckItemSchema>;

export const ShareTokenResponseSchema = z.object({
  shareToken: z.string().min(24),
});
export type ShareTokenResponse = z.infer<typeof ShareTokenResponseSchema>;

export const CopySharedExamResponseSchema = z.object({ examId: z.uuid() });
export type CopySharedExamResponse = z.infer<typeof CopySharedExamResponseSchema>;

export const SharedExamResponseSchema = z.object({
  exam: z.object({
    title: z.string(),
    examDate: z.iso.date(),
    ticketCount: z.int().nonnegative(),
  }),
  tickets: z.array(z.object({
    orderIndex: z.int(),
    title: z.string(),
    notes: postgresText,
    selfCheckItems: z.array(SelfCheckItemSchema),
  })),
});
export type SharedExamResponse = z.infer<typeof SharedExamResponseSchema>;

export const MAX_TICKET_NOTES_LENGTH = 20_000;
export const MAX_SELF_CHECK_ITEMS = 30;

const ticketContent = {
  notes: postgresText.max(MAX_TICKET_NOTES_LENGTH),
  selfCheckItems: z.array(SelfCheckItemSchema).max(MAX_SELF_CHECK_ITEMS),
};

export const TicketDetailsSchema = TicketDtoSchema.extend(ticketContent);
export type TicketDetails = z.infer<typeof TicketDetailsSchema>;

export const UpdateTicketSchema = UpdateTicketStatusSchema.extend({
  title: CreateExamSchema.shape.title,
  ...ticketContent,
}).partial().refine(
  ({ status, title, notes, selfCheckItems }) =>
    status !== undefined || title !== undefined || notes !== undefined || selfCheckItems !== undefined,
  'At least one field is required',
);
export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>;

export const AppendTicketsResponseSchema = z.object({ tickets: z.array(TicketDetailsSchema).min(1) });
export type AppendTicketsResponse = z.infer<typeof AppendTicketsResponseSchema>;

export const UpdateTicketResponseSchema = z.object({ ticket: TicketDetailsSchema });
export type UpdateTicketResponse = z.infer<typeof UpdateTicketResponseSchema>;

export const ExamDetailsResponseSchema = z.object({
  exam: ExamDtoSchema.extend({
    shareToken: z.string().min(24).nullable(),
  }),
  tickets: z.array(TicketDtoSchema),
  progressPercent: z.int().min(0).max(100),
  daysLeft: z.int().nonnegative(),
});
export type ExamDetailsResponse = z.infer<typeof ExamDetailsResponseSchema>;

export const UpdateTicketStatusResponseSchema = z.object({ ticket: TicketDtoSchema });
export type UpdateTicketStatusResponse = z.infer<typeof UpdateTicketStatusResponseSchema>;

export const AI_USAGE_KINDS = ['notes', 'questions'] as const;

const remainingToday = z.int().nonnegative();

export const AiStatusResponseSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(['openrouter', 'mock', 'disabled']),
  remainingToday,
  dailyLimit: z.int().nonnegative(),
});
export type AiStatusResponse = z.infer<typeof AiStatusResponseSchema>;

export const AiNotesRequestSchema = z.object({
  mode: z.enum(['replace', 'append']).default('replace'),
}).prefault({});
export type AiNotesInput = z.input<typeof AiNotesRequestSchema>;

export const AiTicketResponseSchema = UpdateTicketResponseSchema.extend({ remainingToday });
export type AiTicketResponse = z.infer<typeof AiTicketResponseSchema>;

export const AiErrorSchema = z.object({
  code: z.enum(['AI_DISABLED', 'AI_RATE_LIMITED', 'AI_UPSTREAM_ERROR']),
});
export type AiError = z.infer<typeof AiErrorSchema>;
