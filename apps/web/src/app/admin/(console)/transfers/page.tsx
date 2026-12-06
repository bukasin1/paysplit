'use client';

import { routes } from '@/lib/routes';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from '@/components/toast';
import { Button, Card, EmptyState, ErrorState, Loading, PageHeader, Pager, Select, StatusBadge, Table, Td } from '@/components/ui';
import { api, qs } from '@/lib/api';
import type { AdminTransfer, Paged } from '@/lib/admin-types';
import { formatDateTime, formatNaira, fullName } from '@/lib/format';

export default function TransfersPage() {
  const client = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ['admin', 'transfers', status, page],
    queryFn: () => api<Paged<AdminTransfer>>(`/admin/transfers${qs({ status, page })}`),
    placeholderData: keepPreviousData,
  });
  const reconcile = useMutation({
    mutationFn: () => api('/admin/transfers/reconcile', { method: 'POST' }),
    onSuccess: () => {
      toast('Pending transfers are being re-checked with the provider');
      setTimeout(() => client.invalidateQueries({ queryKey: ['admin', 'transfers'] }), 3000);
    },
    onError: (error) => toast(error.message, 'error'),
  });

  return (
    <>
      <PageHeader
        title="Transfers"
        actions={
          <>
            <Select
              aria-label="Status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {['pending', 'successful', 'failed', 'reversed'].map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s}
                </option>
              ))}
            </Select>
            <Button variant="outline" loading={reconcile.isPending} onClick={() => reconcile.mutate()}>
              <RefreshCw className="size-4" /> Reconcile pending
            </Button>
          </>
        }
      />
      <Card>
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorState error={list.error} retry={() => list.refetch()} />
        ) : !list.data.items.length ? (
          <EmptyState title="No transfers" body="Bank transfers appear here when a split sends money to a recipient." />
        ) : (
          <>
            <Table head={['Customer', 'Recipient', 'Amount', 'Reference', 'Created', 'Status']}>
              {list.data.items.map(({ transfer: t, user, beneficiary }) => (
                <tr key={t.id}>
                  <Td>
                    <Link href={routes.admin.user(user.id)} className="font-medium text-gray-900 hover:text-brand-500">
                      {fullName(user)}
                    </Link>
                  </Td>
                  <Td>
                    {beneficiary.accountName}
                    <p className="text-xs text-gray-500">
                      {beneficiary.bankName} · {beneficiary.accountNumber}
                    </p>
                  </Td>
                  <Td className="font-semibold">{formatNaira(t.amount)}</Td>
                  <Td className="font-mono text-xs">{t.reference}</Td>
                  <Td className="text-gray-500">{formatDateTime(t.createdAt)}</Td>
                  <Td>
                    <StatusBadge status={t.status} />
                    {t.failureReason && <p className="mt-1 max-w-56 text-xs whitespace-normal text-danger">{t.failureReason}</p>}
                  </Td>
                </tr>
              ))}
            </Table>
            <Pager page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
