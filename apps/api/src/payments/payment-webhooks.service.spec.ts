import { UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, createUser } from '../../test/test-db.js';
import type { NotificationsService } from '../common/notifications.service.js';
import type { Database } from '../database/database.js';
import { ledgerTransactions, payins, salaryAccounts, webhookEvents } from '../database/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import type { JobQueue } from '../providers/job-queue.js';
import { MonnifyPaymentProvider } from '../providers/adapters/monnify.payment-provider.js';
import { PaymentWebhooksService } from './payment-webhooks.service.js';
import { PayinsService } from './payins.service.js';
import { TransfersService } from './transfers.service.js';

describe('PaymentWebhooksService', () => {
  let db: Database;
  let webhooks: PaymentWebhooksService;
  const published: string[] = [];
  const monnify = new MonnifyPaymentProvider({
    baseUrl: 'https://sandbox.monnify.com',
    apiKey: 'key',
    secretKey: 'secret',
    contractCode: '123',
    walletAccountNumber: '1234567890',
  });

  beforeAll(async () => {
    db = await createTestDb();
    const ledger = new LedgerService(db);
    const jobs: JobQueue = {
      name: 'fake',
      publish: async (queue: string) => {
        published.push(queue);
      },
      subscribe: async () => {},
      schedule: async () => {},
    };
    const notifications = { notify: async () => {} } as unknown as NotificationsService;
    webhooks = new PaymentWebhooksService(
      db,
      monnify,
      new PayinsService(db, monnify, jobs, ledger, notifications),
      new TransfersService(db, monnify, jobs, ledger, notifications),
    );
  });

  async function salaryWebhook(amount: number) {
    const user = await createUser(db, { emailVerified: true, kycStatus: 'approved' });
    const reference = `acct-${user.id}`;
    await db.insert(salaryAccounts).values({
      userId: user.id,
      provider: 'monnify',
      providerReference: reference,
      accountNumber: '9900000001',
      accountName: 'PaySplit/Ada Obi',
      bankName: 'Test Bank',
      bankCode: '999',
      status: 'active',
    });
    const webhook = monnify.simulateSalaryWebhook({
      accountReference: reference,
      amount,
      senderName: 'Employer',
      narration: 'Salary',
    })!;
    return { user, webhook };
  }

  it('records a signed salary event once, however often it is delivered', async () => {
    const { user, webhook } = await salaryWebhook(60_000_000);
    await webhooks.handle(webhook.rawBody, webhook.headers);
    await webhooks.handle(webhook.rawBody, webhook.headers);

    const rows = await db.select().from(payins).where(eq(payins.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(60_000_000);
    const journals = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.reference, `payin:${rows[0].id}`));
    expect(journals).toHaveLength(1);
    const events = await db.select().from(webhookEvents);
    expect(events.filter((e) => e.status === 'processed')).toHaveLength(1);
  });

  it('rejects an unsigned or tampered event before touching the database', async () => {
    const { user, webhook } = await salaryWebhook(1_000_00);
    const tampered = Buffer.from(`${webhook.rawBody.toString()} `);
    await expect(webhooks.handle(tampered, webhook.headers)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(webhooks.handle(webhook.rawBody, {})).rejects.toBeInstanceOf(UnauthorizedException);
    expect(await db.select().from(payins).where(eq(payins.userId, user.id))).toHaveLength(0);
  });
});
