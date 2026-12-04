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

export const ExamDetailsResponseSchema = z.object({
  exam: ExamDtoSchema,
  tickets: z.array(TicketDtoSchema),
  progressPercent: z.int().min(0).max(100),
  daysLeft: z.int().nonnegative(),
});
export type ExamDetailsResponse = z.infer<typeof ExamDetailsResponseSchema>;

export const UpdateTicketStatusResponseSchema = z.object({ ticket: TicketDtoSchema });
export type UpdateTicketStatusResponse = z.infer<typeof UpdateTicketStatusResponseSchema>;
