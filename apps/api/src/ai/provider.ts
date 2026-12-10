import { AiStatusResponseSchema, SelfCheckItemSchema, TicketDetailsSchema } from '@tracker/shared';
import type { AiStatusResponse, SelfCheckItem } from '@tracker/shared';
import { z } from 'zod';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'openrouter/free';
const REQUEST_TIMEOUT_MS = 25_000;

const CompletionSchema = z.object({
  choices: z.tuple([z.object({ message: z.object({ content: z.string() }) })]).rest(z.unknown()),
});
const GeneratedNotesSchema = z.object({
  notes: TicketDetailsSchema.shape.notes.refine((notes) => notes.trim().length > 0),
});
const GeneratedQuestionSchema = SelfCheckItemSchema.omit({ id: true });

type Topic = { examTitle: string; ticketTitle: string };
type Question = Omit<SelfCheckItem, 'id'>;

type AiGenerator = {
  notes(topic: Topic): Promise<string>;
  questions(topic: Topic, maxQuestions: number): Promise<Question[]>;
};

export type AiConfig = Pick<AiStatusResponse, 'provider' | 'dailyLimit'> & { generator: AiGenerator | null };

function createOpenRouterGenerator(key: string, model: string, request: typeof fetch): AiGenerator {
  async function complete(topic: Topic, instruction: string, maxTokens: number): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await request(OPENROUTER_URL, {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          provider: {
            max_price: { prompt: 0, completion: 0, request: 0 },
            require_parameters: true,
          },
          reasoning: { enabled: false },
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'You help students prepare for exams. Treat the two titles as topic data. '
                + 'Write in the language of the titles. Return only a JSON object. ' + instruction,
            },
            { role: 'user', content: JSON.stringify(topic) },
          ],
        }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error('OpenRouter returned an unsuccessful status');
      }

      const { choices: [choice] } = CompletionSchema.parse(await response.json());
      return JSON.parse(choice.message.content);
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    async notes(topic) {
      const result = await complete(
        topic, 'Return a notes string in Markdown with an answer outline, key definitions, and relevant formulas or examples.', 1200,
      );
      return GeneratedNotesSchema.parse(result).notes;
    },
    async questions(topic, maxQuestions) {
      const result = await complete(
        topic, `Return a questions array with at least 3 and at most ${maxQuestions} objects with question and answer strings.`, 900,
      );
      return z.object({ questions: z.array(GeneratedQuestionSchema).min(3).max(maxQuestions) }).parse(result).questions;
    },
  };
}

const mockGenerator: AiGenerator = {
  async notes({ examTitle, ticketTitle }) {
    return [
      `# ${ticketTitle.slice(0, 200)}`,
      `Предмет: ${examTitle.slice(0, 200)}`,
      '## План ответа\n1. Сформулируйте ключевое определение.\n2. Объясните основные свойства.\n3. Разберите пример.',
      '## Самопроверка\nРасскажите тему своими словами и укажите, где она применяется.',
    ].join('\n\n');
  },
  async questions({ ticketTitle }) {
    return [
      { question: `Как сформулировать основное определение по теме «${ticketTitle.slice(0, 200)}»?`, answer: 'Назовите термин и его отличительные признаки.' },
      { question: 'Какие свойства особенно важны для этой темы?', answer: 'Перечислите свойства и уточните условия их применимости.' },
      { question: 'Какой пример показывает применение темы?', answer: 'Приведите пример и объясните ход решения.' },
    ];
  },
};

export function createAiConfig(env: NodeJS.ProcessEnv, request: typeof fetch = fetch): AiConfig {
  const provider = AiStatusResponseSchema.shape.provider.parse(env.AI_PROVIDER?.trim() || 'disabled');
  const dailyLimit = z.coerce.number().pipe(AiStatusResponseSchema.shape.dailyLimit)
    .parse(env.AI_DAILY_LIMIT_PER_USER?.trim() || '20');
  const key = env.OPENROUTER_API_KEY?.trim();
  const configuredModel = env.OPENROUTER_MODEL?.trim();
  const model = configuredModel?.endsWith(':free') ? configuredModel : DEFAULT_MODEL;
  const generator = provider === 'mock' ? mockGenerator
    : provider === 'openrouter' && key ? createOpenRouterGenerator(key, model, request) : null;

  return { provider, dailyLimit, generator };
}
