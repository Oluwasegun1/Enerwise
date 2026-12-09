import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { AppDatabase } from './client';

export function getMigrationsFolder(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '../../../drizzle');
}

export async function runMigrations(db: AppDatabase): Promise<void> {
  await migrate(db, { migrationsFolder: getMigrationsFolder() });
}
