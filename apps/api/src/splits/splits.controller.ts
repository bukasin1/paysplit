import { BadRequestException, Controller, Get, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import { SplitRunsService } from './split-runs.service.js';

@ApiTags('splits')
@UseGuards(VerifiedCustomerGuard)
@Controller('splits')
export class SplitsController {
  constructor(private readonly runs: SplitRunsService) {}

  /** What "Run now" would do, for the confirmation screen. */
  @Get('preview')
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
  run(@CurrentUser() user: User, @Headers('idempotency-key') key?: string) {
    if (!key || !/^[\w-]{8,100}$/.test(key)) {
      throw new BadRequestException('Send an Idempotency-Key header (8-100 letters, digits, - or _)');
    }
    return this.runs.runNow(user.id, key);
  }

  @Get('runs')
  list(@CurrentUser() user: User) {
    return this.runs.list(user.id);
  }

  @Get('runs/:id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.runs.get(user.id, id);
  }
}
