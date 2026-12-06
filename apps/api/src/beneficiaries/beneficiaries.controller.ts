import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import {
  type AccountLookupDto,
  accountLookupSchema,
  BeneficiariesService,
  type BeneficiaryDto,
  beneficiarySchema,
  type UpdateBeneficiaryDto,
  updateBeneficiarySchema,
} from './beneficiaries.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import {
  accountLookupResponse,
  bankListResponse,
  beneficiaryListResponse,
  beneficiaryResponse,
} from '../common/api-responses.js';

@ApiTags('beneficiaries')
@ApiAccess('verified')
@UseGuards(VerifiedCustomerGuard)
@Controller()
export class BeneficiariesController {
  constructor(private readonly beneficiaries: BeneficiariesService) {}

  @Get('banks')
  @ApiDoc({
    summary: 'List banks',
    description: 'Use `code` as `bankCode` in the other beneficiary requests.',
    response: bankListResponse,
    errors: { 502: 'The payment provider failed or is unavailable' },
  })
  banks() {
    return this.beneficiaries.banks();
  }

  /** Account-name lookup, shown to the user before they save the beneficiary. */
  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('banks/resolve-account')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Look up an account name',
    description: 'Show the returned name so the user can confirm before saving.',
    response: accountLookupResponse,
    errors: {
      400: 'Invalid request (one message per invalid field)',
      404: 'Unknown bank, or the bank has no such account',
      502: 'The payment provider failed or is unavailable',
    },
  })
  resolve(@Body({ schema: accountLookupSchema }) body: AccountLookupDto) {
    return this.beneficiaries.resolve(body);
  }

  @Get('beneficiaries')
  @ApiDoc({ summary: 'List beneficiaries', response: beneficiaryListResponse })
  list(@CurrentUser() user: User) {
    return this.beneficiaries.list(user.id);
  }

  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('beneficiaries')
  @ApiDoc({
    summary: 'Save a beneficiary',
    description: 'The account name is looked up with the bank and stored; the client never sends it.',
    status: 201,
    response: beneficiaryResponse,
    errors: {
      400: 'Invalid request (one message per invalid field)',
      404: 'Unknown bank, or the bank has no such account',
      409: 'This account is already saved',
      502: 'The payment provider failed or is unavailable',
    },
  })
  create(@CurrentUser() user: User, @Body({ schema: beneficiarySchema }) body: BeneficiaryDto) {
    return this.beneficiaries.create(user.id, body);
  }

  @Patch('beneficiaries/:id')
  @ApiDoc({
    summary: 'Update nickname, category or narration',
    response: beneficiaryResponse,
    errors: {
      400: 'Invalid request (one message per invalid field), or invalid id (must be a UUID)',
      404: 'Beneficiary not found',
    },
  })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateBeneficiarySchema }) body: UpdateBeneficiaryDto,
  ) {
    return this.beneficiaries.update(user.id, id, body);
  }

  @Delete('beneficiaries/:id')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Archive a beneficiary',
    description: 'Its split rules are switched off.',
    status: 204,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Beneficiary not found' },
  })
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.beneficiaries.archive(user.id, id);
  }
}
