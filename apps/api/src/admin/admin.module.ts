import { Module } from '@nestjs/common';
import { BeneficiariesModule } from '../beneficiaries/beneficiaries.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { RulesModule } from '../rules/rules.module.js';
import { SplitsModule } from '../splits/splits.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { WalletsModule } from '../wallets/wallets.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [PaymentsModule, WalletsModule, BeneficiariesModule, RulesModule, SplitsModule, TransactionsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
