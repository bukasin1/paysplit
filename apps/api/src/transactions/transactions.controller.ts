import { Controller, Get, Header, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import { type TransactionsQuery, transactionsQuery, TransactionsService } from './transactions.service.js';

@ApiTags('transactions')
@UseGuards(VerifiedCustomerGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  /** Newest first. Pass `nextCursor` back as `cursor` for the next page. */
  @Get()
  list(@CurrentUser() user: User, @Query({ schema: transactionsQuery }) query: TransactionsQuery) {
    return this.transactions.list(user.id, query);
  }

  @Get('statement.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="paysplit-statement.csv"')
  statement(@CurrentUser() user: User, @Query({ schema: transactionsQuery }) query: TransactionsQuery) {
    return this.transactions.statement(user.id, query);
  }

  /** Receipt: the movement, its ledger entries, and the linked pay-in or transfer. */
  @Get(':id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.transactions.get(user.id, id);
  }
}
