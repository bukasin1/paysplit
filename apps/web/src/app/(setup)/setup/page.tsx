'use client';

import { useQuery } from '@tanstack/react-query';
import { Landmark, PiggyBank, Split, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BeneficiaryForm, RuleForm, WalletForm } from '@/components/forms';
import { SetupGate } from '@/components/guards';
import { SETUP_STEPS, Stepper } from '@/components/stepper';
import { Button, Card } from '@/components/ui';
import { api } from '@/lib/api';
import { formatNaira, formatPercent } from '@/lib/format';
import type { Beneficiary, Profile, RuleList, SalaryAccount, Wallet } from '@/lib/types';

const STEPS = [
  { title: 'Create your first wallet', body: 'Wallets ring-fence money inside PaySplit for goals like rent or emergencies.', icon: PiggyBank },
  { title: 'Add someone you send money to', body: 'We confirm the account name with their bank before saving.', icon: Users },
  { title: 'Set your split rules', body: 'Decide how much of each salary goes to each wallet and recipient.', icon: Split },
];

export default function SetupPage() {
  return <SetupGate step="/setup">{() => <SetupWizard />}</SetupGate>;
}

function SetupWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const account = useQuery({ queryKey: ['salary-account'], queryFn: () => api<SalaryAccount>('/salary-account') });
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[] }>('/wallets') });
  const beneficiaries = useQuery({ queryKey: ['beneficiaries'], queryFn: () => api<Beneficiary[]>('/beneficiaries') });
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });

  const done = () => router.replace('/dashboard');
  const { title, body, icon: Icon } = STEPS[step];
  const created =
    step === 0
      ? wallets.data?.items.map((w) => w.name)
      : step === 1
        ? beneficiaries.data?.map((b) => b.nickname || b.accountName)
        : rules.data?.items.map(
            (r) => `${r.destination.name}: ${r.method === 'fixed' ? formatNaira(r.value) : formatPercent(r.value)}`,
          );

  return (
    <>
      <Stepper steps={SETUP_STEPS} current={step + 2} />
      {account.data && (
        <Card className="mb-6 flex items-center gap-4 border-brand-200 bg-brand-50 p-5">
          <Landmark className="size-8 shrink-0 text-brand-500" />
          <div className="text-sm">
            <p className="font-medium text-gray-900">Your salary account is ready</p>
            <p className="text-gray-600">
              Ask your employer to pay into{' '}
              <span className="font-semibold text-gray-900">
                {account.data.accountNumber} · {account.data.bankName}
              </span>
            </p>
          </div>
        </Card>
      )}
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-xl bg-brand-50 p-2.5 text-brand-500">
          <Icon className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
          <p className="mt-1 text-sm text-gray-500">{body}</p>
        </div>
      </div>

      {!!created?.length && (
        <div className="mb-4 flex flex-wrap gap-2">
          {created.map((name) => (
            <span key={name} className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
              ✓ {name}
            </span>
          ))}
        </div>
      )}

      <Card className="p-6">
        {step === 0 && <WalletForm key={wallets.data?.items.length} onDone={() => setStep(1)} />}
        {step === 1 && <BeneficiaryForm key={beneficiaries.data?.length} onDone={() => setStep(2)} />}
        {step === 2 && <RuleForm key={rules.data?.items.length} salary={profile.data?.monthlySalary} onDone={() => {}} />}
      </Card>

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" onClick={step === 0 ? done : () => setStep(step - 1)}>
          {step === 0 ? 'Skip setup' : 'Back'}
        </Button>
        <Button variant="outline" onClick={step === 2 ? done : () => setStep(step + 1)}>
          {step === 2 ? 'Go to dashboard' : 'Skip this step'}
        </Button>
      </div>
    </>
  );
}
