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

@ApiTags('beneficiaries')
@UseGuards(VerifiedCustomerGuard)
@Controller()
export class BeneficiariesController {
  constructor(private readonly beneficiaries: BeneficiariesService) {}

  @Get('banks')
  banks() {
    return this.beneficiaries.banks();
  }

  /** Account-name lookup, shown to the user before they save the beneficiary. */
  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('banks/resolve-account')
  @HttpCode(200)
  resolve(@Body({ schema: accountLookupSchema }) body: AccountLookupDto) {
    return this.beneficiaries.resolve(body);
  }

  @Get('beneficiaries')
  list(@CurrentUser() user: User) {
    return this.beneficiaries.list(user.id);
  }

  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  @Post('beneficiaries')
  create(@CurrentUser() user: User, @Body({ schema: beneficiarySchema }) body: BeneficiaryDto) {
    return this.beneficiaries.create(user.id, body);
  }

  @Patch('beneficiaries/:id')
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateBeneficiarySchema }) body: UpdateBeneficiaryDto,
  ) {
    return this.beneficiaries.update(user.id, id, body);
  }

  @Delete('beneficiaries/:id')
  @HttpCode(204)
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.beneficiaries.archive(user.id, id);
  }
}
