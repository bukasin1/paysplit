import { Controller, Headers, HttpCode, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PaymentWebhooksService } from './payment-webhooks.service.js';

@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('webhooks')
export class PaymentWebhookController {
  constructor(private readonly webhooks: PaymentWebhooksService) {}

  @Post('payments')
  @HttpCode(200)
  async handle(@Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
    await this.webhooks.handle(req.rawBody, headers);
    return { received: true };
  }
}
