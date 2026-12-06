import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { TerminusModule } from '@nestjs/terminus';
import { minutes, normalizeIp, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { drizzle } from 'drizzle-orm/node-postgres';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ProviderErrorFilter } from './common/provider-error.filter.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';
import { BeneficiariesModule } from './beneficiaries/beneficiaries.module.js';
import { RulesModule } from './rules/rules.module.js';
import { WalletsModule } from './wallets/wallets.module.js';
import { CommonModule } from './common/common.module.js';
import { KycModule } from './kyc/kyc.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { SplitsModule } from './splits/splits.module.js';
import { accountEmail } from './auth/auth.schemas.js';
import { type Env, envSchema } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { ProvidersModule } from './providers/providers.module.js';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => envSchema.parse(config),
    }),
    DrizzleModule.forRootAsync({
      useFactory: () => ({ drizzle, connection: process.env.DATABASE_URL! }),
    }),
    ThrottlerModule.forRoot([
      { name: 'default', ttl: minutes(1), limit: 120 },
      // Per email + IP wherever the body names an account (sign-in, password reset).
      {
        name: 'account',
        ttl: minutes(15),
        limit: 5,
        skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
        getTracker: (req) => `${accountEmail(req)}|${normalizeIp(req.ip)}`,
      },
    ]),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const appUrl = config.get('APP_URL', { infer: true });
        return {
          session: {
            absoluteTtl: '7d',
            idleTtl: '1d',
            trustedOrigins: [appUrl],
          },
          emailVerification: { url: `${appUrl}/verify-email`, ttl: '24h' },
          passwordReset: { url: `${appUrl}/reset-password` },
        };
      },
    }),
    TerminusModule,
    ProvidersModule,
    AuthModule,
    CommonModule,
    ProfileModule,
    PaymentsModule,
    KycModule,
    SplitsModule,
    WalletsModule,
    BeneficiariesModule,
    RulesModule,
    TransactionsModule,
    NotificationsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Reports unexpected errors (not 4xx HttpExceptions) to Sentry; a no-op without SENTRY_DSN.
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_FILTER, useClass: ProviderErrorFilter },
  ],
})
export class AppModule {}
