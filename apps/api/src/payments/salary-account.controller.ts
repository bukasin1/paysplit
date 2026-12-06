import { Body, Controller, Get, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { hours, Throttle } from '@nestjs/throttler';
import { CustomerGuard, VerifiedCustomerGuard } from '../auth/guards.js';
import { type IdentityDto, identitySchema } from '../kyc/kyc.schemas.js';
import type { User } from '../users/user.js';
import { SalaryAccountsService } from './salary-accounts.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { salaryAccountResponse, salaryAccountWithBalanceResponse } from '../common/api-responses.js';

@ApiTags('salary account')
@Controller('salary-account')
export class SalaryAccountController {
  constructor(private readonly accounts: SalaryAccountsService) {}

  @UseGuards(CustomerGuard)
  @Get()
  @ApiAccess('customer')
  @ApiDoc({
    summary: 'Salary account with balance',
    description: 'The virtual bank account an employer pays salary into.',
    response: salaryAccountWithBalanceResponse,
    errors: { 404: 'No salary account yet' },
  })
  async get(@CurrentUser() user: User) {
    const account = await this.accounts.withBalance(user.id);
    if (!account) throw new NotFoundException('No salary account yet');
    return account;
  }

  /** Normally created when KYC is approved; this retries it if the provider was unavailable then. */
  @UseGuards(VerifiedCustomerGuard)
  @Throttle({ default: { limit: 5, ttl: hours(1) } })
  @Post()
  @ApiAccess('verified')
  @ApiDoc({
    summary: 'Open the salary account',
    description:
      'Usually opened automatically when KYC is approved; use this to retry. Returns the existing account if one is open. Nigerian providers may need the BVN/NIN again.',
    status: 201,
    response: salaryAccountResponse,
    errors: {
      400: 'Invalid request (one message per invalid field)',
      502: 'The payment provider failed or is unavailable; retry later',
    },
  })
  create(@CurrentUser() user: User, @Body({ schema: identitySchema.partial() }) body: Partial<IdentityDto>) {
    const { idType, idNumber } = body;
    return this.accounts.provision(user, idType && idNumber ? { idType, idNumber } : undefined);
  }
}
