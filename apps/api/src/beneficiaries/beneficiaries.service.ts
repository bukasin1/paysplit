import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import type { Database, Tx } from '../database/database.js';
import { beneficiaries, splitRules } from '../database/schema.js';
import { type Bank, PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';

export const accountLookupSchema = z.object({
  bankCode: z.string().regex(/^[\w-]{2,10}$/, 'Choose a bank'),
  accountNumber: z.string().regex(/^\d{10}$/, 'Account numbers have 10 digits'),
});
export type AccountLookupDto = z.infer<typeof accountLookupSchema>;

export const beneficiarySchema = accountLookupSchema.extend({
  nickname: z.string().trim().max(60).nullish(),
  category: z.string().trim().min(1).max(40),
  narration: z.string().trim().max(60).nullish(),
});
export type BeneficiaryDto = z.infer<typeof beneficiarySchema>;
export const updateBeneficiarySchema = beneficiarySchema
  .pick({ nickname: true, category: true, narration: true })
  .partial();
export type UpdateBeneficiaryDto = z.infer<typeof updateBeneficiarySchema>;

const BANKS_TTL_MS = 24 * 60 * 60 * 1000;

/** External bank accounts the user pays. The account name always comes from the provider, never the client. */
@Injectable()
export class BeneficiariesService {
  private banksCache?: { at: number; banks: Bank[] };

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly audit: AuditService,
  ) {}

  async banks(): Promise<Bank[]> {
    if (!this.banksCache || Date.now() - this.banksCache.at > BANKS_TTL_MS) {
      const banks = await this.payments.listBanks();
      this.banksCache = { at: Date.now(), banks: banks.sort((a, b) => a.name.localeCompare(b.name)) };
    }
    return this.banksCache.banks;
  }

  async resolve({ bankCode, accountNumber }: AccountLookupDto) {
    const bank = (await this.banks()).find((b) => b.code === bankCode);
    if (!bank) throw new NotFoundException('Unknown bank');
    const accountName = await this.payments.resolveAccount(bankCode, accountNumber);
    if (!accountName) throw new NotFoundException('No account found with those details');
    return { accountName, accountNumber, bankCode, bankName: bank.name };
  }

  list(userId: string) {
    return this.db
      .select()
      .from(beneficiaries)
      .where(and(eq(beneficiaries.userId, userId), isNull(beneficiaries.archivedAt)))
      .orderBy(asc(beneficiaries.createdAt));
  }

  async create(userId: string, input: BeneficiaryDto) {
    const [duplicate] = await this.db
      .select({ id: beneficiaries.id })
      .from(beneficiaries)
      .where(
        and(
          eq(beneficiaries.userId, userId),
          eq(beneficiaries.bankCode, input.bankCode),
          eq(beneficiaries.accountNumber, input.accountNumber),
          isNull(beneficiaries.archivedAt),
        ),
      );
    if (duplicate) throw new ConflictException('You already saved this account');

    const account = await this.resolve(input);
    const [row] = await this.db
      .insert(beneficiaries)
      .values({ userId, ...input, ...account })
      .returning();
    await this.log(userId, 'beneficiary.created', row.id, { bankName: row.bankName });
    return row;
  }

  async update(userId: string, id: string, input: UpdateBeneficiaryDto) {
    await this.find(userId, id);
    const [row] = await this.db.update(beneficiaries).set(input).where(eq(beneficiaries.id, id)).returning();
    await this.log(userId, 'beneficiary.updated', id, input);
    return row;
  }

  /** Transfers already in flight still complete; the rule is removed so no new ones start. */
  async archive(userId: string, id: string): Promise<void> {
    await this.find(userId, id);
    await this.db.transaction(async (tx) => {
      const now = new Date();
      await tx.update(beneficiaries).set({ archivedAt: now }).where(eq(beneficiaries.id, id));
      await tx
        .update(splitRules)
        .set({ deletedAt: now, active: false })
        .where(and(eq(splitRules.beneficiaryId, id), isNull(splitRules.deletedAt)));
      await this.log(userId, 'beneficiary.archived', id, {}, tx);
    });
  }

  private async find(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(beneficiaries)
      .where(and(eq(beneficiaries.id, id), eq(beneficiaries.userId, userId), isNull(beneficiaries.archivedAt)));
    if (!row) throw new NotFoundException('Beneficiary not found');
    return row;
  }

  private log(userId: string, action: string, id: string, metadata: Record<string, unknown>, tx?: Tx) {
    return this.audit.log(
      { actorId: userId, actorRole: 'customer', action, targetType: 'beneficiary', targetId: id, metadata },
      tx,
    );
  }
}
