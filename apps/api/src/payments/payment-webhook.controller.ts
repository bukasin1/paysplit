import { Controller, Headers, HttpCode, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ApiDoc } from '../common/api-docs.js';
import { webhookAckResponse } from '../common/api-responses.js';
import { PaymentWebhooksService } from './payment-webhooks.service.js';

@ApiTags('webhooks')
@Public()
@SkipThrottle()
@Controller('webhooks')
export class PaymentWebhookController {
  constructor(private readonly webhooks: PaymentWebhooksService) {}

  @Post('payments')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Payment provider events',
    description:
      'Called by Monnify or Paystack, not by clients. Set this URL in the provider dashboard (Monnify: "Transaction completion"). The signature header is checked against the raw body; repeated events are ignored. A successful salary payment starts the automatic split.',
    response: webhookAckResponse,
    errors: { 401: 'Missing or invalid signature' },
  })
  async handle(@Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
    await this.webhooks.handle(req.rawBody, headers);
    return { received: true };
  }
}
