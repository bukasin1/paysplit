import { z } from 'zod';

// Blank values (`KEY=` in .env) count as unset.
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.url(),
  // Public URL of the web app: email links and CORS/CSRF trusted origin.
  APP_URL: z.url().default('http://localhost:3000'),

  PAYMENT_PROVIDER: z.enum(['monnify', 'paystack']).default('monnify'),
  MONNIFY_BASE_URL: z.url().default('https://sandbox.monnify.com'),
  MONNIFY_API_KEY: optional,
  MONNIFY_SECRET_KEY: optional,
  MONNIFY_CONTRACT_CODE: optional,
  MONNIFY_WALLET_ACCOUNT_NUMBER: optional,
  MONNIFY_SANDBOX_ACCOUNT_NAME: optional,
  PAYSTACK_BASE_URL: z.url().default('https://api.paystack.co'),
  PAYSTACK_SECRET_KEY: optional,
  PAYSTACK_DEDICATED_ACCOUNT_BANK: z.string().min(1).default('test-bank'),
  PAYSTACK_WEBHOOK_SECRET: optional,

  // KYC is regional: users in Nigeria use the first adapter, everyone else the second.
  KYC_PROVIDER_NIGERIA: z.enum(['dojah', 'didit']).default('dojah'),
  KYC_PROVIDER_INTERNATIONAL: z.enum(['didit', 'dojah']).default('didit'),
  // Sandbox IDs belong to test identities; set false there so any account name passes.
  KYC_STRICT_NAME_MATCH: z.stringbool().default(true),
  DOJAH_BASE_URL: z.url().default('https://sandbox.dojah.io'),
  DOJAH_APP_ID: optional,
  DOJAH_SECRET_KEY: optional,
  DIDIT_BASE_URL: z.url().default('https://verification.didit.me'),
  DIDIT_API_KEY: optional,
  DIDIT_WORKFLOW_ID: optional,

  EMAIL_PROVIDER: z.enum(['brevo', 'log']).default('log'),
  BREVO_API_KEY: optional,
  EMAIL_FROM: z.string().default('PaySplit <no-reply@paysplit.app>'),

  SENTRY_DSN: optional,

  JOB_QUEUE: z.enum(['pg-boss']).default('pg-boss'),

  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
});

export type Env = z.infer<typeof envSchema>;
