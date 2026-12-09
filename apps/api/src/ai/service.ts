import { randomUUID } from 'node:crypto';
import { MAX_SELF_CHECK_ITEMS, MAX_TICKET_NOTES_LENGTH } from '@tracker/shared';
import type { AiError, AiStatusResponse, AiTicketResponse } from '@tracker/shared';
import type { AiContent, AiStore } from './postgresStore.js';
import type { AiConfig } from './provider.js';

type GenerationRequest = { kind: 'notes'; mode: 'append' | 'replace' } | { kind: 'questions' };
type GenerationResult = AiTicketResponse | { code: AiError['code'] | 'INVALID_INPUT' | 'NOT_FOUND' };

export function createAiService(store: AiStore, { provider, dailyLimit, generator }: AiConfig) {
  const remainingToday = async (userId: string) => Math.max(0, dailyLimit - await store.usedToday(userId));

  return {
    async status(userId: string): Promise<AiStatusResponse> {
      return { enabled: generator !== null, provider, dailyLimit, remainingToday: await remainingToday(userId) };
    },

    async generate(userId: string, ticketId: string, request: GenerationRequest): Promise<GenerationResult> {
      if (!generator) return { code: 'AI_DISABLED' };

      const context = await store.findTicketContext(userId, ticketId);
      if (!context) return { code: 'NOT_FOUND' };

      const { examTitle, ticketTitle, notes, questionCount } = context;
      const maxQuestions = Math.min(5, MAX_SELF_CHECK_ITEMS - questionCount);
      if ((request.kind === 'questions' && maxQuestions < 3)
        || (request.kind === 'notes' && request.mode === 'append' && notes.length + 2 >= MAX_TICKET_NOTES_LENGTH)) {
        return { code: 'INVALID_INPUT' };
      }

      const denied = await store.reserve(userId, request.kind, dailyLimit);
      if (denied) return { code: denied };

      const topic = { examTitle, ticketTitle };
      let generated: AiContent;
      try {
        if (request.kind === 'notes') {
          generated = { ...request, notes: await generator.notes(topic) };
        } else {
          const questions = await generator.questions(topic, maxQuestions);
          generated = { kind: 'questions', items: questions.map((question) => ({ ...question, id: randomUUID() })) };
        }
      } catch {
        return { code: 'AI_UPSTREAM_ERROR' };
      }

      const saved = await store.save(userId, ticketId, generated);
      if ('code' in saved) return saved;

      return { ...saved, remainingToday: await remainingToday(userId) };
    },
  };
}

export type AiService = ReturnType<typeof createAiService>;
