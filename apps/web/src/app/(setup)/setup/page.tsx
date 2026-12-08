'use client';

import { routes } from '@/lib/routes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Banknote, Landmark, PiggyBank, Split, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BeneficiaryForm, RuleForm, WalletForm } from '@/components/forms';
import { tallButton, tallField } from '@/components/auth-form';
import { SetupGate } from '@/components/guards';
import { Button, ErrorState, Field, FormError, Input, Loading, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { toKobo } from '@paysplit/shared';
import { formatNaira, formatPercent, ordinal } from '@/lib/format';
import type { Beneficiary, Profile, RuleList, SalaryAccount, Wallet } from '@/lib/types';

const STEPS = [
  { label: 'Income', sub: 'Salary Info', title: 'Salary Income Source', more: 'Salary Income Source', icon: Banknote },
  { label: 'Wallets', sub: 'Savings Pocket', title: 'Create your first wallet', more: 'Add another wallet', icon: PiggyBank },
  {
    label: 'Recipients',
    sub: 'Beneficiary',
    title: 'Add someone you send money to',
    more: 'Add another recipient',
    icon: Users,
  },
  { label: 'Rules', sub: 'Split Strategy', title: 'Set your split rules', more: 'Add another rule', icon: Split },
];

export default function SetupPage() {
  return <SetupGate step={routes.setup}>{() => <SetupWizard />}</SetupGate>;
}

/** Figma "Configure your Salary Partitions": a centred modal that walks through income, wallets, recipients and rules. */
function SetupWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const account = useQuery({ queryKey: ['salary-account'], queryFn: () => api<SalaryAccount>('/salary-account') });
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[] }>('/wallets') });
  const beneficiaries = useQuery({ queryKey: ['beneficiaries'], queryFn: () => api<Beneficiary[]>('/beneficiaries') });
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });

  const done = () => router.replace(routes.dashboard);
  const last = STEPS.length - 1;
  const created =
    step === 1
      ? wallets.data?.items.map((w) => w.name)
      : step === 2
        ? beneficiaries.data?.map((b) => b.nickname || b.accountName)
        : step === 3
          ? rules.data?.items.map(
              (r) => `${r.destination.name}: ${r.method === 'fixed' ? formatNaira(r.value) : formatPercent(r.value)}`,
            )
          : undefined;
  // Each step stays open for more entries; the footer moves on once the step has something in it.
  const filled = step === 0 ? !!profile.data?.monthlySalary : !!created?.length;
  const next = () => (step === last ? done() : setStep(step + 1));

  return (
    <div className="flex justify-center py-4 sm:py-10">
      <section
        aria-labelledby="setup-title"
        className="w-full max-w-[678px] overflow-hidden rounded-[20px] bg-white shadow-[0_20px_24px_-4px_rgb(16_24_40/0.08),0_8px_8px_-4px_rgb(16_24_40/0.03)]"
      >
        <header className="bg-linear-to-b from-[#eef0f3] to-white px-5 pt-8 pb-2 text-center sm:px-6">
          <h1 id="setup-title" className="text-2xl font-medium text-[#171918]">
            Configure your Salary Partitions
          </h1>
          <p className="mt-1 text-sm text-[#475466]">
            Complete {STEPS.length} steps to activate automated payroll distribution.
          </p>
          <ol className="mt-6 grid grid-cols-4">
            {STEPS.map(({ label, sub, icon: Icon }, i) => (
              <li
                key={label}
                aria-current={i === step ? 'step' : undefined}
                className="relative flex flex-col items-center"
              >
                {i > 0 && (
                  <span
                    aria-hidden
                    className={clsx(
                      'absolute top-6 right-1/2 h-0.5 w-full -translate-y-1/2',
                      i <= step ? 'bg-brand-500' : 'bg-[#eaecf0]',
                    )}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-label={`${label}: ${sub}`}
                  className={clsx(
                    'relative flex size-12 items-center justify-center rounded-xl border',
                    i === step
                      ? 'border-brand-200 bg-brand-100 text-brand-600'
                      : i < step
                        ? 'border-brand-100 bg-brand-50 text-brand-500'
                        : 'border-[#eaecf0] bg-white text-[#98a2b3]',
                  )}
                >
                  <Icon className="size-5" />
                </button>
                <span className={clsx('mt-2 text-sm sm:text-base', i === step ? 'text-[#171918]' : 'text-[#667084]')}>
                  {label}
                </span>
                <span className="hidden text-xs text-[#667084] sm:block">{sub}</span>
              </li>
            ))}
          </ol>
        </header>

        <div className="space-y-4 px-5 py-6 sm:px-6">
          {account.data && (
            <div className="flex items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm">
              <Landmark className="size-6 shrink-0 text-brand-500" />
              <p className="text-[#344053]">
                Salary account ready: ask your employer to pay into{' '}
                <span className="font-semibold text-[#171918]">
                  {account.data.accountNumber} · {account.data.bankName}
                </span>
              </p>
            </div>
          )}
          <h2 className="text-lg font-medium text-[#171918]">{filled ? STEPS[step].more : STEPS[step].title}</h2>
          {!!created?.length && (
            <div className="flex flex-wrap gap-2">
              {created.map((name) => (
                <span key={name} className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                  ✓ {name}
                </span>
              ))}
            </div>
          )}
          {step === 0 &&
            (profile.data ? (
              <IncomeForm profile={profile.data} onDone={() => setStep(1)} />
            ) : profile.error ? (
              <ErrorState error={profile.error} retry={() => profile.refetch()} />
            ) : (
              <Loading />
            ))}
          {step === 1 && <WalletForm key={wallets.data?.items.length} onDone={() => {}} />}
          {step === 2 && <BeneficiaryForm key={beneficiaries.data?.length} onDone={() => {}} />}
          {step === 3 && (
            <RuleForm key={rules.data?.items.length} salary={profile.data?.monthlySalary} onDone={() => {}} />
          )}
        </div>

        <footer className="flex gap-3 border-t border-[#eaecf0] px-5 py-6 sm:px-6">
          <Button
            variant="outline"
            className="h-15 flex-1 text-base"
            onClick={step === 0 ? done : () => setStep(step - 1)}
          >
            {step === 0 ? 'Skip setup' : 'Back'}
          </Button>
          <Button variant={filled || step === last ? 'primary' : 'outline'} className="h-15 flex-1 text-base" onClick={next}>
            {step === last ? 'Go to dashboard' : filled ? `Continue to ${STEPS[step + 1].label}` : 'Skip this step'}
          </Button>
        </footer>
      </section>
    </div>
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
            className={tallField}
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
              className={tallField}
              inputMode="decimal"
              placeholder="600,000"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
            />
          )}
        </Field>
        <Field label="Usual pay day">
          {(id) => (
            <Select id={id} className={tallField} value={payDay} onChange={(e) => setPayDay(Number(e.target.value))}>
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
      <Button type="submit" className={tallButton} disabled={!valid} loading={save.isPending}>
        Save and continue
      </Button>
    </form>
  );
}
