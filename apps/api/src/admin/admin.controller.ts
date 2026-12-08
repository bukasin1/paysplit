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
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import {
  adminOverviewResponse,
  adminPayinsResponse,
  adminTransfersResponse,
  adminUserDetailResponse,
  adminUsersResponse,
  auditLogResponse,
  reconcileResponse,
  splitRunDetailResponse,
  testPayinListResponse,
  testPayinResponse,
  transactionPageResponse,
} from '../common/api-responses.js';

@ApiTags('admin')
@ApiAccess('admin')
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @ApiDoc({
    summary: 'Dashboard metrics',
    description: 'User and salary totals, newest users and newest pay-ins.',
    response: adminOverviewResponse,
  })
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  @ApiDoc({
    summary: 'List users',
    description: 'Search by name or email, filter by KYC status, 20 per page.',
    response: adminUsersResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  users(@Query({ schema: usersQuery }) query: UsersQuery) {
    return this.admin.users(query);
  }

  /** Profile, KYC, salary account, wallets, beneficiaries, rules, pay-ins and split runs. */
  @Get('users/:id')
  @ApiDoc({
    summary: 'One user, in full',
    description: 'Profile, KYC attempts, salary account, wallets, beneficiaries, rules, pay-ins and splits.',
    response: adminUserDetailResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'User not found' },
  })
  user(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.user(id);
  }

  @Get('users/:id/transactions')
  @ApiDoc({
    summary: "A user's transactions",
    description: 'Same filters and paging as the customer list.',
    response: transactionPageResponse,
    errors: { 400: 'Invalid id, filter or cursor' },
  })
  userTransactions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: transactionsQuery }) query: TransactionsQuery,
  ) {
    return this.admin.userTransactions(id, query);
  }

  @Get('payins')
  @ApiDoc({
    summary: 'List salary pay-ins',
    description: 'With the split each one triggered.',
    response: adminPayinsResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  payins(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.payins(query);
  }

  @Get('test-payins')
  @ApiDoc({
    summary: 'List test pay-ins',
    response: testPayinListResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  testPayins(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.testPayinList(query);
  }

  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('test-payins')
  @ApiDoc({
    summary: 'Send a sandbox test salary',
    description:
      "Builds a salary webhook in the active provider's format, signs it with the sandbox secret and runs it through the real webhook handler, so the split runs exactly as for a real salary.",
    status: 201,
    response: testPayinResponse,
    errors: {
      400: "Invalid request, not in sandbox, or the user can't receive a pay-in (see `testPayinBlocker`)",
      404: 'User not found',
    },
  })
  createTestPayin(@CurrentUser() user: User, @Body({ schema: testPayinSchema }) body: TestPayinDto) {
    return this.admin.createTestPayin(user, body);
  }

  /** Poll until `status` is final: submitted → confirmed → pending/successful/partially_completed/failed. */
  @Get('test-payins/:id')
  @ApiDoc({
    summary: 'One test pay-in with its split',
    description: 'The split runs in a background job; poll this until `status` is a final split status.',
    response: testPayinResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Test pay-in not found' },
  })
  testPayin(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.testPayin(id);
  }

  @Get('split-runs/:id')
  @ApiDoc({
    summary: 'Inspect a split run',
    response: splitRunDetailResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Split run not found' },
  })
  run(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.run(id);
  }

  @Get('transfers')
  @ApiDoc({
    summary: 'List bank transfers',
    description: 'Filter by status, 20 per page.',
    response: adminTransfersResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  transfers(@Query({ schema: transfersQuery }) query: TransfersQuery) {
    return this.admin.transferList(query);
  }

  /** Re-checks stuck pending transfers with the provider now instead of waiting for the schedule. */
  @Post('transfers/reconcile')
  @HttpCode(202)
  @ApiDoc({
    summary: 'Reconcile pending transfers',
    description:
      'Queues a re-check with the provider for every pending transfer, however recent. Results land in the background, usually within seconds. The same check also runs every minute on its own.',
    status: 202,
    response: reconcileResponse,
  })
  reconcile(@CurrentUser() user: User) {
    return this.admin.reconcileTransfers(user);
  }

  @Get('audit-logs')
  @ApiDoc({
    summary: 'Audit log',
    description: 'Every sensitive action, newest first, 50 per page.',
    response: auditLogResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  auditLogs(@Query({ schema: pageQuery }) query: PageQuery) {
    return this.admin.auditLog(query);
  }
}
