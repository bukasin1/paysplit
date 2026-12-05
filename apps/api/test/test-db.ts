import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** A fresh in-process Postgres with every migration applied. */
export async function createTestDb(): Promise<Database> {
  const db = drizzle({ client: new PGlite() });
  await migrate(db, { migrationsFolder });
  // PGlite speaks the same SQL; the query builder API is identical.
  return db as unknown as Database;
}

let n = 0;
export async function createUser(db: Database, overrides: Partial<typeof users.$inferInsert> = {}) {
  const [user] = await db
    .insert(users)
    .values({ email: `user${++n}@test.dev`, firstName: 'Ada', lastName: 'Obi', ...overrides })
    .returning();
  return user;
}
