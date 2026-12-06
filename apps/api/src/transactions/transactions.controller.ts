import { Controller, Get, Header, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiProduces, ApiTags } from '@nestjs/swagger';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import { type TransactionsQuery, transactionsQuery, TransactionsService } from './transactions.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { csvResponse, transactionDetailResponse, transactionPageResponse } from '../common/api-responses.js';

@ApiTags('transactions')
@ApiAccess('verified')
@UseGuards(VerifiedCustomerGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  /** Newest first. Pass `nextCursor` back as `cursor` for the next page. */
  @Get()
  @ApiDoc({
    summary: 'List transactions',
    description: 'Newest first, filtered by the query. Pages with `cursor` (send back `nextCursor`).',
    response: transactionPageResponse,
    errors: { 400: 'Invalid filter or cursor' },
  })
  list(@CurrentUser() user: User, @Query({ schema: transactionsQuery }) query: TransactionsQuery) {
    return this.transactions.list(user.id, query);
  }

  @Get('statement.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="paysplit-statement.csv"')
  @ApiProduces('text/csv')
  @ApiDoc({
    summary: 'Download a CSV statement',
    description: 'Same filters as the list; returns every match as `text/csv`.',
    response: csvResponse,
    errors: { 400: 'Invalid filter' },
  })
  statement(@CurrentUser() user: User, @Query({ schema: transactionsQuery }) query: TransactionsQuery) {
    return this.transactions.statement(user.id, query);
  }

  /** Receipt: the movement, its ledger entries, and the linked pay-in or transfer. */
  @Get(':id')
  @ApiDoc({
    summary: 'Transaction receipt',
    description: 'One transaction with its ledger entries.',
    response: transactionDetailResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Transaction not found' },
  })
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.transactions.get(user.id, id);
  }
}
