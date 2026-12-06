import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, gte, ilike, inArray, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../database/database.js';
import {
  beneficiaries,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  type LedgerTransactionType,
  payins,
  transfers,
  wallets,
} from '../database/schema.js';

const TYPES = [
  'salary_payin',
  'wallet_allocation',
  'transfer_out',
  'transfer_settled',
  'transfer_reversed',
  'wallet_withdrawal',
] as const satisfies readonly LedgerTransactionType[];

/** The page's "Wallet" and "Beneficiary" tabs. */
const CATEGORY_TYPES = {
  wallet: ['wallet_allocation', 'wallet_withdrawal'],
  beneficiary: ['transfer_out', 'transfer_reversed'],
} as const satisfies Record<string, readonly LedgerTransactionType[]>;

/** How a movement looks from the user's side: money arriving, leaving, or moving between their own accounts. */
const DIRECTION: Record<LedgerTransactionType, 'in' | 'out' | 'internal'> = {
  salary_payin: 'in',
  transfer_reversed: 'in',
  transfer_out: 'out',
  transfer_settled: 'out',
  wallet_allocation: 'internal',
  wallet_withdrawal: 'internal',
};

export const transactionsQuery = z.object({
  type: z.enum(TYPES).optional(),
  category: z.enum(['wallet', 'beneficiary']).optional(),
  /** Matches the description, reference or recipient name. */
  search: z.string().trim().max(100).optional(),
  walletId: z.uuid().optional(),
  beneficiaryId: z.uuid().optional(),
  // ISO strings (YYYY-MM-DD or full timestamp) so the query stays representable in OpenAPI.
  from: z.union([z.iso.datetime({ offset: true }), z.iso.date()]).optional(),
  to: z.union([z.iso.datetime({ offset: true }), z.iso.date()]).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type TransactionsQuery = z.infer<typeof transactionsQuery>;

/** Transaction history, read straight from the ledger. */
@Injectable()
export class TransactionsService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async list(userId: string, query: TransactionsQuery) {
    const rows = await this.rows(and(eq(ledgerTransactions.userId, userId), ...this.filters(query)), query.limit + 1);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map(({ sortKey, ...row }) => row),
      nextCursor: rows.length > query.limit && last ? encodeCursor(last.sortKey, last.id) : null,
    };
  }

  async get(userId: string, id: string) {
    const [row] = await this.rows(and(eq(ledgerTransactions.userId, userId), eq(ledgerTransactions.id, id)), 1);
    if (!row) throw new NotFoundException('Transaction not found');
    const entries = await this.db
      .select({ amount: ledgerEntries.amount, account: ledgerAccounts.type, walletName: wallets.name })
      .from(ledgerEntries)
      .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, ledgerEntries.accountId))
      .leftJoin(wallets, eq(wallets.id, ledgerAccounts.walletId))
      .where(eq(ledgerEntries.transactionId, id));
    const { sortKey: _, ...transaction } = row;
    return { ...transaction, entries };
  }

  /** CSV statement for a date range (at most 5,000 rows). */
  async statement(userId: string, query: TransactionsQuery): Promise<string> {
    const rows = await this.rows(
      and(eq(ledgerTransactions.userId, userId), ...this.filters({ ...query, cursor: undefined })),
      5000,
    );
    const header = ['Date', 'Reference', 'Type', 'Description', 'Direction', 'Amount (NGN)', 'Status'];
    const lines = rows.map((r) => [
      r.createdAt.toISOString(),
      r.reference,
      r.type,
      r.description,
      r.direction,
      (r.amount / 100).toFixed(2),
      r.status,
    ]);
    return [header, ...lines].map((cells) => cells.map(csvCell).join(',')).join('\r\n');
  }

  private filters(query: TransactionsQuery): (SQL | undefined)[] {
    const t = ledgerTransactions;
    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    return [
      // A settlement only changes the status of its transfer_out row, so it's hidden unless asked for.
      query.type ? eq(t.type, query.type) : ne(t.type, 'transfer_settled'),
      query.category ? inArray(t.type, CATEGORY_TYPES[query.category]) : undefined,
      query.search
        ? or(
            ilike(t.description, `%${escapeLike(query.search)}%`),
            ilike(t.reference, `%${escapeLike(query.search)}%`),
            ilike(beneficiaries.accountName, `%${escapeLike(query.search)}%`),
            ilike(beneficiaries.nickname, `%${escapeLike(query.search)}%`),
          )
        : undefined,
      query.from ? gte(t.createdAt, new Date(query.from)) : undefined,
      query.to ? lte(t.createdAt, new Date(query.to)) : undefined,
      query.beneficiaryId ? eq(transfers.beneficiaryId, query.beneficiaryId) : undefined,
      query.walletId
        ? sql`exists (select 1 from ${ledgerEntries} join ${ledgerAccounts} on ${ledgerAccounts.id} = ${ledgerEntries.accountId}
            where ${ledgerEntries.transactionId} = ${t.id} and ${ledgerAccounts.walletId} = ${query.walletId})`
        : undefined,
      cursor ? sql`(${t.createdAt}, ${t.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)` : undefined,
    ];
  }

  private async rows(where: SQL | undefined, limit: number) {
    const t = ledgerTransactions;
    const rows = await this.db
      .select({
        id: t.id,
        type: t.type,
        reference: t.reference,
        description: t.description,
        createdAt: t.createdAt,
        // Postgres keeps microseconds; JS dates don't, so the cursor uses the text form.
        sortKey: sql<string>`${t.createdAt}::text`,
        amount: sql<number>`(select coalesce(sum(${ledgerEntries.amount}), 0) from ${ledgerEntries}
          where ${ledgerEntries.transactionId} = ${t.id} and ${ledgerEntries.amount} > 0)`.mapWith(Number),
        payin: {
          id: payins.id,
          senderName: payins.senderName,
          narration: payins.narration,
          providerReference: payins.providerReference,
        },
        transfer: {
          id: transfers.id,
          reference: transfers.reference,
          providerReference: transfers.providerReference,
          status: transfers.status,
          failureReason: transfers.failureReason,
          narration: transfers.narration,
        },
        beneficiary: {
          id: beneficiaries.id,
          accountName: beneficiaries.accountName,
          nickname: beneficiaries.nickname,
          bankName: beneficiaries.bankName,
          accountNumber: beneficiaries.accountNumber,
          category: beneficiaries.category,
        },
        wallet: sql<{ id: string; name: string; category: string } | null>`(
          select json_build_object('id', ${wallets.id}, 'name', ${wallets.name}, 'category', ${wallets.category})
          from ${ledgerEntries} join ${ledgerAccounts} on ${ledgerAccounts.id} = ${ledgerEntries.accountId}
          join ${wallets} on ${wallets.id} = ${ledgerAccounts.walletId}
          where ${ledgerEntries.transactionId} = ${t.id} limit 1)`,
      })
      .from(t)
      .leftJoin(payins, eq(payins.id, t.payinId))
      .leftJoin(transfers, eq(transfers.id, t.transferId))
      .leftJoin(beneficiaries, eq(beneficiaries.id, transfers.beneficiaryId))
      .where(where)
      .orderBy(desc(t.createdAt), desc(t.id))
      .limit(limit);
    return rows.map((row) => ({
      ...row,
      direction: DIRECTION[row.type],
      status: row.type === 'transfer_out' && row.transfer ? row.transfer.status : 'completed',
    }));
  }
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function encodeCursor(at: string, id: string) {
  return Buffer.from(JSON.stringify([at, id])).toString('base64url');
}

function decodeCursor(cursor: string): { at: string; id: string } {
  try {
    const [at, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as [string, string];
    if (typeof at === 'string' && z.uuid().safeParse(id).success) return { at, id };
  } catch {
    // Falls through to the error below.
  }
  throw new BadRequestException('Invalid cursor');
}

/** Quotes a CSV cell, and stops spreadsheet apps from running it as a formula. */
function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
