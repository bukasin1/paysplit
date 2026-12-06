import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, minutes } from '@nestjs/throttler';
import { AdminGuard } from '../auth/guards.js';
import { type TransactionsQuery, transactionsQuery } from '../transactions/transactions.service.js';
import type { User } from '../users/user.js';
import {
  AdminService,
  type PageQuery,
  pageQuery,
  type TestPayinDto,
  testPayinSchema,
  type TransfersQuery,
  transfersQuery,
  type UsersQuery,
  usersQuery,
} from './admin.service.js';

@ApiTags('admin')
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  users(@Query({ schema: usersQuery }) query: UsersQuery) {
    return this.admin.users(query);
  }

  /** Profile, KYC, salary account, wallets, beneficiaries, rules, pay-ins and split runs. */
  @Get('users/:id')
  user(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.user(id);
  }

  @Get('users/:id/transactions')
  userTransactions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: transactionsQuery }) query: TransactionsQuery,
  ) {
    return this.admin.userTransactions(id, query);
  }

  @Get('payins')
  payins(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.payins(query);
  }

  @Get('test-payins')
  testPayins(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.testPayinList(query);
  }

  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('test-payins')
  createTestPayin(@CurrentUser() user: User, @Body({ schema: testPayinSchema }) body: TestPayinDto) {
    return this.admin.createTestPayin(user, body);
  }

  /** Poll until `status` is final: submitted → confirmed → pending/successful/partially_completed/failed. */
  @Get('test-payins/:id')
  testPayin(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.testPayin(id);
  }

  @Get('split-runs/:id')
  run(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.run(id);
  }

  @Get('transfers')
  transfers(@Query({ schema: transfersQuery }) query: TransfersQuery) {
    return this.admin.transferList(query);
  }

  /** Re-checks stuck pending transfers with the provider now instead of waiting for the schedule. */
  @Post('transfers/reconcile')
  @HttpCode(202)
  reconcile(@CurrentUser() user: User) {
    return this.admin.reconcileTransfers(user);
  }

  @Get('audit-logs')
  auditLogs(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.auditLog(query);
  }
}
