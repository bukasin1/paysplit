import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { hours, Throttle } from '@nestjs/throttler';
import { CustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import { type IdentityDto, identitySchema, type SelfieDto, selfieSchema } from './kyc.schemas.js';
import { KycService } from './kyc.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import {
  kycIdentityResponse,
  kycResultResponse,
  kycSessionResponse,
  kycStateResponse,
} from '../common/api-responses.js';

const attempts = { default: { limit: 10, ttl: hours(1) } };

@ApiTags('kyc')
@ApiAccess('customer')
@UseGuards(CustomerGuard)
@Controller('kyc')
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get()
  @ApiDoc({
    summary: 'KYC status and next step',
    description:
      'Tells the client which flow to show (`id_number` or `hosted`) and the current step. For hosted checks it also fetches the latest result from the provider.',
    response: kycStateResponse,
  })
  status(@CurrentUser() user: User) {
    return this.kyc.status(user);
  }

  @Throttle(attempts)
  @Post('identity')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Submit BVN or NIN (Nigeria)',
    description: 'Looks the number up and compares the name. On a match the next step is `liveness`.',
    response: kycIdentityResponse,
    errors: {
      400: 'Invalid request, onboarding not done, or this country uses the hosted check',
      409: 'Identity already verified',
      502: 'The KYC provider failed or is unavailable',
    },
  })
  identity(@CurrentUser() user: User, @Body({ schema: identitySchema }) body: IdentityDto) {
    return this.kyc.submitIdentity(user, body);
  }

  @Throttle(attempts)
  @Post('session')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Start a hosted KYC check (outside Nigeria)',
    description: 'Returns the provider page to send the user to. Poll GET /api/kyc afterwards for the result.',
    response: kycSessionResponse,
    errors: {
      400: 'Onboarding not done, or this country uses BVN/NIN',
      409: 'Identity already verified',
      502: 'The KYC provider failed or is unavailable',
    },
  })
  session(@CurrentUser() user: User) {
    return this.kyc.startSession(user);
  }

  @Throttle(attempts)
  @Post('selfie')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Submit the liveness selfie (Nigeria)',
    description: 'Base64 image (data URL or raw). On approval the salary account is opened and returned.',
    response: kycResultResponse,
    errors: {
      400: 'Invalid request, or submit the BVN/NIN first',
      409: 'Identity already verified',
      502: 'The KYC provider failed or is unavailable',
    },
  })
  selfie(@CurrentUser() user: User, @Body({ schema: selfieSchema }) body: SelfieDto) {
    return this.kyc.submitSelfie(user, body);
  }
}
