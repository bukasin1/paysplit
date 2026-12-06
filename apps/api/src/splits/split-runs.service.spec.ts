import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, createUser } from '../../test/test-db.js';
import type { NotificationsService } from '../common/notifications.service.js';
import type { Database } from '../database/database.js';
import {
  beneficiaries,
  type LedgerAccountType,
  salaryAccounts,
  splitItems,
  splitRules,
  splitRuns,
  transfers,
  wallets,
} from '../database/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import type { JobQueue } from '../providers/job-queue.js';
import type { PaymentProvider, TransferResult } from '../providers/payment-provider.js';
import { PayinsService } from '../payments/payins.service.js';
import { TransfersService } from '../payments/transfers.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { SplitRunsService } from './split-runs.service.js';

const NGN = 100; // kobo per naira

function fakeProvider() {
  const state = {
    next: { status: 'pending' } as TransferResult,
    timeout: false,
    initiated: [] as string[],
    known: new Map<string, TransferResult>(),
  };
  const provider = {
    name: 'fake',
    initiateTransfer: async ({ reference }: { reference: string }) => {
      state.initiated.push(reference);
      if (state.timeout) throw new Error('Provider timed out');
      return state.next;
    },
    getTransfer: async (reference: string) => state.known.get(reference) ?? { status: 'not_found' },
  } as unknown as PaymentProvider;
  return { provider, state };
}

describe('salary pay-in and split execution', () => {
  let db: Database;
  let ledger: LedgerService;
  let fake: ReturnType<typeof fakeProvider>;
  let payins: PayinsService;
  let runs: SplitRunsService;
  let transferService: TransfersService;

  beforeAll(async () => {
    db = await createTestDb();
    ledger = new LedgerService(db);
    fake = fakeProvider();
    const jobs: JobQueue = {
      name: 'fake',
      publish: async () => {},
      subscribe: async () => {},
      schedule: async () => {},
    };
    const notifications = {
      notify: async () => {},
    } as unknown as NotificationsService;
    payins = new PayinsService(db, fake.provider, jobs, ledger, notifications);
    runs = new SplitRunsService(db, fake.provider, jobs, ledger, notifications);
    transferService = new TransfersService(db, fake.provider, jobs, ledger, notifications);
  });

  /** ₦600,000 salary; rules: 10% to Savings (priority 1), ₦100,000 to Mum (priority 2). */
  async function setup() {
    const user = await createUser(db, {
      emailVerified: true,
      kycStatus: 'approved',
    });
    const [account] = await db
      .insert(salaryAccounts)
      .values({
        userId: user.id,
        provider: 'fake',
        providerReference: `PS-${user.id}`,
        accountNumber: '1234567890',
        accountName: 'PaySplit Ada Obi',
        bankName: 'Moniepoint',
        status: 'active',
      })
      .returning();
    const [savings] = await db
      .insert(wallets)
      .values({ userId: user.id, name: 'Savings', category: 'savings' })
      .returning();
    const [mum] = await db
      .insert(beneficiaries)
      .values({
        userId: user.id,
        accountName: 'Mum Obi',
        accountNumber: '0123456789',
        bankCode: '058',
        bankName: 'GTBank',
        category: 'family',
      })
      .returning();
    await db.insert(splitRules).values([
      {
        userId: user.id,
        walletId: savings.id,
        method: 'percentage',
        value: 1000,
        priority: 1,
      },
      {
        userId: user.id,
        beneficiaryId: mum.id,
        method: 'fixed',
        value: 100_000 * NGN,
        priority: 2,
      },
    ]);
    return { user, account, savings };
  }

  const salaryEvent = (accountReference: string, amount = 600_000 * NGN) => {
    const ref = randomUUID();
    return {
      type: 'salary_received' as const,
      eventKey: `e:${ref}`,
      providerReference: ref,
      accountReference,
      amount,
      paidAt: new Date(),
    };
  };
  const balance = async (userId: string, type: Exclude<LedgerAccountType, 'wallet'>) =>
    ledger.balance(db, await ledger.account(db, userId, type));

  async function paidAndSplit() {
    const ctx = await setup();
    const { payinId } = (await payins.record(salaryEvent(ctx.account.providerReference)))!;
    await runs.runForPayin(payinId);
    const [transfer] = await db.select().from(transfers).where(eq(transfers.userId, ctx.user.id));
    const runStatus = async () =>
      (await db.select().from(splitRuns).where(eq(splitRuns.userId, ctx.user.id)))[0].status;
    return { ...ctx, transfer, runStatus };
  }

  it('records a salary event once and runs one split per pay-in', async () => {
    const { user, account, savings } = await setup();
    const event = salaryEvent(account.providerReference);

    const first = await payins.record(event);
    expect(first?.created).toBe(true);
    expect(await payins.record(event)).toEqual({
      payinId: first!.payinId,
      created: false,
    });
    expect(await balance(user.id, 'salary')).toBe(600_000 * NGN);

    await runs.runForPayin(first!.payinId);
    await runs.runForPayin(first!.payinId);
    const userRuns = await db.select().from(splitRuns).where(eq(splitRuns.userId, user.id));
    expect(userRuns).toHaveLength(1);
    expect(userRuns[0]).toMatchObject({
      status: 'pending',
      baseAmount: 600_000 * NGN,
      allocatedAmount: 160_000 * NGN,
      remainderAmount: 440_000 * NGN,
    });
    expect((await ledger.walletBalances([savings.id])).get(savings.id)).toBe(60_000 * NGN);
    expect(await balance(user.id, 'in_transit')).toBe(100_000 * NGN);
    expect(await balance(user.id, 'salary')).toBe(440_000 * NGN);
  });

  it('ignores salary for an account that is not ours', async () => {
    expect(await payins.record(salaryEvent('unknown-account'))).toBeNull();
  });

  it('settles a successful transfer and completes the run', async () => {
    const { user, transfer, runStatus } = await paidAndSplit();
    fake.state.timeout = false;
    fake.state.next = { status: 'successful' };

    await transferService.send(transfer.id);
    expect(await runStatus()).toBe('successful');
    expect(await balance(user.id, 'in_transit')).toBe(0);
    expect(await balance(user.id, 'external')).toBe(-500_000 * NGN);
    // A duplicate webhook changes nothing.
    expect(await transferService.applyStatus(transfer.reference, 'successful')).toBe(false);
  });

  it('refunds a failed transfer to the salary account', async () => {
    const { user, transfer, runStatus } = await paidAndSplit();
    fake.state.timeout = false;
    fake.state.next = { status: 'failed', failureReason: 'Invalid account' };

    await transferService.send(transfer.id);
    expect(await runStatus()).toBe('partially_completed');
    expect(await balance(user.id, 'salary')).toBe(540_000 * NGN);
    expect(await balance(user.id, 'in_transit')).toBe(0);
    const [item] = await db.select().from(splitItems).where(eq(splitItems.id, transfer.splitItemId!));
    expect(item).toMatchObject({ status: 'failed', reason: 'Invalid account' });
  });

  it('refunds a transfer reversed after it succeeded', async () => {
    const { user, transfer, runStatus } = await paidAndSplit();
    expect(await transferService.applyStatus(transfer.reference, 'successful')).toBe(true);
    expect(await transferService.applyStatus(transfer.reference, 'reversed')).toBe(true);
    expect(await transferService.applyStatus(transfer.reference, 'reversed')).toBe(false);
    expect(await runStatus()).toBe('partially_completed');
    expect(await balance(user.id, 'salary')).toBe(540_000 * NGN);
    expect(await balance(user.id, 'external')).toBe(-600_000 * NGN);
  });

  it('asks the provider before retrying a transfer that timed out', async () => {
    const { transfer, runStatus } = await paidAndSplit();
    fake.state.timeout = true;
    await expect(transferService.send(transfer.id)).rejects.toThrow('timed out');

    // The first attempt actually went through at the provider.
    fake.state.timeout = false;
    fake.state.known.set(transfer.reference, { status: 'successful' });
    await transferService.send(transfer.id);

    expect(fake.state.initiated.filter((r) => r === transfer.reference)).toHaveLength(1);
    expect(await runStatus()).toBe('successful');
  });

  it('replays a manual run for the same idempotency key', async () => {
    const { user, account } = await setup();
    await payins.record(salaryEvent(account.providerReference));

    const first = await runs.runNow(user.id, 'click-0001');
    const again = await runs.runNow(user.id, 'click-0001');
    expect(again.id).toBe(first.id);
    expect(first.items).toHaveLength(2);
    expect(await db.select().from(splitRuns).where(eq(splitRuns.userId, user.id))).toHaveLength(1);
    expect(await balance(user.id, 'salary')).toBe(440_000 * NGN);
  });

  it('filters history by tab and search', async () => {
    const { user, savings } = await paidAndSplit();
    const history = new TransactionsService(db);
    const list = (q: { category?: 'wallet' | 'beneficiary'; search?: string }) =>
      history.list(user.id, { limit: 30, ...q }).then((p) => p.items);

    const wallet = await list({ category: 'wallet' });
    expect(wallet.map((t) => t.type)).toEqual(['wallet_allocation']);
    expect(wallet[0].wallet).toMatchObject({ id: savings.id, name: 'Savings', category: 'savings' });
    const mum = await list({ search: 'mum' });
    expect(mum.map((t) => t.type)).toEqual(['transfer_out']);
    expect(mum[0].beneficiary?.category).toBe('family');
    expect(await list({ search: '100%' })).toEqual([]);
  });
});
