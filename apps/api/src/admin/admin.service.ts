import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, countDistinct, desc, eq, ilike, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { BeneficiariesService } from '../beneficiaries/beneficiaries.service.js';
import { AuditService } from '../common/audit.service.js';
import { kobo } from '../common/http.js';
import type { Database } from '../database/database.js';
import {
  auditLogs,
  beneficiaries,
  kycVerifications,
  type KycStatus,
  payins,
  salaryAccounts,
  splitRuns,
  testPayins,
  transfers,
  type TransferStatus,
  users,
} from '../database/schema.js';
import { PaymentWebhooksService } from '../payments/payment-webhooks.service.js';
import { SalaryAccountsService } from '../payments/salary-accounts.service.js';
import { TransfersService } from '../payments/transfers.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';
import { RulesService } from '../rules/rules.service.js';
import { SplitRunsService } from '../splits/split-runs.service.js';
import { TransactionsService, type TransactionsQuery } from '../transactions/transactions.service.js';
import type { User } from '../users/user.js';
import { WalletsService } from '../wallets/wallets.service.js';

const PAGE_SIZE = 20;
const page = z.coerce.number().int().min(1).default(1);

export const usersQuery = z.object({
  search: z.string().trim().max(100).optional(),
  /** A KYC status, or `unverified` for everyone not yet approved. */
  kycStatus: z.string().max(30).optional(),
  page,
});
export type UsersQuery = z.infer<typeof usersQuery>;

export const pageQuery = z.object({ page });
export type PageQuery = z.infer<typeof pageQuery>;

export const transfersQuery = z.object({
  status: z.enum(['pending', 'successful', 'failed', 'reversed']).optional(),
  page,
});
export type TransfersQuery = z.infer<typeof transfersQuery>;

export const testPayinSchema = z.object({
  userId: z.uuid(),
  /** Kobo; up to ₦100m. */
  amount: kobo.max(10_000_000_000),
  narration: z.string().trim().max(100).optional(),
});
export type TestPayinDto = z.infer<typeof testPayinSchema>;

const admin = alias(users, 'admin');
const offset = (p: number) => (p - 1) * PAGE_SIZE;
const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/** Why a user can't receive a test pay-in, or null when they can. */
function payinBlocker(u: { kycStatus: KycStatus; disabledAt: Date | null; salaryAccountStatus: string | null }) {
  if (u.disabledAt) return 'Account is disabled';
  if (u.kycStatus !== 'approved') return 'Identity is not verified';
  if (u.salaryAccountStatus !== 'active') return 'No active salary account';
  return null;
}

/** Back-office reads plus sandbox test pay-ins. Every route is admin-only. */
@Injectable()
export class AdminService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly webhooks: PaymentWebhooksService,
    private readonly salaryAccounts: SalaryAccountsService,
    private readonly transfers: TransfersService,
    private readonly wallets: WalletsService,
    private readonly beneficiaries: BeneficiariesService,
    private readonly rules: RulesService,
    private readonly runs: SplitRunsService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionsService,
  ) {}

  async overview() {
    const [people] = await this.db
      .select({
        total: count(),
        verified: sql<number>`count(*) filter (where ${users.kycStatus} = 'approved')`.mapWith(Number),
        pendingVerification:
          sql<number>`count(*) filter (where ${users.kycStatus} in ('in_progress', 'pending_review'))`.mapWith(Number),
      })
      .from(users)
      .where(eq(users.role, 'customer'));
    const [salary] = await this.db
      .select({
        total: sql<number>`coalesce(sum(${payins.amount}), 0)`.mapWith(Number),
        count: count(),
        recipients: countDistinct(payins.userId),
      })
      .from(payins);
    const [recentUsers, recentPayins] = await Promise.all([this.users({ page: 1 }), this.payins({ page: 1 })]);
    return {
      users: people,
      salary,
      recentUsers: recentUsers.items.slice(0, 5),
      recentPayins: recentPayins.items.slice(0, 5),
    };
  }

  async users({ search, kycStatus, page: p }: UsersQuery) {
    const term = search ? `%${escapeLike(search)}%` : undefined;
    const where = and(
      eq(users.role, 'customer'),
      term ? or(ilike(users.email, term), ilike(sql`${users.firstName} || ' ' || ${users.lastName}`, term)) : undefined,
      kycStatus === 'unverified'
        ? ne(users.kycStatus, 'approved')
        : kycStatus
          ? eq(users.kycStatus, kycStatus as KycStatus)
          : undefined,
    );
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        country: users.country,
        emailVerified: users.emailVerified,
        kycStatus: users.kycStatus,
        disabledAt: users.disabledAt,
        createdAt: users.createdAt,
        monthlySalary: users.monthlySalary,
        expectedPayDay: users.expectedPayDay,
        accountNumber: salaryAccounts.accountNumber,
        bankName: salaryAccounts.bankName,
        salaryAccountStatus: salaryAccounts.status,
        totalSalary:
          sql<number>`(select coalesce(sum(${payins.amount}), 0) from ${payins} where ${payins.userId} = ${users.id})`.mapWith(
            Number,
          ),
      })
      .from(users)
      .leftJoin(salaryAccounts, eq(salaryAccounts.userId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(PAGE_SIZE)
      .offset(offset(p));
    const [{ total }] = await this.db.select({ total: count() }).from(users).where(where);
    return {
      items: rows.map((row) => ({ ...row, testPayinBlocker: payinBlocker(row) })),
      total,
      page: p,
      pageSize: PAGE_SIZE,
    };
  }

  /** The customer's ledger history, with the same filters and cursor paging they see. */
  userTransactions(id: string, query: TransactionsQuery) {
    return this.transactions.list(id, query);
  }

  async user(id: string) {
    const [profile] = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        country: users.country,
        employerName: users.employerName,
        monthlySalary: users.monthlySalary,
        expectedPayDay: users.expectedPayDay,
        emailVerified: users.emailVerified,
        kycStatus: users.kycStatus,
        disabledAt: users.disabledAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.id, id), eq(users.role, 'customer')));
    if (!profile) throw new NotFoundException('User not found');
    const [kyc, salaryAccount, wallets, beneficiaryList, rules, recentPayins, runs] = await Promise.all([
      this.db
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, id))
        .orderBy(desc(kycVerifications.createdAt))
        .limit(5),
      this.salaryAccounts.withBalance(id),
      this.wallets.list(id),
      this.beneficiaries.list(id),
      this.rules.list(id),
      this.payinRows(eq(payins.userId, id), 20, 0),
      this.runs.list(id),
    ]);
    return {
      ...profile,
      testPayinBlocker: payinBlocker({ ...profile, salaryAccountStatus: salaryAccount?.status ?? null }),
      kyc,
      salaryAccount,
      wallets,
      beneficiaries: beneficiaryList,
      rules,
      payins: recentPayins,
      runs,
    };
  }

  async payins({ page: p }: PageQuery) {
    const [items, [{ total }]] = await Promise.all([
      this.payinRows(undefined, PAGE_SIZE, offset(p)),
      this.db.select({ total: count() }).from(payins),
    ]);
    return { items, total, page: p, pageSize: PAGE_SIZE };
  }

  run(id: string) {
    return this.runs.get(null, id);
  }

  async transferList({ status, page: p }: TransfersQuery) {
    const where = status ? eq(transfers.status, status as TransferStatus) : undefined;
    const [items, [{ total }]] = await Promise.all([
      this.db
        .select({
          transfer: transfers,
          user: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email },
          beneficiary: {
            accountName: beneficiaries.accountName,
            bankName: beneficiaries.bankName,
            accountNumber: beneficiaries.accountNumber,
          },
        })
        .from(transfers)
        .innerJoin(users, eq(users.id, transfers.userId))
        .innerJoin(beneficiaries, eq(beneficiaries.id, transfers.beneficiaryId))
        .where(where)
        .orderBy(desc(transfers.createdAt))
        .limit(PAGE_SIZE)
        .offset(offset(p)),
      this.db.select({ total: count() }).from(transfers).where(where),
    ]);
    return { items, total, page: p, pageSize: PAGE_SIZE };
  }

  async reconcileTransfers(actor: User) {
    await this.transfers.reconcile(0);
    await this.audit.log({ actorId: actor.id, actorRole: 'admin', action: 'admin.transfers_reconciled' });
    return { queued: true };
  }

  async auditLog({ page: p }: PageQuery) {
    const items = await this.db
      .select({ log: auditLogs, actor: { email: users.email, firstName: users.firstName, lastName: users.lastName } })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(PAGE_SIZE)
      .offset(offset(p));
    return { items, page: p, pageSize: PAGE_SIZE };
  }

  /**
   * Sends a salary payment into the user's salary account through the provider's webhook flow:
   * the provider adapter signs the event exactly as the provider would, and it goes through the
   * same signature check, deduplication, ledger posting and automatic split as a real payment.
   */
  async createTestPayin(actor: User, input: TestPayinDto) {
    const [target] = await this.db
      .select({
        kycStatus: users.kycStatus,
        disabledAt: users.disabledAt,
        salaryAccountStatus: salaryAccounts.status,
        accountReference: salaryAccounts.providerReference,
      })
      .from(users)
      .leftJoin(salaryAccounts, eq(salaryAccounts.userId, users.id))
      .where(and(eq(users.id, input.userId), eq(users.role, 'customer')));
    if (!target) throw new NotFoundException('User not found');
    const blocker = payinBlocker(target);
    if (blocker) throw new BadRequestException(`This user can't receive a test pay-in: ${blocker.toLowerCase()}`);

    const narration = input.narration || 'Test salary payment';
    const webhook = this.payments.simulateSalaryWebhook({
      accountReference: target.accountReference!,
      amount: input.amount,
      senderName: 'PaySplit Test Employer',
      narration,
    });
    if (!webhook) throw new BadRequestException('Test pay-ins only work against the payment sandbox');

    const [row] = await this.db
      .insert(testPayins)
      .values({
        userId: input.userId,
        adminId: actor.id,
        amount: input.amount,
        providerReference: webhook.providerReference,
        narration,
      })
      .returning({ id: testPayins.id });
    await this.audit.log({
      actorId: actor.id,
      actorRole: 'admin',
      action: 'admin.test_payin',
      targetType: 'user',
      targetId: input.userId,
      metadata: { amount: input.amount, providerReference: webhook.providerReference },
    });
    await this.webhooks.handle(webhook.rawBody, webhook.headers);
    return this.testPayin(row.id);
  }

  async testPayin(id: string) {
    const [row] = await this.testPayinRows(eq(testPayins.id, id), 1, 0);
    if (!row) throw new NotFoundException('Test pay-in not found');
    return { ...row, run: row.runId ? await this.runs.get(null, row.runId) : null };
  }

  async testPayinList({ page: p }: PageQuery) {
    const [items, [{ total }]] = await Promise.all([
      this.testPayinRows(undefined, PAGE_SIZE, offset(p)),
      this.db.select({ total: count() }).from(testPayins),
    ]);
    return { items, total, page: p, pageSize: PAGE_SIZE };
  }

  private payinRows(where: SQL | undefined, limit: number, skip: number) {
    return this.db
      .select({
        id: payins.id,
        amount: payins.amount,
        providerReference: payins.providerReference,
        senderName: payins.senderName,
        narration: payins.narration,
        paidAt: payins.paidAt,
        createdAt: payins.createdAt,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email },
        runId: splitRuns.id,
        runStatus: splitRuns.status,
        allocatedAmount: splitRuns.allocatedAmount,
        remainderAmount: splitRuns.remainderAmount,
        isTest: sql<boolean>`${testPayins.id} is not null`,
      })
      .from(payins)
      .innerJoin(users, eq(users.id, payins.userId))
      .leftJoin(splitRuns, eq(splitRuns.payinId, payins.id))
      .leftJoin(testPayins, eq(testPayins.providerReference, payins.providerReference))
      .where(where)
      .orderBy(desc(payins.createdAt))
      .limit(limit)
      .offset(skip);
  }

  private async testPayinRows(where: SQL | undefined, limit: number, skip: number) {
    const rows = await this.db
      .select({
        id: testPayins.id,
        amount: testPayins.amount,
        narration: testPayins.narration,
        providerReference: testPayins.providerReference,
        createdAt: testPayins.createdAt,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email },
        admin: { id: admin.id, firstName: admin.firstName, lastName: admin.lastName },
        payinId: payins.id,
        confirmedAmount: payins.amount,
        runId: splitRuns.id,
        runStatus: splitRuns.status,
      })
      .from(testPayins)
      .innerJoin(users, eq(users.id, testPayins.userId))
      .innerJoin(admin, eq(admin.id, testPayins.adminId))
      .leftJoin(payins, eq(payins.providerReference, testPayins.providerReference))
      .leftJoin(splitRuns, eq(splitRuns.payinId, payins.id))
      .where(where)
      .orderBy(desc(testPayins.createdAt))
      .limit(limit)
      .offset(skip);
    // Never report success before the provider event is confirmed and the split has run.
    return rows.map((row) => ({
      ...row,
      status: !row.payinId ? 'submitted' : !row.runId ? 'confirmed' : row.runStatus,
    }));
  }
}
