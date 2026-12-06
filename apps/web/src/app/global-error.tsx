'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { LogoMark } from '@/components/logo';
import { Button } from '@/components/ui';
import { routes } from '@/lib/routes';
import './globals.css';

/** Last-resort screen when a page crashes. The error goes to Sentry; the user gets a way forward. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full items-center justify-center bg-gray-50 p-6 font-sans">
        <title>Something went wrong · PaySplit</title>
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          <LogoMark className="mx-auto size-10 text-brand-500" />
          <h1 className="mt-4 text-xl font-semibold text-gray-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-gray-600">
            This page hit an unexpected error and we&apos;ve been notified. Your money and data are safe. Try again,
            or go back to your dashboard.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={retry}>Try again</Button>
            {/* A plain link: this screen replaces the root layout, so a full page load is the safe reset. */}
            <a
              href={routes.dashboard}
              className="inline-flex h-11 items-center rounded-xl border border-gray-300 px-5 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              Go to dashboard
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
