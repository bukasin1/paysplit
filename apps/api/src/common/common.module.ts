import { Global, Module } from '@nestjs/common';
import { LedgerService } from '../ledger/ledger.service.js';
import { AuditService } from './audit.service.js';
import { NotificationsService } from './notifications.service.js';

/** Services every feature uses. */
@Global()
@Module({
  providers: [LedgerService, NotificationsService, AuditService],
  exports: [LedgerService, NotificationsService, AuditService],
})
export class CommonModule {}
