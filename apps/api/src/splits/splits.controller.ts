import { Controller, Get, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import { idempotencyKey } from '../common/http.js';
import type { User } from '../users/user.js';
import { SplitRunsService } from './split-runs.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { splitPreviewResponse, splitRunDetailResponse, splitRunListResponse } from '../common/api-responses.js';

@ApiTags('splits')
@ApiAccess('verified')
@UseGuards(VerifiedCustomerGuard)
@Controller('splits')
export class SplitsController {
  constructor(private readonly runs: SplitRunsService) {}

  /** What "Run now" would do, for the confirmation screen. */
  @Get('preview')
  @ApiDoc({
    summary: 'Preview a split of the current balance',
    description: 'What each active rule would take from the salary account right now. Nothing moves.',
    response: splitPreviewResponse,
  })
  preview(@CurrentUser() user: User) {
    return this.runs.preview(user.id);
  }

  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique per click; retries reuse it',
  })
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @Post('run')
  @ApiDoc({
    summary: 'Run a split now',
    description:
      'Moves money to wallets and starts bank transfers to beneficiaries. Retrying with the same Idempotency-Key returns the first run instead of splitting twice.',
    status: 201,
    response: splitRunDetailResponse,
    errors: { 400: 'Missing Idempotency-Key, no active rules, or nothing in the salary account' },
  })
  run(@CurrentUser() user: User, @Headers('idempotency-key') key?: string) {
    return this.runs.runNow(user.id, idempotencyKey(key));
  }

  @Get('runs')
  @ApiDoc({
    summary: 'Split history',
    description: 'Newest first, automatic (salary arrived) and manual runs.',
    response: splitRunListResponse,
  })
  list(@CurrentUser() user: User) {
    return this.runs.list(user.id);
  }

  @Get('runs/:id')
  @ApiDoc({
    summary: 'One split run with its items and transfers',
    response: splitRunDetailResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Split run not found' },
  })
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.runs.get(user.id, id);
  }
}
