import { createHash } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { webhookEvents } from '../database/schema.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';
import { PayinsService } from './payins.service.js';
import { TransfersService } from './transfers.service.js';

/**
 * Payment provider callbacks. Signature-checked on the raw body, stored once per event key,
 * and safe to redeliver: a failed event is reprocessed, a processed one is acknowledged.
 */
@Injectable()
export class PaymentWebhooksService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly payins: PayinsService,
    private readonly transfers: TransfersService,
  ) {}

  async handle(rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>): Promise<void> {
    if (!rawBody || !this.payments.verifyWebhook(rawBody, headers)) {
      throw new UnauthorizedException('Invalid signature');
    }
    const payload = JSON.parse(rawBody.toString('utf8')) as unknown;
    const event = this.payments.parseWebhook(payload);
    const provider = this.payments.name;
    const eventKey = event?.eventKey ?? `unhandled:${createHash('sha256').update(rawBody).digest('hex')}`;
    const eventType = event?.type ?? String((payload as { eventType?: unknown })?.eventType ?? 'unknown');
    const where = and(eq(webhookEvents.provider, provider), eq(webhookEvents.eventKey, eventKey));

    await this.db
      .insert(webhookEvents)
      .values({ provider, eventKey, eventType, payload, status: event ? 'received' : 'ignored' })
      .onConflictDoNothing();
    const [stored] = await this.db.select({ status: webhookEvents.status }).from(webhookEvents).where(where);
    if (!event || stored.status === 'processed' || stored.status === 'ignored') return;

    try {
      const handled =
        event.type === 'salary_received'
          ? (await this.payins.record(event)) !== null
          : event.status !== 'pending' &&
            (await this.transfers.applyStatus(event.reference, event.status, event.failureReason));
      await this.db
        .update(webhookEvents)
        .set({ status: handled ? 'processed' : 'ignored', error: null, processedAt: new Date() })
        .where(where);
    } catch (error) {
      await this.db
        .update(webhookEvents)
        .set({ status: 'failed', error: (error as Error).message })
        .where(where);
      throw error;
    }
  }
}
