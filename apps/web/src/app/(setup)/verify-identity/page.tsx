'use client';

import type { Route } from 'next';
import { routes } from '@/lib/routes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Check, Clock, ScanFace, ShieldCheck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { tallButton, tallField } from '@/components/auth-form';
import { SetupGate } from '@/components/guards';
import { KycModal, KycShell, KycTitle } from '@/components/kyc-shell';
import { SelfieCapture } from '@/components/selfie-capture';
import { Button, ErrorState, Field, FormError, Input, Loading } from '@/components/ui';
import { api } from '@/lib/api';
import type { KycResult, KycState } from '@/lib/types';

type IdType = 'bvn' | 'nin';

export default function VerifyIdentityPage() {
  return <SetupGate step={routes.verifyIdentity}>{() => <VerifyIdentity />}</SetupGate>;
}

function VerifyIdentity() {
  const client = useQueryClient();
  const kyc = useQuery({
    queryKey: ['kyc'],
    queryFn: () => api<KycState>('/kyc'),
    // Back from the hosted check: GET /kyc reads the provider's decision until it lands.
    refetchInterval: (query) =>
      query.state.data?.flow === 'hosted' && query.state.data.status === 'in_progress' ? 4000 : false,
  });
  const [idType, setIdType] = useState<IdType>('bvn');
  const [idNumber, setIdNumber] = useState('');
  const [selfie, setSelfie] = useState<string | null>(null);

  const identity = useMutation({
    mutationFn: () => api<KycState>('/kyc/identity', { body: { idType, idNumber } }),
    onSuccess: (state) =>
      client.setQueryData(['kyc'], (old: KycState | undefined) => ({
        ...old,
        ...state,
        idType,
      })),
  });
  const liveness = useMutation({
    mutationFn: () =>
      api<KycResult>('/kyc/selfie', {
        body: { idType, idNumber, selfieImage: selfie },
      }),
    onSuccess: (result) => {
      client.setQueryData(['kyc'], (old: KycState | undefined) => ({
        ...old,
        ...result,
      }));
      if (result.status !== 'approved') setSelfie(null);
    },
  });

  if (kyc.isPending) return <Loading />;
  if (kyc.error) return <ErrorState error={kyc.error} retry={() => kyc.refetch()} />;
  const state = kyc.data;
  const { status, step, reason } = state;
  // Country (and so the KYC region) can still change until the first check has been sent.
  const previousHref = status === 'not_started' ? routes.onboarding : undefined;

  if (status === 'approved')
    return (
      <KycShell step={2}>
        <ApprovedModal hosted={state.flow === 'hosted'} />
      </KycShell>
    );
  if (status === 'pending_review' || status === 'rejected') {
    const review = status === 'pending_review';
    return (
      <KycShell step={1}>
        <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
          {review ? <Clock className="size-12 text-warning" /> : <XCircle className="size-12 text-danger" />}
          <h2 className="mt-5 text-2xl font-medium text-[#171918]">
            {review ? "We're reviewing your details" : "We couldn't verify your identity"}
          </h2>
          <p className="mt-2 text-[#475466]">
            {review
              ? "This usually takes less than a day. We'll email you as soon as you're verified, and you can close this page."
              : `${reason ?? 'The details provided did not match.'} Contact support@paysplit.app if you think this is a mistake.`}
          </p>
          <Button variant="outline" className="mt-8 h-12 px-6" loading={kyc.isFetching} onClick={() => kyc.refetch()}>
            Check status again
          </Button>
        </div>
      </KycShell>
    );
  }

  if (state.flow === 'hosted') return <HostedVerification state={state} previousHref={previousHref} />;

  const atLiveness = step === 'liveness' && (status === 'in_progress' || status === 'action_required');
  const validNumber = /^\d{11}$/.test(idNumber);
  const label = idType.toUpperCase();

  if (atLiveness) {
    const savedType = state.idType === 'bvn' || state.idType === 'nin' ? state.idType : idType;
    return (
      <KycShell step={2}>
        <KycTitle title="Biometrics Liveness" body="Take a quick selfie so we can confirm it's really you." />
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-800">
            <ShieldCheck className="mt-0.5 size-5 shrink-0" />
            <p>
              {savedType.toUpperCase()} {state.idNumberMasked ?? ''} found. We compare your selfie with the photo on
              that record.
            </p>
          </div>
          {status === 'action_required' && reason && <FormError error={reason} />}
          {!identity.isSuccess && (
            // After a reload the full number is gone (we only keep it masked), so ask for it once more.
            <Field label={`Re-enter your ${savedType.toUpperCase()} to continue`}>
              {(id) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  maxLength={11}
                  className={tallField}
                  value={idNumber}
                  onChange={(e) => {
                    setIdNumber(e.target.value.replace(/\D/g, ''));
                    setIdType(savedType);
                  }}
                />
              )}
            </Field>
          )}
          <SelfieCapture value={selfie} onChange={setSelfie} />
          <FormError error={liveness.error} />
          {selfie && (
            <Button
              className={tallButton}
              disabled={!validNumber}
              loading={liveness.isPending}
              onClick={() => liveness.mutate()}
            >
              Submit selfie
            </Button>
          )}
        </div>
      </KycShell>
    );
  }

  return (
    <KycShell step={1} previousHref={previousHref}>
      <KycTitle
        title="Select Verification Region"
        body="Provide government identification for your country of residence."
      />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (validNumber) identity.mutate();
        }}
        className="space-y-6"
      >
        <RegionCards active="nigeria" changeHref={previousHref} />
        <div className="space-y-2">
          <p id="id-method" className="text-sm font-medium text-[#344053]">
            Select Identity Verification Method
          </p>
          <div
            role="tablist"
            aria-labelledby="id-method"
            className="grid grid-cols-2 rounded-lg bg-[#f9fafb] p-1 sm:inline-grid"
          >
            {(['bvn', 'nin'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={idType === t}
                onClick={() => setIdType(t)}
                className={clsx(
                  'h-9 rounded-md px-3 text-sm font-medium transition',
                  idType === t ? 'bg-[#eaecf0] text-[#171918]' : 'text-[#98a2b3] hover:text-[#344053]',
                )}
              >
                <span className="sm:hidden">{t.toUpperCase()}</span>
                <span className="hidden sm:inline">
                  {t === 'bvn' ? 'Bank Verification Number (BVN)' : 'National ID (NIN)'}
                </span>
              </button>
            ))}
          </div>
        </div>
        <Field
          label={idType === 'bvn' ? 'Bank Verification Number' : 'National Identification Number'}
          hint={
            idType === 'bvn'
              ? 'Dial *565*0# on your registered line to get your BVN. We never store the full number.'
              : 'Your 11-digit NIN from your NIN slip or the NIMC app. We never store the full number.'
          }
          error={identity.error?.message}
        >
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              maxLength={11}
              placeholder="e.g. 22234918239"
              className={tallField}
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ''))}
            />
          )}
        </Field>
        {status === 'action_required' && reason && <FormError error={reason} />}
        <Button type="submit" className={tallButton} disabled={!validNumber} loading={identity.isPending}>
          Verify {label}
        </Button>
      </form>
    </KycShell>
  );
}

/** Figma's two region choices. The country chosen in Profile Basics decides which one applies. */
function RegionCards({ active, changeHref }: { active: 'nigeria' | 'international'; changeHref?: Route }) {
  const regions = [
    { key: 'nigeria', title: 'Nigeria Identity', body: 'BVN + NIN' },
    { key: 'international', title: 'International ID', body: "Passport / Driver's License" },
  ] as const;
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Verification region" className="grid gap-3 sm:grid-cols-2">
        {regions.map(({ key, title, body }) => {
          const selected = key === active;
          return (
            <div
              key={key}
              role="radio"
              aria-checked={selected}
              aria-disabled={!selected}
              className={clsx(
                'flex items-center gap-3 rounded-xl border px-3 py-3.5',
                selected ? 'border-[#171918] border-[1.5px]' : 'border-[#e4e4e4] text-[#98a2b3]',
              )}
            >
              <span className="min-w-0 flex-1">
                <span className={clsx('block text-sm font-medium', selected && 'text-[#171918]')}>{title}</span>
                <span className={clsx('block text-xs', selected ? 'text-[#667084]' : 'text-[#98a2b3]')}>{body}</span>
              </span>
              <span
                className={clsx(
                  'flex size-6 items-center justify-center rounded-full border-[1.5px]',
                  selected ? 'border-[#171918]' : 'border-[#e4e4e4]',
                )}
              >
                {selected && <span className="size-3 rounded-full bg-[#171918]" />}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-sm text-[#475466]">
        Set by your country of residence.{' '}
        {changeHref && (
          <Link href={changeHref} className="font-medium text-brand-600 hover:underline">
            Change country
          </Link>
        )}
      </p>
    </div>
  );
}

/** International path: ID document + liveness on the provider's secure page, which sends the user back here. */
function HostedVerification({ state, previousHref }: { state: KycState; previousHref?: Route }) {
  const start = useMutation({
    mutationFn: () => api<{ url: string }>('/kyc/session', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const checking = state.status === 'in_progress' && state.step === 'hosted';

  return (
    <KycShell step={checking ? 2 : 1} previousHref={previousHref}>
      <KycTitle
        title="Select Verification Region"
        body="Provide government identification for your country of residence."
      />
      <div className="space-y-6">
        <RegionCards active="international" changeHref={previousHref} />
        <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-800">
          {checking ? <Clock className="mt-0.5 size-5 shrink-0" /> : <ScanFace className="mt-0.5 size-5 shrink-0" />}
          <p>
            {checking
              ? "We're checking your verification. This page updates on its own; if you didn't finish, continue below."
              : "Have your passport, national ID card or driver's licence ready. Our verification partner photographs it, takes a short liveness check with your camera, then brings you back here."}
          </p>
        </div>
        {state.status === 'action_required' && state.reason && <FormError error={state.reason} />}
        <FormError error={start.error} />
        <Button className={tallButton} loading={start.isPending || start.isSuccess} onClick={() => start.mutate()}>
          {checking
            ? 'Continue verification'
            : state.status === 'action_required'
              ? 'Try again'
              : 'Submit for verification'}
        </Button>
      </div>
    </KycShell>
  );
}

function ApprovedModal({ hosted }: { hosted: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  return (
    <KycModal
      icon={<Check className="size-16" strokeWidth={2.5} />}
      title="Identity Approved"
      body={
        hosted
          ? 'Your ID document and liveness check were verified. Your salary account is being set up.'
          : 'Your ID and liveness check were verified. Your salary account is being set up.'
      }
      action={
        <Button
          className={tallButton}
          loading={leaving}
          onClick={async () => {
            setLeaving(true);
            // The checklist needs the approved KYC status, so refresh it before going there.
            await client.refetchQueries({ queryKey: ['me'] });
            router.push(routes.setup);
          }}
        >
          Continue to Setup Checklist
        </Button>
      }
    />
  );
}
