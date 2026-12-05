import { createHash } from 'node:crypto';
import {
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  type RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';
import type { Database } from '../database/database.js';
import { webhookEvents } from '../database/schema.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../providers/payment-provider.js';
import { PayinsService } from './payins.service.js';
import { TransfersService } from './transfers.service.js';

/**
 * Payment provider callbacks. Signature-checked on the raw body, stored once per event key,
 * and safe to redeliver: a failed event is reprocessed, a processed one is acknowledged.
 */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('webhooks')
export class PaymentWebhookController {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly payins: PayinsService,
    private readonly transfers: TransfersService,
  ) {}

  @Post('payments')
  @HttpCode(200)
  async handle(@Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
    if (!req.rawBody || !this.payments.verifyWebhook(req.rawBody, headers)) {
      throw new UnauthorizedException('Invalid signature');
    }
    const payload = req.body as unknown;
    const event = this.payments.parseWebhook(payload);
    const provider = this.payments.name;
    const eventKey = event?.eventKey ?? `unhandled:${createHash('sha256').update(req.rawBody).digest('hex')}`;
    const eventType = event?.type ?? String((payload as { eventType?: unknown })?.eventType ?? 'unknown');
    const where = and(eq(webhookEvents.provider, provider), eq(webhookEvents.eventKey, eventKey));

    await this.db
      .insert(webhookEvents)
      .values({
        provider,
        eventKey,
        eventType,
        payload,
        status: event ? 'received' : 'ignored',
      })
      .onConflictDoNothing();
    const [stored] = await this.db.select({ status: webhookEvents.status }).from(webhookEvents).where(where);
    if (!event || stored.status === 'processed' || stored.status === 'ignored') return { received: true };

    try {
      const handled =
        event.type === 'salary_received'
          ? (await this.payins.record(event)) !== null
          : event.status !== 'pending' &&
            (await this.transfers.applyStatus(event.reference, event.status, event.failureReason));
      await this.db
        .update(webhookEvents)
        .set({
          status: handled ? 'processed' : 'ignored',
          error: null,
          processedAt: new Date(),
        })
        .where(where);
    } catch (error) {
      await this.db
        .update(webhookEvents)
        .set({ status: 'failed', error: (error as Error).message })
        .where(where);
      throw error;
    }
    return { received: true };
  }
}
