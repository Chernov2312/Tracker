import { describe, expect, it, vi } from 'vitest';
import { createAiConfig } from './provider.js';

const topic = { examTitle: 'Calculus', ticketTitle: 'Integrals' };
const pair = { question: 'What is an integral?', answer: 'A limit of sums.' };
const remoteEnv = { AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'test-key' };

function completion(content: unknown) {
  return Response.json({ choices: [{ message: { content } }] });
}

describe('AI providers', () => {
  it('defaults to disabled and uses mock without a key or network request', async () => {
    const request = vi.fn<typeof fetch>();
    expect(createAiConfig({}, request)).toEqual({ provider: 'disabled', dailyLimit: 20, generator: null });
    expect(createAiConfig({ AI_PROVIDER: 'openrouter' }, request).generator).toBeNull();
    const config = createAiConfig({ AI_PROVIDER: 'mock', AI_DAILY_LIMIT_PER_USER: '7' }, request);
    expect(config).toMatchObject({ provider: 'mock', dailyLimit: 7 });

    expect(await config.generator!.notes(topic)).toContain('Integrals');
    expect(await config.generator!.questions(topic, 5)).toHaveLength(3);
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'openrouter/free'],
    ['deepseek/deepseek-v4.1-flash-1017', 'openrouter/free'],
    ['vendor/model:free', 'vendor/model:free'],
  ])('requests free JSON completions with model setting %s', async (configuredModel, expectedModel) => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(completion(JSON.stringify({ notes: '# Integrals' })))
      .mockResolvedValueOnce(completion(JSON.stringify({ questions: [pair, pair, pair, pair] })));
    const config = createAiConfig({ ...remoteEnv, OPENROUTER_MODEL: configuredModel }, request);

    expect(await config.generator!.notes(topic)).toBe('# Integrals');
    expect(await config.generator!.questions(topic, 4)).toHaveLength(4);
    const calls = request.mock.calls.map(([url, options]) => {
      expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
      expect(options?.headers).toMatchObject({ Authorization: 'Bearer test-key' });
      return JSON.parse(String(options?.body));
    });
    expect(calls.map(({ max_tokens }) => max_tokens)).toEqual([1200, 900]);
    for (const body of calls) {
      expect(body).toMatchObject({
        model: expectedModel,
        provider: { max_price: { prompt: 0, completion: 0, request: 0 }, require_parameters: true },
        reasoning: { enabled: false },
        response_format: { type: 'json_object' },
      });
      expect(JSON.parse(body.messages[1].content)).toEqual(topic);
    }
  });

  it.each([
    ['malformed content', '{'],
    ['blank notes', '{"notes":"   "}'],
    ['an invalid envelope', null],
  ])('rejects %s', async (_label, payload) => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(completion(payload));
    const { generator } = createAiConfig(remoteEnv, request);
    await expect(generator!.notes(topic)).rejects.toThrow();
  });

  it.each([
    ['too few questions', [pair, pair]],
    ['more questions than fit', [pair, pair, pair, pair, pair]],
    ['an oversized question', [pair, pair, { ...pair, question: 'x'.repeat(501) }]],
  ])('rejects %s', async (_label, questions) => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(completion(JSON.stringify({ questions })));
    const { generator } = createAiConfig(remoteEnv, request);
    await expect(generator!.questions(topic, 4)).rejects.toThrow();
  });

  it('rejects unsuccessful upstream HTTP responses', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    await expect(createAiConfig(remoteEnv, request).generator!.notes(topic)).rejects.toThrow();
  });

  it('aborts an upstream request after 25 seconds', async () => {
    vi.useFakeTimers();
    try {
      const request = vi.fn<typeof fetch>((_url, options) => new Promise((_resolve, reject) => {
        const signal = options!.signal!;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }));
      const result = createAiConfig(remoteEnv, request).generator!.notes(topic);
      const rejection = expect(result).rejects.toMatchObject({ name: 'AbortError' });
      const signal = request.mock.calls[0]![1]!.signal;

      await vi.advanceTimersByTimeAsync(24_999);
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await rejection;
      expect(signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
