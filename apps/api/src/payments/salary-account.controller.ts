import { Body, Controller, Get, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { hours, Throttle } from '@nestjs/throttler';
import { CustomerGuard, VerifiedCustomerGuard } from '../auth/guards.js';
import { type IdentityDto, identitySchema } from '../kyc/kyc.schemas.js';
import type { User } from '../users/user.js';
import { SalaryAccountsService } from './salary-accounts.service.js';

@ApiTags('salary account')
@Controller('salary-account')
export class SalaryAccountController {
  constructor(private readonly accounts: SalaryAccountsService) {}

  @UseGuards(CustomerGuard)
  @Get()
  async get(@CurrentUser() user: User) {
    const account = await this.accounts.withBalance(user.id);
    if (!account) throw new NotFoundException('No salary account yet');
    return account;
  }

  /** Normally created when KYC is approved; this retries it if the provider was unavailable then. */
  @UseGuards(VerifiedCustomerGuard)
  @Throttle({ default: { limit: 5, ttl: hours(1) } })
  @Post()
  create(@CurrentUser() user: User, @Body({ schema: identitySchema.partial() }) body: Partial<IdentityDto>) {
    const { idType, idNumber } = body;
    return this.accounts.provision(user, idType && idNumber ? { idType, idNumber } : undefined);
  }
}
