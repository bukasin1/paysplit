'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { PayinsTable } from '@/components/admin';
import { Card, EmptyState, ErrorState, Kpi, Loading, PageHeader, StatusBadge, Table, Td } from '@/components/ui';
import { api } from '@/lib/api';
import type { Overview } from '@/lib/admin-types';
import { formatDate, formatNaira, fullName } from '@/lib/format';

export default function OverviewPage() {
  const overview = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api<Overview>('/admin/overview') });
  if (overview.isPending) return <Loading />;
  if (overview.error) return <ErrorState error={overview.error} retry={() => overview.refetch()} />;
  const o = overview.data;

  return (
    <>
      <PageHeader title="Overview" />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Customers" value={o.users.total} caption={`${o.users.pendingVerification} awaiting verification`} />
        <Kpi label="Verified" value={o.users.verified} caption="Eligible for salary accounts" />
        <Kpi label="Salary received" value={formatNaira(o.salary.total)} caption={`${o.salary.count} pay-ins`} />
        <Kpi label="Paid customers" value={o.salary.recipients} caption="Received at least one salary" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between p-6 pb-4">
            <h2 className="font-semibold text-gray-900">Newest customers</h2>
            <Link href="/admin/users" className="text-sm text-brand-500 hover:underline">
              View all
            </Link>
          </div>
          {o.recentUsers.length ? (
            <Table head={['Name', 'Identity', 'Joined']}>
              {o.recentUsers.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <Link href={`/admin/users/${u.id}`} className="font-medium text-gray-900 hover:text-brand-500">
                      {fullName(u)}
                    </Link>
                    <p className="text-xs text-gray-500">{u.email}</p>
                  </Td>
                  <Td>
                    <StatusBadge status={u.kycStatus} />
                  </Td>
                  <Td className="text-gray-500">{formatDate(u.createdAt)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No customers yet" />
          )}
        </Card>
        <Card>
          <div className="flex items-center justify-between p-6 pb-4">
            <h2 className="font-semibold text-gray-900">Latest pay-ins</h2>
            <Link href="/admin/payins" className="text-sm text-brand-500 hover:underline">
              View all
            </Link>
          </div>
          {o.recentPayins.length ? (
            <PayinsTable items={o.recentPayins} />
          ) : (
            <EmptyState title="No pay-ins yet" body="Send a test pay-in from a verified customer's page." />
          )}
        </Card>
      </div>
    </>
  );
}
