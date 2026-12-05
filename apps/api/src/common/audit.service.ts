import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { Database, Tx } from '../database/database.js';
import { auditLogs } from '../database/schema.js';

export type AuditEntry = Omit<typeof auditLogs.$inferInsert, 'id' | 'createdAt'>;

/** Append-only record of who did what. Pass `tx` to commit it with the change it describes. */
@Injectable()
export class AuditService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async log(entry: AuditEntry, tx: Tx = this.db): Promise<void> {
    await tx.insert(auditLogs).values(entry);
  }
}
