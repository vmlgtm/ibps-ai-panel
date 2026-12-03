import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

/**
 * Returns a lazy-initialized Drizzle ORM client backed by Neon's HTTP serverless driver.
 * HTTP transport works uniformly on Vercel, Cloudflare Workers, and Node.js.
 */
export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cachedDb) return cachedDb;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }
  const sql = neon(databaseUrl);
  cachedDb = drizzle(sql, { schema });
  return cachedDb;
}

/**
 * Executes a raw SQL health check against Lakebase Postgres.
 */
export async function pingDatabase(): Promise<boolean> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return false;
  const sql = neon(databaseUrl);
  const rows = await sql`SELECT 1 AS ok`;
  return Array.isArray(rows) && rows.length > 0;
}

export * from './schema';
