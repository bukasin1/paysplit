'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { TransactionsTable } from '@/components/transactions-table';
import { Button, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Select } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { TRANSACTION_LABELS } from '@/lib/format';
import type { Beneficiary, Page, Transaction, Wallet } from '@/lib/types';

export default function TransactionsPage() {
  const [type, setType] = useState('');
  const [destination, setDestination] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[] }>('/wallets') });
  const beneficiaries = useQuery({ queryKey: ['beneficiaries'], queryFn: () => api<Beneficiary[]>('/beneficiaries') });

  const [kind, id] = destination.split(':');
  const filters = {
    type,
    walletId: kind === 'wallet' ? id : undefined,
    beneficiaryId: kind === 'beneficiary' ? id : undefined,
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
  };
  const list = useInfiniteQuery({
    queryKey: ['transactions', filters],
    queryFn: ({ pageParam }) => api<Page<Transaction>>(`/transactions${qs({ ...filters, cursor: pageParam, limit: 30 })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader
        title="Transactions"
        actions={
          <a
            href={`/api/transactions/statement.csv${qs(filters)}`}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-gray-300 bg-white px-5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            <Download className="size-4" /> Export CSV
          </a>
        }
      />
      <Card>
        <div className="grid gap-3 border-b border-gray-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {Object.entries(TRANSACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select aria-label="Wallet or recipient" value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">All wallets & recipients</option>
            <optgroup label="Wallets">
              {wallets.data?.items.map((w) => (
                <option key={w.id} value={`wallet:${w.id}`}>
                  {w.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Recipients">
              {beneficiaries.data?.map((b) => (
                <option key={b.id} value={`beneficiary:${b.id}`}>
                  {b.nickname || b.accountName}
                </option>
              ))}
            </optgroup>
          </Select>
          <Input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorState error={list.error} retry={() => list.refetch()} />
        ) : !items.length ? (
          <EmptyState title="No transactions found" body="Try changing the filters, or wait for your next salary." />
        ) : (
          <>
            <TransactionsTable items={items} />
            {list.hasNextPage && (
              <div className="border-t border-gray-100 p-4 text-center">
                <Button variant="outline" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}
