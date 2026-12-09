import { serve } from '@hono/node-server';
import { createPostgresAiStore } from './ai/postgresStore.js';
import { createAiConfig } from './ai/provider.js';
import { createAiService } from './ai/service.js';
import { createApp } from './app.js';
import * as passwords from './auth/password.js';
import { createPostgresResourceOwners } from './auth/postgresOwnership.js';
import { createPostgresAuthStore } from './auth/postgresStore.js';
import { createAuthService } from './auth/service.js';
import { createTokenService } from './auth/tokens.js';
import { createDb, migrateDb } from './db/index.js';
import { createPostgresTrackerStore } from './tracker/postgresStore.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const db = createDb(databaseUrl);
const tokens = createTokenService(process.env.JWT_ACCESS_SECRET, process.env.JWT_REFRESH_SECRET);
const auth = createAuthService(createPostgresAuthStore(db), tokens, passwords);
const defaultAiProvider = process.argv.includes('--development') ? 'mock' : 'disabled';
const ai = createAiService(createPostgresAiStore(db), createAiConfig({
  ...process.env,
  AI_PROVIDER: process.env.AI_PROVIDER?.trim() || defaultAiProvider,
}));
await migrateDb(db);

const app = createApp(auth, createPostgresResourceOwners(db), createPostgresTrackerStore(db), ai);
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3001) }, ({ port }) => {
  console.log(`API listening on port ${port}`);
});
