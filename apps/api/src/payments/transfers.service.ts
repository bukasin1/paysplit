import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, lt, sql } from 'drizzle-orm';
import { formatNaira } from '../common/money.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { Database } from '../database/database.js';
import { beneficiaries, splitItems, type TransferStatus, transfers } from '../database/schema.js';
import { Jobs, type SendTransferJob } from '../jobs.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { JOB_QUEUE, type JobQueue } from '../providers/job-queue.js';
import { PAYMENT_PROVIDER, type PaymentProvider, type TransferResult } from '../providers/payment-provider.js';
import { refreshRunStatus } from '../splits/run-status.js';

type FinalStatus = Exclude<TransferStatus, 'pending'>;

/** pending -> successful | failed | reversed, and successful -> reversed. Anything else is a duplicate or stale update. */
const canMove = (from: TransferStatus, to: FinalStatus) =>
  from === 'pending' || (from === 'successful' && to === 'reversed');

/** Payouts to external beneficiaries. Money sits in `in_transit` until the provider confirms. */
@Injectable()
export class TransfersService implements OnApplicationBootstrap {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  async onApplicationBootstrap() {
    await this.jobs.subscribe<SendTransferJob>(Jobs.sendTransfer, (job) => this.send(job.transferId));
    await this.jobs.subscribe(Jobs.reconcileTransfers, () => this.reconcile());
    await this.jobs.schedule(Jobs.reconcileTransfers, '* * * * *');
  }

  /**
   * Pays a pending transfer. Never pays twice: after a first attempt (which may have
   * timed out after reaching the provider) the provider is asked before trying again.
   */
  async send(transferId: string): Promise<void> {
    const [row] = await this.db
      .select({ transfer: transfers, beneficiary: beneficiaries })
      .from(transfers)
      .innerJoin(beneficiaries, eq(beneficiaries.id, transfers.beneficiaryId))
      .where(eq(transfers.id, transferId));
    if (!row || row.transfer.status !== 'pending') return;
    const { transfer, beneficiary } = row;

    if (transfer.attempts > 0) {
      const known = await this.payments.getTransfer(transfer.reference);
      if (known.status !== 'not_found') return this.applyResult(transfer.reference, known);
    }

    await this.db
      .update(transfers)
      .set({ attempts: sql`${transfers.attempts} + 1` })
      .where(eq(transfers.id, transfer.id));
    const result = await this.payments.initiateTransfer({
      reference: transfer.reference,
      amount: transfer.amount,
      bankCode: beneficiary.bankCode,
      accountNumber: beneficiary.accountNumber,
      accountName: beneficiary.accountName,
      narration: transfer.narration ?? 'PaySplit transfer',
    });
    await this.applyResult(transfer.reference, result);
  }

  /**
   * Re-checks pending transfers with the provider (missed webhooks, crashed workers).
   * The schedule skips transfers younger than a minute, which their own job is still handling.
   */
  async reconcile(minAgeMs = 60_000): Promise<void> {
    const stuck = await this.db
      .select({ id: transfers.id })
      .from(transfers)
      .where(and(eq(transfers.status, 'pending'), lt(transfers.updatedAt, new Date(Date.now() - minAgeMs))))
      .limit(100);
    for (const { id } of stuck) {
      await this.jobs.publish<SendTransferJob>(
        Jobs.sendTransfer,
        { transferId: id },
        { singletonKey: `transfer:${id}` },
      );
    }
  }

  /** Moves a transfer to a final state once and posts the matching journal. False when nothing changed. */
  async applyStatus(
    reference: string,
    status: FinalStatus,
    failureReason?: string,
    providerReference?: string,
  ): Promise<boolean> {
    const reason = status === 'successful' ? null : (failureReason ?? `Transfer ${status}`);
    const changed = await this.db.transaction(async (tx) => {
      const [transfer] = await tx.select().from(transfers).where(eq(transfers.reference, reference)).for('update');
      if (!transfer || !canMove(transfer.status, status)) return null;
      const { id, userId, amount } = transfer;
      const inTransit = await this.ledger.account(tx, userId, 'in_transit');
      const external = await this.ledger.account(tx, userId, 'external');

      if (status === 'successful') {
        await this.ledger.post(tx, {
          userId,
          type: 'transfer_settled',
          reference: `transfer:${id}:settled`,
          description: 'Transfer settled',
          transferId: id,
          postings: [
            { accountId: inTransit, amount: -amount },
            { accountId: external, amount },
          ],
        });
      } else {
        // Failed or reversed: the money goes back to the salary account.
        const salary = await this.ledger.account(tx, userId, 'salary');
        await this.ledger.post(tx, {
          userId,
          type: 'transfer_reversed',
          reference: `transfer:${id}:refund`,
          description: status === 'reversed' ? 'Transfer reversed' : 'Transfer failed',
          transferId: id,
          postings: [
            {
              accountId: transfer.status === 'successful' ? external : inTransit,
              amount: -amount,
            },
            { accountId: salary, amount },
          ],
        });
      }

      await tx
        .update(transfers)
        .set({
          status,
          failureReason: reason,
          ...(providerReference && { providerReference }),
        })
        .where(eq(transfers.id, id));
      if (transfer.splitItemId) {
        const [item] = await tx
          .update(splitItems)
          .set(status === 'successful' ? { status: 'completed', reason: null } : { status: 'failed', reason })
          .where(eq(splitItems.id, transfer.splitItemId))
          .returning({ runId: splitItems.runId });
        await refreshRunStatus(tx, item.runId);
      }
      return transfer;
    });
    if (!changed) return false;

    const [beneficiary] = await this.db
      .select({ name: beneficiaries.accountName })
      .from(beneficiaries)
      .where(eq(beneficiaries.id, changed.beneficiaryId));
    const sent = `${formatNaira(changed.amount)} to ${beneficiary?.name ?? 'your beneficiary'}`;
    await this.notifications.notify(
      changed.userId,
      status === 'successful'
        ? {
            type: 'transfer_successful',
            title: 'Transfer sent',
            body: `Sent ${sent}.`,
            link: '/transactions',
          }
        : {
            type: `transfer_${status}`,
            title: status === 'reversed' ? 'Transfer reversed' : 'Transfer failed',
            body: `The transfer of ${sent} ${status === 'reversed' ? 'was reversed' : 'failed'}. The money is back in your salary account.`,
            link: '/transactions',
          },
    );
    return true;
  }

  private async applyResult(reference: string, result: TransferResult): Promise<void> {
    if (result.status === 'pending' || result.status === 'not_found') {
      // Still in flight: the webhook or the next reconcile settles it.
      await this.db
        .update(transfers)
        .set({
          updatedAt: new Date(),
          ...(result.providerReference && {
            providerReference: result.providerReference,
          }),
        })
        .where(eq(transfers.reference, reference));
      return;
    }
    await this.applyStatus(reference, result.status, result.failureReason, result.providerReference);
  }
}
