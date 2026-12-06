import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { hours, Throttle } from '@nestjs/throttler';
import { CustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import { type IdentityDto, identitySchema, type SelfieDto, selfieSchema } from './kyc.schemas.js';
import { KycService } from './kyc.service.js';

const attempts = { default: { limit: 10, ttl: hours(1) } };

@ApiTags('kyc')
@UseGuards(CustomerGuard)
@Controller('kyc')
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get()
  status(@CurrentUser() user: User) {
    return this.kyc.status(user);
  }

  @Throttle(attempts)
  @Post('identity')
  @HttpCode(200)
  identity(@CurrentUser() user: User, @Body({ schema: identitySchema }) body: IdentityDto) {
    return this.kyc.submitIdentity(user, body);
  }

  @Throttle(attempts)
  @Post('session')
  @HttpCode(200)
  session(@CurrentUser() user: User) {
    return this.kyc.startSession(user);
  }

  @Throttle(attempts)
  @Post('selfie')
  @HttpCode(200)
  selfie(@CurrentUser() user: User, @Body({ schema: selfieSchema }) body: SelfieDto) {
    return this.kyc.submitSelfie(user, body);
  }
}
