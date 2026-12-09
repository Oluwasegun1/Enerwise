import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type AppDatabase = NodePgDatabase<typeof schema>;

let sharedPool: Pool | null = null;
let sharedDb: AppDatabase | null = null;
let activeConnectionUrl: string | null = null;

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? 'postgresql://enerwise:enerwise@localhost:5432/enerwise';
}

export function createDbConnection(connectionString: string): {
  pool: Pool;
  db: AppDatabase;
} {
  const pool = new Pool({ connectionString, max: 10 });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export function getDb(): AppDatabase {
  const url = getDatabaseUrl();
  if (!sharedDb || activeConnectionUrl !== url) {
    if (sharedPool) {
      void sharedPool.end().catch(() => undefined);
    }
    const conn = createDbConnection(url);
    sharedPool = conn.pool;
    sharedDb = conn.db;
    activeConnectionUrl = url;
  }
  return sharedDb;
}

export async function closeSharedDb(): Promise<void> {
  if (sharedPool) {
    const pool = sharedPool;
    sharedPool = null;
    sharedDb = null;
    activeConnectionUrl = null;
    await pool.end();
  }
}
