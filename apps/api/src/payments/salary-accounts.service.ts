import { Inject, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { salaryAccounts } from '../database/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import type { IdType } from '../providers/kyc-provider.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';
import type { User } from '../users/user.js';

export type SalaryAccount = typeof salaryAccounts.$inferSelect;

/** The dedicated account each user's employer pays salary into. */
@Injectable()
export class SalaryAccountsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly ledger: LedgerService,
  ) {}

  async find(userId: string): Promise<SalaryAccount | undefined> {
    const [row] = await this.db.select().from(salaryAccounts).where(eq(salaryAccounts.userId, userId));
    return row;
  }

  /** The account and its balance, derived from the ledger. */
  async withBalance(userId: string) {
    const account = await this.find(userId);
    if (!account) return null;
    const ledgerAccount = await this.ledger.account(this.db, userId, 'salary');
    return {
      ...account,
      balance: await this.ledger.balance(this.db, ledgerAccount),
    };
  }

  /** One account per user: calling again returns the existing one. */
  async provision(
    user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>,
    /** The BVN/NIN from KYC; international users have none. */
    id?: { idType: IdType; idNumber: string },
  ): Promise<SalaryAccount> {
    const existing = await this.find(user.id);
    if (existing) return existing;

    const name = `${user.firstName} ${user.lastName}`;
    const details = await this.payments.createSalaryAccount({
      reference: `PS-${user.id}`,
      accountName: `PaySplit ${name}`,
      customerName: name,
      customerEmail: user.email,
      ...(id && { [id.idType]: id.idNumber }),
    });
    const [row] = await this.db
      .insert(salaryAccounts)
      .values({
        userId: user.id,
        provider: this.payments.name,
        ...details,
        status: 'active',
      })
      .onConflictDoNothing()
      .returning();
    return row ?? (await this.find(user.id))!;
  }
}
