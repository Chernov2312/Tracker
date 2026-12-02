import { ResourceIdSchema } from '@tracker/shared';
import type { AuthError, ResourceAccessError, UserDto } from '@tracker/shared';
import type { MiddlewareHandler } from 'hono';
import type { AuthService } from './service.js';

export type AuthEnv = { Variables: { currentUser: UserDto } };
export type FindOwner = (id: string) => Promise<string | null>;
export type ResourceOwners = { exam: FindOwner; ticket: FindOwner };

export function requireUser(authenticate: AuthService['authenticate']): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const token = /^Bearer +([^\s]+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
    const user = token ? await authenticate(token) : null;
    if (!user) {
      const challenge = 'Bearer realm="session-tracker"';
      c.header('WWW-Authenticate', token ? `${challenge}, error="invalid_token"` : challenge);
      return c.json<AuthError>({ code: 'UNAUTHORIZED' }, 401);
    }

    c.set('currentUser', user);
    await next();
  };
}

export function requireOwner(findOwner: FindOwner): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const id = ResourceIdSchema.safeParse(c.req.param('id'));
    if (!id.success) return c.json<ResourceAccessError>({ code: 'INVALID_INPUT' }, 400);

    const owner = await findOwner(id.data);
    if (!owner) return c.json<ResourceAccessError>({ code: 'NOT_FOUND' }, 404);
    if (owner !== c.get('currentUser').id) return c.json<ResourceAccessError>({ code: 'FORBIDDEN' }, 403);

    await next();
  };
}
