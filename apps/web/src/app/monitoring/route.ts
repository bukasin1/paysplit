import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Forwards browser error reports to Sentry; only envelopes for our own DSN are accepted. */
export function POST(request: Request) {
  if (!dsn) return new Response(null, { status: 204 });
  return Sentry.handleTunnelRequest(request, { allowedDsns: [dsn] });
}
