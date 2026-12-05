'use client';

import { toKobo } from '@paysplit/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { PasswordInput } from '@/components/auth-form';
import { toast } from '@/components/toast';
import { Button, Card, ErrorState, Field, FormError, Input, Loading, PageHeader, Select, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, ordinal } from '@/lib/format';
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
        <PersonalDetails profile={p} />
        <IncomeDetails profile={p} />
        <Notifications profile={p} />
        <Security profile={p} />
      </div>
    </>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-gray-900">{title}</h2>
      {body && <p className="mt-1 text-sm text-gray-500">{body}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function useSaved() {
  const client = useQueryClient();
  return () => {
    client.invalidateQueries({ queryKey: ['profile'] });
    client.invalidateQueries({ queryKey: ['me'] });
    toast('Changes saved');
  };
}

function PersonalDetails({ profile }: { profile: Profile }) {
  const saved = useSaved();
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const save = useMutation({
    mutationFn: () => api('/auth/account', { method: 'PATCH', body: { firstName, lastName, phone } }),
    onSuccess: saved,
  });
  return (
    <Section title="Personal details">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name">{(id) => <Input id={id} value={firstName} onChange={(e) => setFirstName(e.target.value)} />}</Field>
          <Field label="Last name">{(id) => <Input id={id} value={lastName} onChange={(e) => setLastName(e.target.value)} />}</Field>
        </div>
        <Field label="Email" hint="Contact support to change your email.">
          {(id) => <Input id={id} value={profile.email} disabled />}
        </Field>
        <Field label="Phone">{(id) => <Input id={id} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <FormError error={save.error} />
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save
        </Button>
      </div>
    </Section>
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
        <Field label="Employer">{(id) => <Input id={id} value={employerName} onChange={(e) => setEmployerName(e.target.value)} />}</Field>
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

function Security({ profile }: { profile: Profile }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const change = useMutation({
    mutationFn: () => api('/auth/password/change', { body: { currentPassword, password, confirmPassword } }),
    onSuccess: () => {
      toast('Password changed. Other devices were signed out.');
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
    },
  });
  return (
    <Section title="Security">
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-gray-50 p-4 text-sm">
        <ShieldCheck className="size-5 text-success" />
        <div className="flex-1">
          <p className="font-medium text-gray-900">Identity verification</p>
          <p className="text-xs text-gray-500">Member since {formatDate(profile.createdAt)}</p>
        </div>
        <StatusBadge status={profile.kycStatus} />
      </div>
      <div className="space-y-4">
        <Field label="Current password">
          {(id) => <PasswordInput id={id} autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />}
        </Field>
        <Field label="New password" error={password && password.length < 8 ? 'Use at least 8 characters' : undefined}>
          {(id) => <PasswordInput id={id} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label="Confirm new password" error={confirmPassword && confirmPassword !== password ? 'Passwords do not match' : undefined}>
          {(id) => <PasswordInput id={id} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />}
        </Field>
        <FormError error={change.error} />
        <Button
          loading={change.isPending}
          disabled={!currentPassword || password.length < 8 || password !== confirmPassword}
          onClick={() => change.mutate()}
        >
          Change password
        </Button>
      </div>
    </Section>
  );
}
