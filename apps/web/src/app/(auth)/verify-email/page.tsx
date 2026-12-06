'use client';

import { routes } from '@/lib/routes';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MailOpen, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import {
  AuthActions,
  AuthBody,
  AuthFooter,
  AuthHeader,
  AuthModal,
  tallButton,
} from '@/components/auth-form';
import { toast } from '@/components/toast';
import { Button, ButtonLink, ErrorState, FormError, Loading } from '@/components/ui';
import { api } from '@/lib/api';
import { customerHome, useMe, useSignOut } from '@/lib/session';
import type { Me } from '@/lib/types';

const RESEND_COOLDOWN = 30;

/** With ?token=… confirms the address on click (so link scanners can't use it up); otherwise asks the user to check email. */
function VerifyEmail() {
  const token = useSearchParams().get('token');
  const { data: me, isPending, error, refetch } = useMe();

  if (token) return <ConfirmLink token={token} me={me ?? null} />;
  if (error) {
    return (
      <AuthModal>
        <ErrorState error={error} retry={() => refetch()} />
      </AuthModal>
    );
  }
  if (isPending) {
    return (
      <AuthModal>
        <Loading />
      </AuthModal>
    );
  }
  if (!me) return <SignedOut />;
  if (me.emailVerified) return <Welcome me={me} />;
  return <CheckEmail me={me} />;
}

function ConfirmLink({ token, me }: { token: string; me: Me | null }) {
  const client = useQueryClient();
  const verify = useMutation({
    mutationFn: () => api('/auth/email/verify', { body: { token } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  });

  if (verify.isSuccess) {
    if (me) return <Welcome me={{ ...me, emailVerified: true }} />;
    return (
      <AuthModal>
        <AuthHeader
          icon={<CheckCircle2 className="size-12 text-success" />}
          title="Email verified"
          body="Log in to continue setting up your account."
        />
        <AuthActions className="mt-3">
          <ButtonLink href={routes.login} className={tallButton}>
            Log in
          </ButtonLink>
        </AuthActions>
      </AuthModal>
    );
  }

  return (
    <AuthModal>
      <AuthHeader
        icon={<MailOpen className="size-12 text-brand-500" />}
        title="Confirm your email"
        body="Click below to finish verifying your email address."
      />
      {verify.isError && (
        <AuthBody>
          <FormError error={verify.error} />
        </AuthBody>
      )}
      <AuthActions className="mt-3">
        {verify.isError ? (
          me ? (
            <ResendButton label="Send me a new link" />
          ) : (
            <ButtonLink href={routes.login} className={tallButton}>
              Log in to get a new link
            </ButtonLink>
          )
        ) : (
          <Button className={tallButton} loading={verify.isPending} onClick={() => verify.mutate()}>
            Verify email
          </Button>
        )}
      </AuthActions>
    </AuthModal>
  );
}

function CheckEmail({ me }: { me: Me }) {
  const client = useQueryClient();
  const signOut = useSignOut();
  const [stillUnverified, setStillUnverified] = useState(false);
  const check = useMutation({
    mutationFn: () => api<Me>('/auth/me'),
    onSuccess: (fresh) => {
      client.setQueryData(['me'], fresh);
      setStillUnverified(!fresh.emailVerified);
    },
  });

  // Moves on by itself once the link is opened in another tab or device.
  useEffect(() => {
    const id = setInterval(() => client.invalidateQueries({ queryKey: ['me'] }), 5000);
    return () => clearInterval(id);
  }, [client]);

  return (
    <AuthModal closeHref="/">
      <AuthHeader
        title="Please check your email"
        body={
          <>
            We&apos;ve sent a verification link to <span className="font-medium text-gray-900">{me.email}</span>
          </>
        }
      />
      <AuthBody>
        <div className="flex gap-3 rounded-xl border border-[#dde3e8] bg-brand-50/50 p-4 text-sm text-[#475466]">
          <MailOpen className="mt-0.5 size-5 shrink-0 text-brand-500" />
          <p>
            Open the link in that email to verify your address. It expires in 24 hours. This page moves on by itself
            once you&apos;re verified.
          </p>
        </div>
        <p className="text-sm text-[#475466]">
          Didn&apos;t get it? Check your spam folder, or <ResendButton inline label="click to resend" />.
        </p>
        <FormError error={check.error} />
        {stillUnverified && (
          <p role="status" className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-700">
            We haven&apos;t seen the confirmation yet. Open the link in the email, then try again.
          </p>
        )}
      </AuthBody>
      <AuthActions>
        <Button className={tallButton} loading={check.isPending} onClick={() => check.mutate()}>
          I&apos;ve verified my email
        </Button>
        <AuthFooter>
          Wrong email?{' '}
          <button type="button" className="font-medium text-brand-500 underline underline-offset-2" onClick={() => signOut.mutate()}>
            Use a different account
          </button>
        </AuthFooter>
      </AuthActions>
    </AuthModal>
  );
}

/** Resends the verification email, then waits before allowing another, and says so. */
function ResendButton({ label, inline }: { label: string; inline?: boolean }) {
  const [wait, setWait] = useState(0);
  const resend = useMutation({
    mutationFn: () => api('/auth/email/resend', { method: 'POST' }),
    onSuccess: () => {
      toast('Verification email sent. Check your inbox.');
      setWait(RESEND_COOLDOWN);
    },
    onError: (error) => toast(error.message, 'error'),
  });
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const text = resend.isPending ? 'sending…' : wait > 0 ? `sent, resend in ${wait}s` : label;
  if (inline) {
    return (
      <button
        type="button"
        disabled={resend.isPending || wait > 0}
        onClick={() => resend.mutate()}
        className="font-medium text-brand-500 underline underline-offset-2 disabled:text-gray-400 disabled:no-underline"
      >
        {text}
      </button>
    );
  }
  return (
    <Button className={tallButton} loading={resend.isPending} disabled={wait > 0} onClick={() => resend.mutate()}>
      {wait > 0 ? `Sent. Resend in ${wait}s` : label}
    </Button>
  );
}

function SignedOut() {
  return (
    <AuthModal>
      <AuthHeader
        icon={<MailOpen className="size-12 text-brand-500" />}
        title="Log in to verify your email"
        body="Your session has ended. Log in and we'll pick up where you left off."
      />
      <AuthActions className="mt-3">
        <ButtonLink href={routes.login} className={tallButton}>
          Log in
        </ButtonLink>
      </AuthActions>
    </AuthModal>
  );
}

const STEPS = [
  { step: 'Step 1', title: 'Profile & Identity Verification', body: 'Biometric liveness' },
  { step: 'Step 2', title: 'Setup Checklist', body: 'Income, vaults & rules' },
];

/** Figma "Welcome to PaySplit" modal, shown once the email is verified. */
function Welcome({ me }: { me: Me }) {
  return (
    <AuthModal wide closeHref={customerHome(me)}>
      <div className="p-6 pb-0">
        <div className="relative flex h-[221px] items-center justify-center overflow-hidden rounded-2xl">
          {[360, 300, 240, 180].map((size, i) => (
            <span
              key={size}
              aria-hidden
              className="absolute rounded-full border border-[#dedede]"
              style={{ width: size, height: size, opacity: 0.35 + i * 0.15 }}
            />
          ))}
          <span className="relative flex size-[143px] items-center justify-center rounded-full bg-linear-to-br from-black to-[#32a7f4] p-[22px] shadow-lg">
            <ShieldCheck className="size-16 text-white" strokeWidth={1.5} />
          </span>
        </div>
      </div>
      <header className="space-y-1 px-6 pt-5 text-center">
        <h1 className="text-2xl leading-7 font-medium text-[#0f1728]">Welcome to PaySplit, {me.firstName}</h1>
        <p className="mx-auto max-w-[511px] text-sm text-[#475466]">
          Your account and security credentials are confirmed. Let&apos;s personalise your profile and set up your salary
          partitions in under 3 minutes.
        </p>
      </header>
      <div className="grid gap-4 px-6 pt-4 sm:grid-cols-2">
        {STEPS.map((s) => (
          <div key={s.step} className="space-y-3 rounded-[20px] border border-[#e4e4e4] p-6 text-left">
            <span className="inline-flex rounded-full bg-[#f0f1f5] px-3 py-1 text-sm text-gray-700">{s.step}</span>
            <div>
              <p className="font-medium text-[#0f1728]">{s.title}</p>
              <p className="text-sm text-[#475466]">{s.body}</p>
            </div>
          </div>
        ))}
      </div>
      <AuthActions className="mt-5">
        <ButtonLink href={customerHome(me)} className={tallButton}>
          Continue to KYC
        </ButtonLink>
        <p className="text-center text-sm text-[#6c6c6c]">Your dashboard opens once your identity is verified.</p>
      </AuthActions>
    </AuthModal>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthModal>
          <Loading />
        </AuthModal>
      }
    >
      <VerifyEmail />
    </Suspense>
  );
}
