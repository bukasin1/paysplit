'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { Badge, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Pager, Select, StatusBadge, Table, Td } from '@/components/ui';
import { api, qs } from '@/lib/api';
import type { AdminUserRow, Paged } from '@/lib/admin-types';
import { formatDate, formatNaira, fullName } from '@/lib/format';

const KYC_FILTERS = ['not_started', 'in_progress', 'pending_review', 'action_required', 'approved', 'rejected'];

export default function UsersPage() {
  const [search, setSearch] = useState('');
  const [kycStatus, setKycStatus] = useState('');
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const users = useQuery({
    queryKey: ['admin', 'users', term, kycStatus, page],
    queryFn: () => api<Paged<AdminUserRow>>(`/admin/users${qs({ search: term || undefined, kycStatus, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Manage Users" />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-gray-100 p-4">
          <Input
            className="max-w-xs"
            placeholder="Search name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            className="max-w-56"
            aria-label="Identity status"
            value={kycStatus}
            onChange={(e) => {
              setKycStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All identity statuses</option>
            {KYC_FILTERS.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll('_', ' ')}
              </option>
            ))}
          </Select>
        </div>
        {users.isPending ? (
          <Loading />
        ) : users.error ? (
          <ErrorState error={users.error} retry={() => users.refetch()} />
        ) : !users.data.items.length ? (
          <EmptyState title="No users found" />
        ) : (
          <>
            <Table head={['Name', 'Identity', 'Salary account', 'Salary received', 'Joined', 'Test pay-in']}>
              {users.data.items.map((u) => (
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
                  <Td>{u.accountNumber ? <span className="font-mono text-xs">{u.accountNumber}</span> : <span className="text-gray-400">—</span>}</Td>
                  <Td>{formatNaira(u.totalSalary)}</Td>
                  <Td className="text-gray-500">{formatDate(u.createdAt)}</Td>
                  <Td>
                    {u.testPayinBlocker ? (
                      <span className="text-xs text-gray-500">{u.testPayinBlocker}</span>
                    ) : (
                      <Badge tone="green">Eligible</Badge>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
            <Pager page={users.data.page} pageSize={users.data.pageSize} total={users.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
