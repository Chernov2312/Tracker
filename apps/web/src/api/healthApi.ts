import { HealthResponseSchema } from '@tracker/shared';

export async function getHealth(signal: AbortSignal) {
  const response = await fetch('/api/health', { signal });
  if (response.status !== 200) throw new Error('Сервис недоступен');

  return HealthResponseSchema.parse(await response.json());
}
