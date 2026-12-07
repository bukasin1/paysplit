'use client';

import { routes } from '@/lib/routes';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PayinsTable } from '@/components/admin';
import { Card, EmptyState, ErrorState, Loading, PageHeader, Pager, Segmented, StatusBadge, Table, Td } from '@/components/ui';
import { api } from '@/lib/api';
import type { AdminPayin, Paged, TestPayin } from '@/lib/admin-types';
import { formatDateTime, formatNaira, fullName } from '@/lib/format';

export default function PayinsPage() {
  const [tab, setTab] = useState<'all' | 'test'>('all');
  const [page, setPage] = useState(1);
  const path = tab === 'all' ? '/admin/payins' : '/admin/test-payins';
  const list = useQuery({
    queryKey: ['admin', tab, page],
    queryFn: () => api<Paged<AdminPayin | TestPayin>>(`${path}?page=${page}`),
    // Keep the old page while paging, but never show one tab's rows in the other tab's table.
    placeholderData: (previous, query) => (query?.queryKey[1] === tab ? keepPreviousData(previous) : undefined),
  });

  return (
    <>
      <PageHeader
        title="Pay-ins"
        actions={
          <Segmented
            value={tab}
            onChange={(t) => {
              setTab(t);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All salary pay-ins' },
              { value: 'test', label: 'Test pay-ins' },
            ]}
          />
        }
      />
      <Card>
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorState error={list.error} retry={() => list.refetch()} />
        ) : !list.data.items.length ? (
          <EmptyState
            title="No pay-ins yet"
            body="Open a verified customer from Manage Users and send a test pay-in."
          />
        ) : (
          <>
            {tab === 'all' ? <PayinsTable items={list.data.items as AdminPayin[]} /> : <TestPayinsTable items={list.data.items as TestPayin[]} />}
            <Pager page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function TestPayinsTable({ items }: { items: TestPayin[] }) {
  return (
    <Table head={['User', 'Amount', 'Sent by', 'Reference', 'Sent', 'Status', '']}>
      {items.map((t) => (
        <tr key={t.id}>
          <Td>
            <Link href={routes.admin.user(t.user.id)} className="font-medium text-gray-900 hover:text-brand-500">
              {fullName(t.user)}
            </Link>
            <p className="text-xs text-gray-500">{t.user.email}</p>
          </Td>
          <Td className="font-semibold text-gray-900">{formatNaira(t.amount)}</Td>
          <Td>{fullName(t.admin)}</Td>
          <Td className="font-mono text-xs">{t.providerReference}</Td>
          <Td className="text-gray-500">{formatDateTime(t.createdAt)}</Td>
          <Td>
            <StatusBadge status={t.status} />
          </Td>
          <Td>
            {t.runId && (
              <Link href={routes.admin.splitRun(t.runId)} className="text-brand-500 hover:underline">
                View split
              </Link>
            )}
          </Td>
        </tr>
      ))}
    </Table>
  );
}
