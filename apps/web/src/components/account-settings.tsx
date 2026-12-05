'use client';

/** Settings sections shared by the customer and admin settings pages. */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { KycStatus } from '@/lib/types';
import { PasswordInput } from './auth-form';
import { toast } from './toast';
import { Button, Card, Field, FormError, Input, StatusBadge } from './ui';

export function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-gray-900">{title}</h2>
      {body && <p className="mt-1 text-sm text-gray-500">{body}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

export function useSaved() {
  const client = useQueryClient();
  return () => {
    client.invalidateQueries({ queryKey: ['profile'] });
    client.invalidateQueries({ queryKey: ['me'] });
    toast('Changes saved');
  };
}

export function PersonalDetails({
  user,
}: {
  user: { firstName: string; lastName: string; email: string; phone?: string | null };
}) {
  const saved = useSaved();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [phone, setPhone] = useState(user.phone ?? '');
  const save = useMutation({
    mutationFn: () =>
      api('/auth/account', { method: 'PATCH', body: { firstName, lastName, ...(phone ? { phone } : {}) } }),
    onSuccess: saved,
  });
  return (
    <Section title="Personal details">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name">
            {(id) => <Input id={id} value={firstName} onChange={(e) => setFirstName(e.target.value)} />}
          </Field>
          <Field label="Last name">
            {(id) => <Input id={id} value={lastName} onChange={(e) => setLastName(e.target.value)} />}
          </Field>
        </div>
        <Field label="Email" hint="Contact support to change your email.">
          {(id) => <Input id={id} value={user.email} disabled />}
        </Field>
        <Field label="Phone">
          {(id) => <Input id={id} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
        </Field>
        <FormError error={save.error} />
        <Button loading={save.isPending} disabled={!firstName.trim() || !lastName.trim()} onClick={() => save.mutate()}>
          Save
        </Button>
      </div>
    </Section>
  );
}

export function Security({ kyc }: { kyc?: { status: KycStatus; since: string } }) {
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
      {kyc && (
        <div className="mb-5 flex items-center gap-3 rounded-xl bg-gray-50 p-4 text-sm">
          <ShieldCheck className="size-5 text-success" />
          <div className="flex-1">
            <p className="font-medium text-gray-900">Identity verification</p>
            <p className="text-xs text-gray-500">Member since {formatDate(kyc.since)}</p>
          </div>
          <StatusBadge status={kyc.status} />
        </div>
      )}
      <div className="space-y-4">
        <Field label="Current password">
          {(id) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          )}
        </Field>
        <Field label="New password" error={password && password.length < 8 ? 'Use at least 8 characters' : undefined}>
          {(id) => (
            <PasswordInput id={id} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </Field>
        <Field
          label="Confirm new password"
          error={confirmPassword && confirmPassword !== password ? 'Passwords do not match' : undefined}
        >
          {(id) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          )}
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
