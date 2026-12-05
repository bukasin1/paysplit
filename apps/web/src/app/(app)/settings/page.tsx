'use client';

import { toKobo } from '@paysplit/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PersonalDetails, Section, Security, useSaved } from '@/components/account-settings';
import { toast } from '@/components/toast';
import { Button, ErrorState, Field, FormError, Input, Loading, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { ordinal } from '@/lib/format';
import type { Profile } from '@/lib/types';

export default function SettingsPage() {
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  if (profile.isPending) return <Loading />;
  if (profile.error) return <ErrorState error={profile.error} retry={() => profile.refetch()} />;
  const p = profile.data;

  return (
    <>
      <PageHeader title="Profile & settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <PersonalDetails user={p} />
        <IncomeDetails profile={p} />
        <Notifications profile={p} />
        <Security kyc={{ status: p.kycStatus, since: p.createdAt }} />
      </div>
    </>
  );
}

function IncomeDetails({ profile }: { profile: Profile }) {
  const saved = useSaved();
  const [employerName, setEmployerName] = useState(profile.employerName ?? '');
  const [salary, setSalary] = useState(profile.monthlySalary ? String(profile.monthlySalary / 100) : '');
  const [payDay, setPayDay] = useState(profile.expectedPayDay ?? 25);
  const save = useMutation({
    mutationFn: () =>
      api('/me/onboarding', {
        method: 'PUT',
        body: {
          country: profile.country ?? 'NG',
          phone: profile.phone,
          employerName,
          monthlySalary: toKobo(salary),
          expectedPayDay: payDay,
        },
      }),
    onSuccess: saved,
  });
  return (
    <Section title="Income" body="Used to preview your splits. Actual splits always use the salary that arrives.">
      <div className="space-y-4">
        <Field label="Employer">
          {(id) => <Input id={id} value={employerName} onChange={(e) => setEmployerName(e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Monthly salary (₦)" error={salary && !(toKobo(salary) > 0) ? 'Enter a valid amount' : undefined}>
            {(id) => <Input id={id} inputMode="decimal" value={salary} onChange={(e) => setSalary(e.target.value)} />}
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
        <Button loading={save.isPending} disabled={!(toKobo(salary) > 0) || !employerName} onClick={() => save.mutate()}>
          Save
        </Button>
      </div>
    </Section>
  );
}

function Notifications({ profile }: { profile: Profile }) {
  const saved = useSaved();
  const [prefs, setPrefs] = useState(profile.notificationPreferences ?? { email: true, inApp: true });
  const save = useMutation({
    mutationFn: (next: typeof prefs) => api('/me/preferences', { method: 'PUT', body: next }),
    onSuccess: saved,
    onError: (error) => toast(error.message, 'error'),
  });
  const toggle = (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    save.mutate(next);
  };
  return (
    <Section title="Notifications" body="Salary arrivals, splits and transfer updates.">
      {(
        [
          ['inApp', 'In-app notifications'],
          ['email', 'Email notifications'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center justify-between py-2 text-sm text-gray-700">
          {label}
          <input type="checkbox" className="size-5 accent-brand-500" checked={prefs[key]} onChange={() => toggle(key)} />
        </label>
      ))}
    </Section>
  );
}
