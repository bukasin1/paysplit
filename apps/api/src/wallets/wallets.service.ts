import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { kobo } from '../common/http.js';
import { formatNaira } from '../common/money.js';
import type { Database, Tx } from '../database/database.js';
import { ledgerEntries, ledgerTransactions, splitRules, wallets } from '../database/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';

export const walletSchema = z.object({
  name: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(40),
  description: z.string().trim().max(200).nullish(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullish(),
  /** Savings goal in kobo. */
  targetAmount: kobo.nullish(),
});
export type WalletDto = z.infer<typeof walletSchema>;
export const updateWalletSchema = walletSchema.partial();
export type UpdateWalletDto = z.infer<typeof updateWalletSchema>;
export const withdrawSchema = z.object({ amount: kobo });

/** Internal savings wallets. Balances come from the ledger, never from a column. */
@Injectable()
export class WalletsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(wallets)
      .where(and(eq(wallets.userId, userId), isNull(wallets.archivedAt)))
      .orderBy(asc(wallets.createdAt));
    const balances = await this.ledger.walletBalances(rows.map((w) => w.id));
    const items = rows.map((w) => ({ ...w, balance: balances.get(w.id) ?? 0 }));
    return { items, totalBalance: items.reduce((sum, w) => sum + w.balance, 0) };
  }

  async get(userId: string, id: string) {
    const wallet = await this.find(userId, id);
    const accountId = await this.ledger.walletAccount(this.db, userId, id);
    const activity = await this.db
      .select({
        id: ledgerTransactions.id,
        type: ledgerTransactions.type,
        description: ledgerTransactions.description,
        amount: ledgerEntries.amount,
        createdAt: ledgerTransactions.createdAt,
      })
      .from(ledgerEntries)
      .innerJoin(ledgerTransactions, eq(ledgerTransactions.id, ledgerEntries.transactionId))
      .where(eq(ledgerEntries.accountId, accountId))
      .orderBy(desc(ledgerTransactions.createdAt))
      .limit(50);
    return { ...wallet, balance: await this.ledger.balance(this.db, accountId), activity };
  }

  async create(userId: string, input: WalletDto) {
    const [wallet] = await this.db
      .insert(wallets)
      .values({ userId, ...input })
      .returning();
    await this.log(userId, 'wallet.created', wallet.id, { name: wallet.name });
    return { ...wallet, balance: 0 };
  }

  async update(userId: string, id: string, input: UpdateWalletDto) {
    await this.find(userId, id);
    await this.db.update(wallets).set(input).where(eq(wallets.id, id));
    await this.log(userId, 'wallet.updated', id, input);
    return this.get(userId, id);
  }

  /** Only an empty wallet can be deleted; its rule goes with it. */
  async archive(userId: string, id: string): Promise<void> {
    await this.find(userId, id);
    await this.db.transaction(async (tx) => {
      const accountId = await this.ledger.walletAccount(tx, userId, id);
      await this.ledger.lock(tx, accountId);
      if ((await this.ledger.balance(tx, accountId)) !== 0) {
        throw new ConflictException('Move the balance out before deleting this wallet');
      }
      const now = new Date();
      await tx.update(wallets).set({ archivedAt: now }).where(eq(wallets.id, id));
      await tx
        .update(splitRules)
        .set({ deletedAt: now, active: false })
        .where(and(eq(splitRules.walletId, id), isNull(splitRules.deletedAt)));
      await this.log(userId, 'wallet.archived', id, {}, tx);
    });
  }

  /** Moves savings back to the salary account. Idempotent per key. */
  async withdraw(userId: string, id: string, amount: number, key: string) {
    const wallet = await this.find(userId, id);
    await this.db.transaction(async (tx) => {
      const walletAccount = await this.ledger.walletAccount(tx, userId, id);
      await this.ledger.lock(tx, walletAccount);
      const reference = `withdrawal:${userId}:${key}`;
      const [done] = await tx
        .select({ id: ledgerTransactions.id })
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.reference, reference));
      if (done) return;
      if ((await this.ledger.balance(tx, walletAccount)) < amount) {
        throw new BadRequestException('Not enough in this wallet');
      }
      const salary = await this.ledger.account(tx, userId, 'salary');
      await this.ledger.post(tx, {
        userId,
        type: 'wallet_withdrawal',
        reference,
        description: `${formatNaira(amount)} from ${wallet.name} to salary account`,
        postings: [
          { accountId: walletAccount, amount: -amount },
          { accountId: salary, amount },
        ],
      });
      await this.log(userId, 'wallet.withdrawal', id, { amount }, tx);
    });
    return this.get(userId, id);
  }

  private async find(userId: string, id: string) {
    const [wallet] = await this.db
      .select()
      .from(wallets)
      .where(and(eq(wallets.id, id), eq(wallets.userId, userId), isNull(wallets.archivedAt)));
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }

  private log(userId: string, action: string, id: string, metadata: Record<string, unknown>, tx?: Tx) {
    return this.audit.log(
      { actorId: userId, actorRole: 'customer', action, targetType: 'wallet', targetId: id, metadata },
      tx,
    );
  }
}
