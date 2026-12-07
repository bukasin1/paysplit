import * as Sentry from '@sentry/nextjs';

// Error tracking only; a no-op without NEXT_PUBLIC_SENTRY_DSN.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
// Events go through /monitoring on our own origin, because ad blockers block Sentry's domain.
if (dsn) Sentry.init({ dsn, environment: process.env.NODE_ENV, tunnel: '/monitoring' });
