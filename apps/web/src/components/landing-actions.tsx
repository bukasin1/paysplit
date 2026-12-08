'use client';

import type { Route } from 'next';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import { customerHome, isAdmin, useMe } from '@/lib/session';

/** Where a signed-in visitor should go, or null while signed out (or still loading). */
function useHome(): Route | null {
  const { data: me } = useMe();
  if (!me) return null;
  return isAdmin(me) ? routes.admin.overview : customerHome(me);
}

export function HeaderActions() {
  const home = useHome();
  if (home) {
    return (
      <Link href={home} className="rounded-xl bg-brand-500 px-4 py-2.5 font-medium hover:bg-brand-600">
        Go to dashboard
      </Link>
    );
  }
  return (
    <>
      <Link href={routes.login} className="px-3 py-2 text-gray-200 hover:text-white">
        Login
      </Link>
      <Link href={routes.signup} className="rounded-xl bg-brand-500 px-4 py-2.5 font-medium hover:bg-brand-600">
        Get Started
      </Link>
    </>
  );
}

export function HeroAction() {
  const home = useHome();
  return (
    <Link
      href={home ?? routes.signup}
      className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-6 font-medium hover:bg-brand-600"
    >
      {home ? 'Go to dashboard' : 'Get Started'} <ArrowRight className="size-4" />
    </Link>
  );
}
