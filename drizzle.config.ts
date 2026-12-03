import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
} else if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const migrationUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!migrationUrl) {
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL must be set for Drizzle Kit.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    url: migrationUrl,
  },
});
