'use client';

import type { Route } from 'next';
import { routes } from '@/lib/routes';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { customerHome, isAdmin, useMe } from '@/lib/session';
import type { Me } from '@/lib/types';
import { ErrorState, Loading } from './ui';

/**
 * Client-side routing only; the API enforces every rule itself.
 * `allow` decides whether the signed-in user may see this area, else they're sent to `redirect(me)`.
 */
function Gate(props: GateProps) {
  // Route data is only known in the browser, so the gate streams in after the static shell.
  return (
    <Suspense fallback={<Loading />}>
      <GateInner {...props} />
    </Suspense>
  );
}

interface GateProps {
  allow: (me: Me) => boolean;
  redirect: (me: Me) => Route;
  signedOut: Route;
  children: (me: Me) => React.ReactNode;
}

function GateInner({ allow, redirect, signedOut, children }: GateProps) {
  const { data: me, isPending, error, refetch } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const target = me === null ? signedOut : me && !allow(me) ? redirect(me) : null;

  useEffect(() => {
    if (target && target !== pathname) router.replace(target);
  }, [target, pathname, router]);

  if (error) return <ErrorState error={error} retry={() => refetch()} />;
  if (isPending || !me || target) return <Loading />;
  return children(me);
}

export function CustomerGate({ children }: { children: (me: Me) => React.ReactNode }) {
  return (
    <Gate
      allow={(me) => !isAdmin(me) && customerHome(me) === routes.dashboard}
      redirect={(me) => (isAdmin(me) ? routes.admin.overview : customerHome(me))}
      signedOut={routes.login}
    >
      {children}
    </Gate>
  );
}

/**
 * Setup pages are reachable while their step is outstanding. Profile Basics stays editable until KYC starts,
 * Verify Identity keeps showing "Identity Approved" afterwards, and the Setup Checklist needs approved KYC.
 */
export function SetupGate({ step, children }: { step: Route; children: (me: Me) => React.ReactNode }) {
  const allow = (me: Me) => {
    if (isAdmin(me)) return false;
    const home = customerHome(me);
    if (step === routes.setup) return home === routes.dashboard;
    if (step === routes.verifyIdentity) return home === step || me.kycStatus === 'approved';
    return home === step || (step === routes.onboarding && me.onboarded && me.kycStatus === 'not_started');
  };
  return (
    <Gate
      allow={allow}
      redirect={(me) => (isAdmin(me) ? routes.admin.overview : customerHome(me))}
      signedOut={routes.login}
    >
      {children}
    </Gate>
  );
}

export function AdminGate({ children }: { children: (me: Me) => React.ReactNode }) {
  return (
    <Gate allow={isAdmin} redirect={() => routes.dashboard} signedOut={routes.admin.login}>
      {children}
    </Gate>
  );
}
