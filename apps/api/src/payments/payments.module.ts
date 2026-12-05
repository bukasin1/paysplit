import { Module } from '@nestjs/common';
import { PaymentWebhookController } from './payment-webhook.controller.js';
import { PaymentWebhooksService } from './payment-webhooks.service.js';
import { PayinsService } from './payins.service.js';
import { SalaryAccountController } from './salary-account.controller.js';
import { SalaryAccountsService } from './salary-accounts.service.js';
import { TransfersService } from './transfers.service.js';

/** Money in (salary accounts, pay-ins) and out (transfers), plus the provider's webhooks. */
@Module({
  controllers: [SalaryAccountController, PaymentWebhookController],
  providers: [SalaryAccountsService, PayinsService, TransfersService, PaymentWebhooksService],
  exports: [SalaryAccountsService, PayinsService, TransfersService, PaymentWebhooksService],
})
export class PaymentsModule {}
