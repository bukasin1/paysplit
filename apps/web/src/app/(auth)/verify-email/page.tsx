'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MailOpen } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { AuthHeading } from '@/components/auth-form';
import { toast } from '@/components/toast';
import { Button, ButtonLink, FormError, Loading } from '@/components/ui';
import { api } from '@/lib/api';
import { customerHome, useMe, useSignOut } from '@/lib/session';

/** With ?token=… confirms the address on click (so link scanners can't consume it); otherwise asks the user to check email. */
function VerifyEmail() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const client = useQueryClient();
  const { data: me } = useMe();
  const signOut = useSignOut();

  const verify = useMutation({
    mutationFn: () => api('/auth/email/verify', { body: { token } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  });
  const resend = useMutation({
    mutationFn: () => api('/auth/email/resend', { method: 'POST' }),
    onSuccess: () => toast('Verification email sent'),
    onError: (error) => toast(error.message, 'error'),
  });

  if (token) {
    if (verify.isSuccess) {
      return (
        <div className="text-center">
          <CheckCircle2 className="mx-auto mb-4 size-10 text-success" />
          <AuthHeading title="Email verified" body="Next, let's verify your identity so we can open your salary account." />
          <ButtonLink href={me ? customerHome({ ...me, emailVerified: true }) : '/login'} className="w-full">
            Continue
          </ButtonLink>
        </div>
      );
    }
    return (
      <div className="text-center">
        <MailOpen className="mx-auto mb-4 size-10 text-brand-500" />
        <AuthHeading title="Confirm your email" body="Click below to finish verifying your email address." />
        <FormError error={verify.error} />
        <Button className="mt-4 w-full" loading={verify.isPending} onClick={() => verify.mutate()}>
          Verify my email
        </Button>
      </div>
    );
  }

  if (me?.emailVerified) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto mb-4 size-10 text-success" />
        <AuthHeading title="Your email is verified" />
        <Button className="w-full" onClick={() => router.replace(customerHome(me))}>
          Continue
        </Button>
      </div>
    );
  }

  return (
    <div className="text-center">
      <MailOpen className="mx-auto mb-4 size-10 text-brand-500" />
      <AuthHeading
        title="Verify your email"
        body={
          <>
            We sent a verification link to <span className="font-medium text-gray-900">{me?.email ?? 'your email'}</span>.
            Open it to continue.
          </>
        }
      />
      <div className="space-y-3">
        <Button className="w-full" onClick={() => client.invalidateQueries({ queryKey: ['me'] })}>
          I&apos;ve verified my email
        </Button>
        {me && (
          <Button variant="outline" className="w-full" loading={resend.isPending} onClick={() => resend.mutate()}>
            Resend email
          </Button>
        )}
        {me && (
          <button type="button" className="text-sm text-gray-500 hover:underline" onClick={() => signOut.mutate()}>
            Use a different account
          </button>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <VerifyEmail />
    </Suspense>
  );
}
