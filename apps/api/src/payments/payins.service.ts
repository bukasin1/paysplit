import { Inject, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import { formatNaira } from '../common/money.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { Database } from '../database/database.js';
import { payins, salaryAccounts } from '../database/schema.js';
import { Jobs, type RunSplitJob } from '../jobs.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { JOB_QUEUE, type JobQueue } from '../providers/job-queue.js';
import { PAYMENT_PROVIDER, type PaymentEvent, type PaymentProvider } from '../providers/payment-provider.js';

type SalaryEvent = Extract<PaymentEvent, { type: 'salary_received' }>;

/** Confirmed salary credits into salary accounts. */
@Injectable()
export class PayinsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Records a salary credit once (keyed by the provider's transaction reference),
   * posts it to the ledger and queues the automatic split. Null when the account isn't ours.
   */
  async record(event: SalaryEvent): Promise<{ payinId: string; created: boolean } | null> {
    if (!Number.isSafeInteger(event.amount) || event.amount <= 0) return null;
    const [account] = await this.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.providerReference, event.accountReference));
    if (!account) return null;
    const { userId } = account;
    const provider = this.payments.name;

    const result = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(payins)
        .values({
          userId,
          salaryAccountId: account.id,
          provider,
          providerReference: event.providerReference,
          amount: event.amount,
          senderName: event.senderName,
          narration: event.narration,
          paidAt: event.paidAt,
        })
        .onConflictDoNothing()
        .returning({ id: payins.id });

      if (!created) {
        const [existing] = await tx
          .select({ id: payins.id })
          .from(payins)
          .where(and(eq(payins.provider, provider), eq(payins.providerReference, event.providerReference)));
        return { payinId: existing.id, created: false };
      }

      const external = await this.ledger.account(tx, userId, 'external');
      const salary = await this.ledger.account(tx, userId, 'salary');
      await this.ledger.post(tx, {
        userId,
        type: 'salary_payin',
        reference: `payin:${created.id}`,
        description: `Salary from ${event.senderName ?? 'employer'}`,
        payinId: created.id,
        postings: [
          { accountId: external, amount: -event.amount },
          { accountId: salary, amount: event.amount },
        ],
      });
      return { payinId: created.id, created: true };
    });

    if (result.created) {
      // If this publish is lost, the split sweep picks the pay-in up.
      await this.jobs.publish<RunSplitJob>(
        Jobs.runSplit,
        { payinId: result.payinId },
        { singletonKey: `payin:${result.payinId}` },
      );
      await this.notifications.notify(userId, {
        type: 'salary_received',
        title: 'Salary received',
        body: `${formatNaira(event.amount)} arrived in your salary account. PaySplit is splitting it now.`,
        link: '/transactions',
      });
    }
    return result;
  }
}
