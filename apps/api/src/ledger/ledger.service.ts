import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Database, Tx } from '../database/database.js';
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  type LedgerAccountType,
  type LedgerTransactionType,
} from '../database/schema.js';

export interface Posting {
  accountId: string;
  /** Signed kobo: positive increases the account balance. */
  amount: number;
}

export interface JournalInput {
  userId: string;
  type: LedgerTransactionType;
  /** Unique natural key of the movement; posting the same reference twice is a no-op. */
  reference: string;
  description: string;
  payinId?: string;
  splitItemId?: string;
  transferId?: string;
  postings: Posting[];
}

/**
 * Append-only double-entry ledger. Every journal's postings sum to zero and
 * balances are always derived from entries, never stored.
 */
@Injectable()
export class LedgerService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Returns the journal id and whether this call created it. */
  async post(tx: Tx, input: JournalInput): Promise<{ id: string; created: boolean }> {
    assertBalanced(input.postings);
    const { postings, ...journal } = input;

    const [created] = await tx
      .insert(ledgerTransactions)
      .values(journal)
      .onConflictDoNothing({ target: ledgerTransactions.reference })
      .returning({ id: ledgerTransactions.id });

    if (!created) {
      const [existing] = await tx
        .select({ id: ledgerTransactions.id })
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.reference, input.reference));
      return { id: existing.id, created: false };
    }

    await tx.insert(ledgerEntries).values(
      postings.map((p) => ({
        transactionId: created.id,
        accountId: p.accountId,
        amount: p.amount,
      })),
    );
    return { id: created.id, created: true };
  }

  /** The user's account of a given type, created on first use. */
  async account(tx: Tx, userId: string, type: Exclude<LedgerAccountType, 'wallet'>): Promise<string> {
    const where = and(
      eq(ledgerAccounts.userId, userId),
      eq(ledgerAccounts.type, type),
      isNull(ledgerAccounts.walletId),
    );
    return this.findOrCreate(tx, { userId, type }, where);
  }

  async walletAccount(tx: Tx, userId: string, walletId: string): Promise<string> {
    return this.findOrCreate(tx, { userId, type: 'wallet', walletId }, eq(ledgerAccounts.walletId, walletId));
  }

  /**
   * Locks the account row until the transaction ends, so concurrent debits of
   * the same account are serialised and cannot overdraw it.
   */
  async lock(tx: Tx, accountId: string): Promise<void> {
    await tx.execute(sql`select 1 from ${ledgerAccounts} where ${ledgerAccounts.id} = ${accountId} for update`);
  }

  async balance(tx: Tx, accountId: string): Promise<number> {
    const [row] = await tx
      .select({
        balance: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)`,
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.accountId, accountId));
    return Number(row.balance);
  }

  /** Balances of many wallets at once, keyed by wallet id (missing = 0). */
  async walletBalances(walletIds: string[]): Promise<Map<string, number>> {
    if (walletIds.length === 0) return new Map();
    const rows = await this.db
      .select({
        walletId: ledgerAccounts.walletId,
        balance: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)`,
      })
      .from(ledgerAccounts)
      .leftJoin(ledgerEntries, eq(ledgerEntries.accountId, ledgerAccounts.id))
      .where(inArray(ledgerAccounts.walletId, walletIds))
      .groupBy(ledgerAccounts.walletId);
    return new Map(rows.map((r) => [r.walletId!, Number(r.balance)]));
  }

  private async findOrCreate(
    tx: Tx,
    values: typeof ledgerAccounts.$inferInsert,
    where: ReturnType<typeof eq> | undefined,
  ): Promise<string> {
    const [existing] = await tx.select({ id: ledgerAccounts.id }).from(ledgerAccounts).where(where);
    if (existing) return existing.id;
    await tx.insert(ledgerAccounts).values(values).onConflictDoNothing();
    const [row] = await tx.select({ id: ledgerAccounts.id }).from(ledgerAccounts).where(where);
    return row.id;
  }
}

export function assertBalanced(postings: Posting[]) {
  if (postings.length < 2) throw new Error('A journal needs at least two postings');
  let sum = 0;
  for (const p of postings) {
    if (!Number.isSafeInteger(p.amount) || p.amount === 0) throw new Error(`Invalid posting amount: ${p.amount}`);
    sum += p.amount;
  }
  if (sum !== 0) throw new Error(`Unbalanced journal: postings sum to ${sum}`);
}
