import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import * as passwords from './auth/password.js';
import { createPostgresResourceOwners } from './auth/postgresOwnership.js';
import { createPostgresAuthStore } from './auth/postgresStore.js';
import { createAuthService } from './auth/service.js';
import { createTokenService } from './auth/tokens.js';
import { createDb, migrateDb } from './db/index.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const db = createDb(databaseUrl);
const tokens = createTokenService(process.env.JWT_ACCESS_SECRET, process.env.JWT_REFRESH_SECRET);
const auth = createAuthService(createPostgresAuthStore(db), tokens, passwords);
await migrateDb(db);

serve({ fetch: createApp(auth, createPostgresResourceOwners(db)).fetch, port: Number(process.env.PORT ?? 3001) }, ({ port }) => {
  console.log(`API listening on port ${port}`);
});
