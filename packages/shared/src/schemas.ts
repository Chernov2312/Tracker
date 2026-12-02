import { z } from 'zod';

export const TICKET_STATUSES = ['not_started', 'in_progress', 'repeat', 'done'] as const;
export const TicketStatusSchema = z.enum(TICKET_STATUSES);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const HealthResponseSchema = z.object({ ok: z.literal(true) });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export const RegisterSchema = LoginSchema.extend({ password: z.string().min(6) });

export const CreateExamSchema = z.object({
  title: z.string().trim().min(1),
  examDate: z.iso.date(),
  rawTicketsText: z.string(),
});

export const UpdateTicketStatusSchema = z.object({ status: TicketStatusSchema });

export type UserDto = { id: string; email: string; createdAt: string };
export type ExamDto = {
  id: string;
  userId: string;
  title: string;
  examDate: string;
  createdAt: string;
};
export type TicketDto = {
  id: string;
  examId: string;
  orderIndex: number;
  title: string;
  status: TicketStatus;
  updatedAt: string;
};
