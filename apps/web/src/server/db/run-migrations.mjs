import console from 'node:console';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(currentDir, '../../../drizzle');
const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://enerwise:enerwise@localhost:5432/enerwise';

const pool = new pg.Pool({ connectionString, max: 2 });
try {
  const db = drizzle(pool);
  await migrate(db, { migrationsFolder });
  console.log('Database migrations applied.');
} finally {
  await pool.end();
}
