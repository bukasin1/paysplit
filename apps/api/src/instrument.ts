import { existsSync } from 'node:fs';
import * as Sentry from '@sentry/nestjs';

// Runs before the app module loads, so local runs read SENTRY_DSN from .env here.
if (existsSync('.env')) process.loadEnvFile('.env');

// Error tracking only. Bodies are never sent: they can hold BVNs, NINs, selfies and passwords.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    dataCollection: { httpBodies: [], cookies: false },
  });
}
