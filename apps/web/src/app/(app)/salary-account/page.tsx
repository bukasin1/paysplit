'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Landmark } from 'lucide-react';
import { useState } from 'react';
import { RunSplitButton } from '@/components/run-split';
import { useSalaryAccount } from '@/components/salary-account-card';
import { toast } from '@/components/toast';
import { Button, Card, ErrorState, Field, FormError, Input, Kpi, Loading, PageHeader, Segmented, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatNaira } from '@/lib/format';
import type { SalaryAccount } from '@/lib/types';

export default function SalaryAccountPage() {
  const account = useSalaryAccount();

  if (account.isPending) return <Loading />;
  if (account.error) return <ErrorState error={account.error} retry={() => account.refetch()} />;
  if (!account.data) return <CreateAccount />;

  const a = account.data;
  const rows = [
    ['Account number', a.accountNumber],
    ['Account name', a.accountName],
    ['Bank', a.bankName],
  ];
  return (
    <>
      <PageHeader title="Salary account" actions={<RunSplitButton />} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi label="Available balance" value={formatNaira(a.balance)} caption="Not yet split" />
        <Kpi label="Status" value={<StatusBadge status={a.status} />} caption={`Opened ${formatDate(a.createdAt)}`} />
        <Kpi label="Currency" value="NGN" />
      </div>
      <Card className="p-6">
        <h2 className="font-semibold text-gray-900">Share these details with your employer</h2>
        <p className="mt-1 text-sm text-gray-500">
          Salary paid into this account is split automatically by your rules as soon as the bank confirms it.
        </p>
        <dl className="mt-6 divide-y divide-gray-100 rounded-xl border border-gray-100">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between px-4 py-3 text-sm">
              <dt className="text-gray-500">{label}</dt>
              <dd className="flex items-center gap-2 font-medium text-gray-900">
                {value}
                <button
                  type="button"
                  aria-label={`Copy ${label}`}
                  onClick={() => {
                    navigator.clipboard.writeText(value);
                    toast(`${label} copied`);
                  }}
                >
                  <Copy className="size-4 text-gray-400 hover:text-gray-600" />
                </button>
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}

/** Accounts are opened on KYC approval; this retries if the bank was unavailable at that moment. */
function CreateAccount() {
  const client = useQueryClient();
  const [idType, setIdType] = useState<'bvn' | 'nin'>('bvn');
  const [idNumber, setIdNumber] = useState('');
  const create = useMutation({
    mutationFn: () => api<SalaryAccount>('/salary-account', { body: { idType, idNumber } }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['salary-account'] });
      toast('Salary account created');
    },
  });
  return (
    <>
      <PageHeader title="Salary account" />
      <Card className="mx-auto max-w-lg p-8">
        <Landmark className="mb-4 size-10 text-brand-500" />
        <h2 className="text-lg font-semibold text-gray-900">Let&apos;s open your salary account</h2>
        <p className="mt-1 mb-6 text-sm text-gray-500">
          We couldn&apos;t reach our banking partner when you were verified. Confirm your ID and we&apos;ll try again.
        </p>
        <div className="space-y-4">
          <Segmented
            value={idType}
            onChange={setIdType}
            options={[
              { value: 'bvn', label: 'BVN' },
              { value: 'nin', label: 'NIN' },
            ]}
          />
          <Field label={idType.toUpperCase()}>
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                maxLength={11}
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ''))}
              />
            )}
          </Field>
          <FormError error={create.error} />
          <Button className="w-full" disabled={!/^\d{11}$/.test(idNumber)} loading={create.isPending} onClick={() => create.mutate()}>
            Open salary account
          </Button>
        </div>
      </Card>
    </>
  );
}
