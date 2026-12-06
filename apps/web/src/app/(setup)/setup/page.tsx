'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Landmark, PiggyBank, Split, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BeneficiaryForm, RuleForm, WalletForm } from '@/components/forms';
import { SetupGate } from '@/components/guards';
import { SETUP_STEPS, Stepper } from '@/components/stepper';
import { Button, Card, Field, FormError, Input, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { toKobo } from '@paysplit/shared';
import { formatNaira, formatPercent, ordinal } from '@/lib/format';
import type { Beneficiary, Profile, RuleList, SalaryAccount, Wallet } from '@/lib/types';

const STEPS = [
  {
    title: 'Tell us about your income',
    body: 'Used to preview your splits. Actual splits always use the salary that arrives.',
    icon: Banknote,
  },
  {
    title: 'Create your first wallet',
    body: 'Wallets ring-fence money inside PaySplit for goals like rent or emergencies.',
    icon: PiggyBank,
  },
  {
    title: 'Add someone you send money to',
    body: 'We confirm the account name with their bank before saving.',
    icon: Users,
  },
  {
    title: 'Set your split rules',
    body: 'Decide how much of each salary goes to each wallet and recipient.',
    icon: Split,
  },
];

export default function SetupPage() {
  return <SetupGate step="/setup">{() => <SetupWizard />}</SetupGate>;
}

function SetupWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const account = useQuery({
    queryKey: ['salary-account'],
    queryFn: () => api<SalaryAccount>('/salary-account'),
  });
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<Profile>('/me/profile'),
  });
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api<{ items: Wallet[] }>('/wallets'),
  });
  const beneficiaries = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: () => api<Beneficiary[]>('/beneficiaries'),
  });
  const rules = useQuery({
    queryKey: ['rules'],
    queryFn: () => api<RuleList>('/rules'),
  });

  const done = () => router.replace('/dashboard');
  const { title, body, icon: Icon } = STEPS[step];
  const last = STEPS.length - 1;
  const created =
    step === 0
      ? undefined
      : step === 1
        ? wallets.data?.items.map((w) => w.name)
        : step === 2
          ? beneficiaries.data?.map((b) => b.nickname || b.accountName)
          : rules.data?.items.map(
              (r) => `${r.destination.name}: ${r.method === 'fixed' ? formatNaira(r.value) : formatPercent(r.value)}`,
            );

  return (
    <>
      <Stepper steps={SETUP_STEPS} current={step + 1} />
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
        {step === 0 && profile.data && <IncomeForm profile={profile.data} onDone={() => setStep(1)} />}
        {step === 1 && <WalletForm key={wallets.data?.items.length} onDone={() => setStep(2)} />}
        {step === 2 && <BeneficiaryForm key={beneficiaries.data?.length} onDone={() => setStep(3)} />}
        {step === 3 && (
          <RuleForm key={rules.data?.items.length} salary={profile.data?.monthlySalary} onDone={() => {}} />
        )}
      </Card>

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" onClick={step === 0 ? done : () => setStep(step - 1)}>
          {step === 0 ? 'Skip setup' : 'Back'}
        </Button>
        <Button variant="outline" onClick={step === last ? done : () => setStep(step + 1)}>
          {step === last ? 'Go to dashboard' : 'Skip this step'}
        </Button>
      </div>
    </>
  );
}

function IncomeForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const client = useQueryClient();
  const [employerName, setEmployerName] = useState(profile.employerName ?? '');
  const [salary, setSalary] = useState(profile.monthlySalary ? String(profile.monthlySalary / 100) : '');
  const [payDay, setPayDay] = useState(profile.expectedPayDay ?? 25);
  const valid = toKobo(salary) > 0 && employerName.trim().length > 0;
  const save = useMutation({
    mutationFn: () =>
      api('/me/onboarding', {
        method: 'PUT',
        body: {
          country: profile.country ?? 'NG',
          phone: profile.phone,
          employerName: employerName.trim(),
          monthlySalary: toKobo(salary),
          expectedPayDay: payDay,
        },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['profile'] });
      onDone();
    },
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save.mutate();
      }}
    >
      <Field label="Employer name">
        {(id) => (
          <Input
            id={id}
            autoComplete="organization"
            placeholder="Acme Ltd"
            value={employerName}
            onChange={(e) => setEmployerName(e.target.value)}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monthly salary (₦)" error={salary && !(toKobo(salary) > 0) ? 'Enter a valid amount' : undefined}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              placeholder="600,000"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
            />
          )}
        </Field>
        <Field label="Usual pay day">
          {(id) => (
            <Select id={id} value={payDay} onChange={(e) => setPayDay(Number(e.target.value))}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {ordinal(d)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <FormError error={save.error} />
      <Button type="submit" className="w-full" disabled={!valid} loading={save.isPending}>
        Save and continue
      </Button>
    </form>
  );
}
