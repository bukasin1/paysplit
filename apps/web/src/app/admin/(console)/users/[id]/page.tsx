'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PayinsTable, TestPayinButton } from '@/components/admin';
import { Card, EmptyState, ErrorState, Kpi, Loading, PageHeader, StatusBadge, Table, Td } from '@/components/ui';
import { api } from '@/lib/api';
import type { AdminUserDetail } from '@/lib/admin-types';
import { formatDate, formatDateTime, formatNaira, formatPercent, fullName, ordinal } from '@/lib/format';

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api<AdminUserDetail>(`/admin/users/${id}`) });
  if (user.isPending) return <Loading />;
  if (user.error) return <ErrorState error={user.error} retry={() => user.refetch()} />;
  const u = user.data;

  const profile = [
    ['Email', u.email],
    ['Phone', u.phone ?? '—'],
    ['Email verified', u.emailVerified ? 'Yes' : 'No'],
    ['Employer', u.employerName ?? '—'],
    ['Monthly salary', u.monthlySalary ? formatNaira(u.monthlySalary) : '—'],
    ['Pay day', u.expectedPayDay ? ordinal(u.expectedPayDay) : '—'],
    ['Joined', formatDate(u.createdAt)],
    ['Status', u.disabledAt ? 'Disabled' : 'Active'],
  ];

  return (
    <>
      <PageHeader
        title={fullName(u)}
        crumb={[{ href: '/admin/users', label: 'Manage Users' }]}
        actions={<TestPayinButton user={u} blocker={u.testPayinBlocker} />}
      />
      {u.testPayinBlocker && (
        <p className="-mt-3 mb-6 text-right text-xs text-gray-500">Test pay-ins unavailable: {u.testPayinBlocker.toLowerCase()}</p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Identity" value={<StatusBadge status={u.kycStatus} />} caption={u.kyc[0] ? `${u.kyc[0].idType.toUpperCase()} ${u.kyc[0].idNumberMasked}` : 'Not submitted'} />
        <Kpi
          label="Salary account"
          value={u.salaryAccount ? formatNaira(u.salaryAccount.balance) : '—'}
          caption={u.salaryAccount ? `${u.salaryAccount.bankName} · ${u.salaryAccount.accountNumber}` : 'Not opened'}
        />
        <Kpi label="In wallets" value={formatNaira(u.wallets.totalBalance)} caption={`${u.wallets.items.length} wallets`} />
        <Kpi label="Recipients" value={u.beneficiaries.length} caption={`${u.rules.items.filter((r) => r.active).length} active rules`} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-6">
          <h2 className="mb-4 font-semibold text-gray-900">Profile</h2>
          <dl className="space-y-2 text-sm">
            {profile.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-gray-500">{label}</dt>
                <dd className="text-right font-medium text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="p-6 pb-4 font-semibold text-gray-900">Split rules</h2>
          {u.rules.items.length ? (
            <Table head={['Priority', 'Destination', 'Rule', 'Status']}>
              {u.rules.items.map((r) => (
                <tr key={r.id}>
                  <Td>{r.priority}</Td>
                  <Td>
                    {r.destination.name}
                    <p className="text-xs text-gray-500">{r.destination.type === 'wallet' ? 'Wallet' : r.destination.bankName}</p>
                  </Td>
                  <Td>{r.method === 'fixed' ? formatNaira(r.value) : formatPercent(r.value)}</Td>
                  <Td>
                    <StatusBadge status={r.active ? 'active' : 'paused'} />
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No rules" />
          )}
        </Card>
      </div>

      <Card className="mb-6">
        <h2 className="p-6 pb-4 font-semibold text-gray-900">Pay-ins</h2>
        {u.payins.length ? <PayinsTable items={u.payins} showUser={false} /> : <EmptyState title="No pay-ins yet" />}
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="p-6 pb-4 font-semibold text-gray-900">Split runs</h2>
          {u.runs.length ? (
            <Table head={['Date', 'Trigger', 'Allocated', 'Status', '']}>
              {u.runs.map((run) => (
                <tr key={run.id}>
                  <Td className="text-gray-500">{formatDateTime(run.createdAt)}</Td>
                  <Td className="capitalize">{run.trigger}</Td>
                  <Td>{formatNaira(run.allocatedAmount)}</Td>
                  <Td>
                    <StatusBadge status={run.status} />
                  </Td>
                  <Td>
                    <Link href={`/admin/split-runs/${run.id}`} className="text-brand-500 hover:underline">
                      View
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No split runs yet" />
          )}
        </Card>
        <Card>
          <h2 className="p-6 pb-4 font-semibold text-gray-900">Identity checks</h2>
          {u.kyc.length ? (
            <Table head={['Date', 'ID', 'Provider', 'Step', 'Status']}>
              {u.kyc.map((k) => (
                <tr key={k.id}>
                  <Td className="text-gray-500">{formatDateTime(k.createdAt)}</Td>
                  <Td>
                    {k.idType.toUpperCase()} {k.idNumberMasked}
                  </Td>
                  <Td className="capitalize">{k.provider}</Td>
                  <Td className="capitalize">{k.step}</Td>
                  <Td>
                    <StatusBadge status={k.status} />
                    {k.failureReason && <p className="mt-1 text-xs whitespace-normal text-gray-500">{k.failureReason}</p>}
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No identity checks yet" />
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="p-6 pb-4 font-semibold text-gray-900">Wallets</h2>
          {u.wallets.items.length ? (
            <Table head={['Name', 'Category', 'Balance']}>
              {u.wallets.items.map((w) => (
                <tr key={w.id}>
                  <Td className="font-medium text-gray-900">{w.name}</Td>
                  <Td>{w.category}</Td>
                  <Td>{formatNaira(w.balance)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No wallets" />
          )}
        </Card>
        <Card>
          <h2 className="p-6 pb-4 font-semibold text-gray-900">Recipients</h2>
          {u.beneficiaries.length ? (
            <Table head={['Name', 'Bank', 'Category']}>
              {u.beneficiaries.map((b) => (
                <tr key={b.id}>
                  <Td className="font-medium text-gray-900">{b.nickname || b.accountName}</Td>
                  <Td>
                    {b.bankName}
                    <p className="font-mono text-xs text-gray-500">{b.accountNumber}</p>
                  </Td>
                  <Td>{b.category}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No recipients" />
          )}
        </Card>
      </div>
    </>
  );
}
