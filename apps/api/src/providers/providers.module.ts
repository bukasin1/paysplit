import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { EMAIL_PROVIDER } from './email-provider.js';
import { JOB_QUEUE } from './job-queue.js';
import { type KycProvider, KycRouter } from './kyc-provider.js';
import { PAYMENT_PROVIDER } from './payment-provider.js';
import {
  BrevoEmailProvider,
  LogEmailProvider,
  DiditKycProvider,
  DojahKycProvider,
  MonnifyPaymentProvider,
  PaystackPaymentProvider,
  PgBossJobQueue,
} from './adapters/index.js';

// The only place that knows which vendor backs each port. Swapping a provider =
// add an adapter + a case here + an env value.

type Config = ConfigService<Env, true>;

/** Missing keys stop a production start; in development the adapter loads and fails when called. */
function required(config: Config, ...keys: (keyof Env)[]): string[] {
  return keys.map((key) => {
    const value = config.get(key, { infer: true });
    if (value) return String(value);
    if (config.get('NODE_ENV') === 'production') throw new Error(`Missing required environment variable ${key}`);
    new Logger('ProvidersModule').warn(`${key} is not set; calls to that provider will fail`);
    return '';
  });
}

@Global()
@Module({
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: Config) => {
        if (config.get('PAYMENT_PROVIDER') === 'paystack') {
          const [secretKey] = required(config, 'PAYSTACK_SECRET_KEY');
          return new PaystackPaymentProvider({
            baseUrl: config.get('PAYSTACK_BASE_URL'),
            secretKey,
            dedicatedAccountBank: config.get('PAYSTACK_DEDICATED_ACCOUNT_BANK'),
            webhookSecret: config.get('PAYSTACK_WEBHOOK_SECRET'),
          });
        }
        const [apiKey, secretKey, contractCode, walletAccountNumber] = required(
          config,
          'MONNIFY_API_KEY',
          'MONNIFY_SECRET_KEY',
          'MONNIFY_CONTRACT_CODE',
          'MONNIFY_WALLET_ACCOUNT_NUMBER',
        );
        return new MonnifyPaymentProvider({
          baseUrl: config.get('MONNIFY_BASE_URL'),
          apiKey,
          secretKey,
          contractCode,
          walletAccountNumber,
          sandboxAccountName: config.get('MONNIFY_SANDBOX_ACCOUNT_NAME'),
        });
      },
    },
    {
      provide: KycRouter,
      inject: [ConfigService],
      useFactory: (config: Config) => {
        const kyc = (name: Env['KYC_PROVIDER_NIGERIA']): KycProvider => {
          if (name === 'didit') {
            const [apiKey, workflowId] = required(config, 'DIDIT_API_KEY', 'DIDIT_WORKFLOW_ID');
            return new DiditKycProvider({ baseUrl: config.get('DIDIT_BASE_URL'), apiKey, workflowId });
          }
          const [appId, secretKey] = required(config, 'DOJAH_APP_ID', 'DOJAH_SECRET_KEY');
          return new DojahKycProvider(config.get('DOJAH_BASE_URL'), appId, secretKey);
        };
        return new KycRouter({
          nigeria: kyc(config.get('KYC_PROVIDER_NIGERIA')),
          international: kyc(config.get('KYC_PROVIDER_INTERNATIONAL')),
        });
      },
    },
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: Config) => {
        if (config.get('EMAIL_PROVIDER') === 'log') return new LogEmailProvider();
        const [apiKey] = required(config, 'BREVO_API_KEY');
        return new BrevoEmailProvider(apiKey, config.get('EMAIL_FROM'));
      },
    },
    {
      provide: JOB_QUEUE,
      inject: [ConfigService],
      useFactory: (config: Config) => PgBossJobQueue.connect(config.get('DATABASE_URL')),
    },
  ],
  exports: [PAYMENT_PROVIDER, KycRouter, EMAIL_PROVIDER, JOB_QUEUE],
})
export class ProvidersModule implements OnApplicationShutdown {
  constructor(@Inject(JOB_QUEUE) private readonly jobs: PgBossJobQueue) {}

  async onApplicationShutdown() {
    await this.jobs.close();
  }
}
