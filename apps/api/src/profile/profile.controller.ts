import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiTags } from '@nestjs/swagger';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CustomerGuard } from '../auth/guards.js';
import type { Database } from '../database/database.js';
import { users } from '../database/schema.js';
import type { User } from '../users/user.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { preferencesResponse, profileResponse } from '../common/api-responses.js';

/** Country and phone come first (Profile Basics); income can follow in the setup checklist. */
export const onboardingSchema = z.object({
  country: z.string().length(2).toUpperCase(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?\d{7,15}$/, 'Enter a valid phone number'),
  employerName: z.string().trim().min(1).max(120).optional(),
  /** Kobo. */
  monthlySalary: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  expectedPayDay: z.number().int().min(1).max(31).optional(),
});
export type OnboardingDto = z.infer<typeof onboardingSchema>;

export const preferencesSchema = z.object({
  email: z.boolean(),
  inApp: z.boolean(),
});
export type PreferencesDto = z.infer<typeof preferencesSchema>;

const profileColumns = {
  country: users.country,
  phone: users.phone,
  employerName: users.employerName,
  monthlySalary: users.monthlySalary,
  expectedPayDay: users.expectedPayDay,
  notificationPreferences: users.notificationPreferences,
  createdAt: users.createdAt,
};

@ApiTags('profile')
@ApiAccess('customer')
@UseGuards(CustomerGuard)
@Controller('me')
export class ProfileController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Get('profile')
  @ApiDoc({ summary: 'Profile with onboarding details', response: profileResponse })
  async profile(@CurrentUser() user: User) {
    const [row] = await this.db.select(profileColumns).from(users).where(eq(users.id, user.id));
    return { ...user, ...row };
  }

  /** Onboarding form; also used to edit these details later. */
  @Put('onboarding')
  @ApiDoc({
    summary: 'Save onboarding details',
    description:
      'Country and phone. The country decides the KYC provider (Nigeria: BVN/NIN, other countries: hosted check).',
    response: profileResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  async onboarding(@CurrentUser() user: User, @Body({ schema: onboardingSchema }) body: OnboardingDto) {
    await this.db
      .update(users)
      .set({ ...body, onboardedAt: sql`coalesce(${users.onboardedAt}, now())` })
      .where(eq(users.id, user.id));
    return this.profile({ ...user, onboarded: true });
  }

  @Put('preferences')
  @ApiDoc({
    summary: 'Update notification preferences',
    response: preferencesResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  async preferences(@CurrentUser() user: User, @Body({ schema: preferencesSchema }) body: PreferencesDto) {
    await this.db.update(users).set({ notificationPreferences: body }).where(eq(users.id, user.id));
    return body;
  }
}
