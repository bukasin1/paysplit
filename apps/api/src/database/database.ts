import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

export type Database = NodePgDatabase;
/** A transaction handle, or the database itself when no transaction is needed. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0] | Database;

/** Postgres unique_violation. */
export const isUniqueViolation = (error: unknown) =>
  (error as { code?: string; cause?: { code?: string } })?.code === '23505' ||
  (error as { cause?: { code?: string } })?.cause?.code === '23505';
