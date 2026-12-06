'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, ScanFace, ShieldCheck, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SetupGate } from '@/components/guards';
import { SelfieCapture } from '@/components/selfie-capture';
import { SETUP_STEPS, Stepper } from '@/components/stepper';
import { Button, Card, ErrorState, Field, FormError, Input, Loading, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import type { KycResult, KycState } from '@/lib/types';

type IdType = 'bvn' | 'nin';

export default function VerifyIdentityPage() {
  return <SetupGate step="/verify-identity">{() => <VerifyIdentity />}</SetupGate>;
}

function VerifyIdentity() {
  const router = useRouter();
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
    onSuccess: (state) => client.setQueryData(['kyc'], (old: KycState | undefined) => ({ ...old, ...state, idType })),
  });
  const liveness = useMutation({
    mutationFn: () => api<KycResult>('/kyc/selfie', { body: { idType, idNumber, selfieImage: selfie } }),
    onSuccess: async (result) => {
      client.setQueryData(['kyc'], (old: KycState | undefined) => ({ ...old, ...result }));
      if (result.status === 'approved') {
        await client.invalidateQueries({ queryKey: ['me'] });
        router.replace('/setup');
      } else setSelfie(null);
    },
  });

  const hostedApproved = kyc.data?.flow === 'hosted' && kyc.data.status === 'approved';
  useEffect(() => {
    if (!hostedApproved) return;
    void client.invalidateQueries({ queryKey: ['me'] }).then(() => router.replace('/setup'));
  }, [hostedApproved, client, router]);

  if (kyc.isPending) return <Loading />;
  if (kyc.error) return <ErrorState error={kyc.error} retry={() => kyc.refetch()} />;
  const { status, step, reason } = kyc.data;
  const validNumber = /^\d{11}$/.test(idNumber);

  if (status === 'pending_review') {
    return (
      <Outcome icon={<Clock className="size-10 text-warning" />} title="We're reviewing your details">
        This usually takes less than a day. We&apos;ll email you as soon as you&apos;re verified.
      </Outcome>
    );
  }
  if (status === 'rejected') {
    return (
      <Outcome icon={<XCircle className="size-10 text-danger" />} title="We couldn't verify your identity">
        {reason ?? 'The details provided did not match.'} Contact support if you think this is a mistake.
      </Outcome>
    );
  }

  if (kyc.data.flow === 'hosted') return <HostedVerification state={kyc.data} />;

  const atLiveness = step === 'liveness' && (status === 'in_progress' || status === 'action_required');

  return (
    <>
      <Stepper steps={SETUP_STEPS} current={1} />
      <h1 className="text-2xl font-semibold text-gray-900">Verify your identity</h1>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        Required by regulation before we open your salary account. We never store your full ID number.
      </p>

      <Card className="space-y-6 p-6">
        {!atLiveness ? (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">ID type</p>
              <Segmented
                value={idType}
                onChange={setIdType}
                options={[
                  { value: 'bvn', label: 'BVN' },
                  { value: 'nin', label: 'NIN' },
                ]}
              />
            </div>
            <Field
              label={idType === 'bvn' ? 'Bank Verification Number' : 'National Identification Number'}
              hint={idType === 'bvn' ? 'Dial *565*0# on your registered line to get your BVN.' : 'Your 11-digit NIN.'}
              error={identity.error?.message}
            >
              {(id) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="11 digits"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ''))}
                />
              )}
            </Field>
            <Button className="w-full" disabled={!validNumber} loading={identity.isPending} onClick={() => identity.mutate()}>
              Verify {idType.toUpperCase()}
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-800">
              <ShieldCheck className="mt-0.5 size-5 shrink-0" />
              <p>
                {kyc.data.idType?.toUpperCase() ?? 'ID'} {kyc.data.idNumberMasked ?? ''} found. Now take a selfie so we can
                confirm it&apos;s really you.
              </p>
            </div>
            {status === 'action_required' && reason && <FormError error={reason} />}
            {!identity.isSuccess && (
              <Field label={`Re-enter your ${(kyc.data.idType ?? idType).toUpperCase()} to continue`}>
                {(id) => (
                  <Input
                    id={id}
                    inputMode="numeric"
                    maxLength={11}
                    value={idNumber}
                    onChange={(e) => {
                      setIdNumber(e.target.value.replace(/\D/g, ''));
                      if (kyc.data.idType && kyc.data.idType !== 'document') setIdType(kyc.data.idType);
                    }}
                  />
                )}
              </Field>
            )}
            <SelfieCapture value={selfie} onChange={setSelfie} />
            <FormError error={liveness.error} />
            <Button
              className="w-full"
              disabled={!selfie || !validNumber}
              loading={liveness.isPending}
              onClick={() => liveness.mutate()}
            >
              Submit selfie
            </Button>
          </>
        )}
      </Card>
    </>
  );
}

/** International path: ID document + liveness on the provider's page, which sends the user back here. */
function HostedVerification({ state }: { state: KycState }) {
  const start = useMutation({
    mutationFn: () => api<{ url: string }>('/kyc/session', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const checking = state.status === 'in_progress' && state.step === 'hosted';

  return (
    <>
      <Stepper steps={SETUP_STEPS} current={1} />
      <h1 className="text-2xl font-semibold text-gray-900">Verify your identity</h1>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        Required by regulation before we open your salary account. You&apos;ll need your passport, national ID card or
        driver&apos;s licence, and your camera.
      </p>
      <Card className="space-y-6 p-6">
        <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-800">
          {checking ? <Clock className="mt-0.5 size-5 shrink-0" /> : <ScanFace className="mt-0.5 size-5 shrink-0" />}
          <p>
            {checking
              ? "We're checking your verification. This page updates on its own; if you didn't finish, continue below."
              : "Our verification partner checks your ID document and takes a short liveness video, then brings you back here."}
          </p>
        </div>
        {state.status === 'action_required' && state.reason && <FormError error={state.reason} />}
        <FormError error={start.error} />
        <Button className="w-full" loading={start.isPending || start.isSuccess} onClick={() => start.mutate()}>
          {checking ? 'Continue verification' : state.status === 'action_required' ? 'Try again' : 'Start verification'}
        </Button>
      </Card>
    </>
  );
}

function Outcome({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card className="p-10 text-center">
      <div className="mb-4 flex justify-center">{icon}</div>
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      <p className="mt-2 text-sm text-gray-500">{children}</p>
    </Card>
  );
}
