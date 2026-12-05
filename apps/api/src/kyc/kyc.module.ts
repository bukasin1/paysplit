import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { KycController } from './kyc.controller.js';
import { KycService } from './kyc.service.js';

@Module({
  imports: [PaymentsModule],
  controllers: [KycController],
  providers: [KycService],
})
export class KycModule {}
