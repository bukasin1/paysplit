import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { formatNaira } from '../common/money.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { Database, Tx } from '../database/database.js';
import { beneficiaries, payins, splitItems, splitRules, splitRuns, transfers, wallets } from '../database/schema.js';
import { Jobs, type RunSplitJob, type SendTransferJob } from '../jobs.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { JOB_QUEUE, type JobQueue } from '../providers/job-queue.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';
import { planAllocations } from './allocation.js';
import { refreshRunStatus } from './run-status.js';

interface ExecuteInput {
  userId: string;
  trigger: 'automatic' | 'manual';
  /** One run per key, ever: `payin:<id>` for automatic runs, the client's Idempotency-Key for manual ones. */
  idempotencyKey: string;
  payinId?: string;
  /** What percentages are taken from. Defaults to the available balance. */
  baseAmount?: number;
}

/**
 * Executes split rules against the salary account. Wallet allocations settle in the same
 * database transaction; beneficiary transfers are recorded as pending and paid by a job.
 */
@Injectable()
export class SplitRunsService implements OnApplicationBootstrap {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  async onApplicationBootstrap() {
    await this.jobs.subscribe<RunSplitJob>(Jobs.runSplit, (job) => this.runForPayin(job.payinId));
    await this.jobs.subscribe(Jobs.sweepPayins, () => this.sweep());
    await this.jobs.schedule(Jobs.sweepPayins, '*/5 * * * *');
  }

  /** Automatic run for a confirmed salary pay-in. Percentages use the salary amount. */
  async runForPayin(payinId: string): Promise<void> {
    const [payin] = await this.db.select().from(payins).where(eq(payins.id, payinId));
    if (!payin) return;
    await this.execute({
      userId: payin.userId,
      trigger: 'automatic',
      idempotencyKey: `payin:${payin.id}`,
      payinId: payin.id,
      baseAmount: payin.amount,
    });
  }

  /** "Run now": splits what is currently in the salary account. Replaying the same key returns the same run. */
  async runNow(userId: string, key: string) {
    const idempotencyKey = `manual:${userId}:${key}`;
    const existing = await this.findByKey(this.db, idempotencyKey);
    if (existing) return this.get(userId, existing.id);

    const preview = await this.preview(userId);
    if (preview.items.length === 0) throw new BadRequestException('Add an active split rule first');
    if (preview.availableAmount <= 0) throw new BadRequestException('Your salary account is empty');
    const { runId } = await this.execute({
      userId,
      trigger: 'manual',
      idempotencyKey,
    });
    return this.get(userId, runId);
  }

  /** What a run would do right now. Writes nothing. */
  async preview(userId: string) {
    const salary = await this.ledger.account(this.db, userId, 'salary');
    const available = await this.ledger.balance(this.db, salary);
    const rules = await this.activeRules(this.db, userId);
    const plan = planAllocations(rules, available, available);
    const byId = new Map(rules.map((rule) => [rule.id, rule]));
    return {
      availableAmount: available,
      allocatedAmount: plan.allocatedAmount,
      remainderAmount: plan.remainderAmount,
      items: plan.allocations.map((allocation) => {
        const rule = byId.get(allocation.ruleId)!;
        return {
          ruleId: rule.id,
          destinationType: rule.walletId ? 'wallet' : 'beneficiary',
          destinationName: rule.destinationName,
          method: rule.method,
          value: rule.value,
          priority: rule.priority,
          requestedAmount: allocation.requestedAmount,
          amount: allocation.amount,
          status: allocation.status,
        };
      }),
    };
  }

  async execute(input: ExecuteInput): Promise<{ runId: string; created: boolean }> {
    const { userId } = input;
    const result = await this.db.transaction(async (tx) => {
      const existing = await this.findByKey(tx, input.idempotencyKey);
      if (existing)
        return {
          runId: existing.id,
          created: false,
          transferIds: [] as string[],
        };

      // Serialises runs for this user, so the balance read below cannot be spent twice.
      const salary = await this.ledger.account(tx, userId, 'salary');
      await this.ledger.lock(tx, salary);
      const available = await this.ledger.balance(tx, salary);
      const baseAmount = input.baseAmount ?? available;
      const rules = await this.activeRules(tx, userId);
      const plan = planAllocations(rules, baseAmount, available);

      const [run] = await tx
        .insert(splitRuns)
        .values({
          userId,
          payinId: input.payinId,
          trigger: input.trigger,
          idempotencyKey: input.idempotencyKey,
          status: 'pending',
          baseAmount,
          availableAmount: available,
          allocatedAmount: plan.allocatedAmount,
          remainderAmount: plan.remainderAmount,
        })
        .onConflictDoNothing()
        .returning({ id: splitRuns.id });
      if (!run) {
        const raced = await this.findByKey(tx, input.idempotencyKey);
        return {
          runId: raced!.id,
          created: false,
          transferIds: [] as string[],
        };
      }

      const byId = new Map(rules.map((rule) => [rule.id, rule]));
      const inTransit = await this.ledger.account(tx, userId, 'in_transit');
      const transferIds: string[] = [];

      for (const allocation of plan.allocations) {
        const rule = byId.get(allocation.ruleId)!;
        const skipped = allocation.status === 'skipped';
        const [item] = await tx
          .insert(splitItems)
          .values({
            runId: run.id,
            ruleId: rule.id,
            walletId: rule.walletId,
            beneficiaryId: rule.beneficiaryId,
            rule: {
              method: rule.method,
              value: rule.value,
              priority: rule.priority,
              destinationName: rule.destinationName,
            },
            requestedAmount: allocation.requestedAmount,
            amount: allocation.amount,
            status: skipped ? 'skipped' : rule.walletId ? 'completed' : 'pending',
            reason: skipped ? 'Not enough left in the salary account' : null,
          })
          .returning({ id: splitItems.id });
        if (skipped) continue;

        if (rule.walletId) {
          const wallet = await this.ledger.walletAccount(tx, userId, rule.walletId);
          await this.ledger.post(tx, {
            userId,
            type: 'wallet_allocation',
            reference: `split-item:${item.id}`,
            description: `Saved to ${rule.destinationName}`,
            splitItemId: item.id,
            postings: [
              { accountId: salary, amount: -allocation.amount },
              { accountId: wallet, amount: allocation.amount },
            ],
          });
        } else {
          const [transfer] = await tx
            .insert(transfers)
            .values({
              userId,
              beneficiaryId: rule.beneficiaryId!,
              splitItemId: item.id,
              // Sent to the provider as its idempotency key; lowercase alphanumeric suits every provider.
              reference: `ps${item.id.replaceAll('-', '')}`,
              provider: this.payments.name,
              amount: allocation.amount,
              narration: rule.narration ?? 'PaySplit salary split',
              status: 'pending',
            })
            .returning({ id: transfers.id });
          await this.ledger.post(tx, {
            userId,
            type: 'transfer_out',
            reference: `transfer:${transfer.id}:out`,
            description: `Transfer to ${rule.destinationName}`,
            splitItemId: item.id,
            transferId: transfer.id,
            postings: [
              { accountId: salary, amount: -allocation.amount },
              { accountId: inTransit, amount: allocation.amount },
            ],
          });
          transferIds.push(transfer.id);
        }
      }
      await refreshRunStatus(tx, run.id);

      return { runId: run.id, created: true, transferIds, plan, baseAmount };
    });

    for (const transferId of result.transferIds) {
      await this.jobs.publish<SendTransferJob>(
        Jobs.sendTransfer,
        { transferId },
        { singletonKey: `transfer:${transferId}` },
      );
    }
    if ('plan' in result && result.plan) {
      const paid = result.plan.allocations.filter((a) => a.status === 'allocated').length;
      await this.notifications.notify(userId, {
        type: 'split_executed',
        title: 'Salary split',
        body: `${formatNaira(result.plan.allocatedAmount)} was split across ${paid} destination${paid === 1 ? '' : 's'}. ${formatNaira(result.plan.remainderAmount)} stays in your salary account.`,
        link: `/transactions/runs/${result.runId}`,
      });
    }
    return { runId: result.runId, created: result.created };
  }

  /** Pay-ins whose split job was lost (e.g. a crash right after the webhook). */
  async sweep(): Promise<void> {
    const missed = await this.db
      .select({ id: payins.id })
      .from(payins)
      .leftJoin(splitRuns, eq(splitRuns.payinId, payins.id))
      .where(and(isNull(splitRuns.id), lt(payins.createdAt, new Date(Date.now() - 2 * 60_000))))
      .limit(100);
    for (const { id } of missed) {
      await this.jobs.publish<RunSplitJob>(Jobs.runSplit, { payinId: id }, { singletonKey: `payin:${id}` });
    }
  }

  list(userId: string) {
    return this.db
      .select()
      .from(splitRuns)
      .where(eq(splitRuns.userId, userId))
      .orderBy(desc(splitRuns.createdAt))
      .limit(50);
  }

  async get(userId: string | null, runId: string) {
    const [run] = await this.db
      .select()
      .from(splitRuns)
      .where(and(eq(splitRuns.id, runId), userId ? eq(splitRuns.userId, userId) : undefined));
    if (!run) throw new NotFoundException('Split run not found');
    const items = await this.db
      .select({
        item: splitItems,
        transfer: {
          id: transfers.id,
          reference: transfers.reference,
          status: transfers.status,
          failureReason: transfers.failureReason,
        },
      })
      .from(splitItems)
      .leftJoin(transfers, eq(transfers.splitItemId, splitItems.id))
      .where(eq(splitItems.runId, runId))
      .orderBy(sql`(${splitItems.rule}->>'priority')::int`, splitItems.id);
    return {
      ...run,
      items: items.map(({ item, transfer }) => ({ ...item, transfer })),
    };
  }

  private async findByKey(tx: Tx, idempotencyKey: string) {
    const [run] = await tx
      .select({ id: splitRuns.id })
      .from(splitRuns)
      .where(eq(splitRuns.idempotencyKey, idempotencyKey));
    return run;
  }

  /** Active rules whose destination still exists, with a display name. */
  private async activeRules(tx: Tx, userId: string) {
    const rows = await tx
      .select({
        rule: splitRules,
        walletName: wallets.name,
        walletArchivedAt: wallets.archivedAt,
        accountName: beneficiaries.accountName,
        nickname: beneficiaries.nickname,
        narration: beneficiaries.narration,
        beneficiaryArchivedAt: beneficiaries.archivedAt,
      })
      .from(splitRules)
      .leftJoin(wallets, eq(wallets.id, splitRules.walletId))
      .leftJoin(beneficiaries, eq(beneficiaries.id, splitRules.beneficiaryId))
      .where(and(eq(splitRules.userId, userId), eq(splitRules.active, true), isNull(splitRules.deletedAt)));
    return rows
      .filter((row) => !row.walletArchivedAt && !row.beneficiaryArchivedAt)
      .map((row) => ({
        ...row.rule,
        destinationName: row.walletName ?? row.nickname ?? row.accountName ?? 'Destination',
        narration: row.narration,
      }));
  }
}
