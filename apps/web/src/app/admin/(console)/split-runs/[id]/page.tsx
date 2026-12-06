'use client';

import { routes } from '@/lib/routes';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { RunItems, RunSummary } from '@/components/admin';
import { Card, ErrorState, Loading, PageHeader, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { SplitRunDetail } from '@/lib/types';

export default function SplitRunPage() {
  const { id } = useParams<{ id: string }>();
  const run = useQuery({
    queryKey: ['admin', 'split-run', id],
    queryFn: () => api<SplitRunDetail>(`/admin/split-runs/${id}`),
    // Keep watching while bank transfers are still settling.
    refetchInterval: (q) => (q.state.data?.status === 'pending' ? 5000 : false),
  });
  if (run.isPending) return <Loading />;
  if (run.error) return <ErrorState error={run.error} retry={() => run.refetch()} />;
  const r = run.data;

  return (
    <>
      <PageHeader
        title="Split run"
        crumb={[
          { href: routes.admin.payins, label: 'Pay-ins' },
          { href: routes.admin.user(r.userId), label: 'Customer' },
        ]}
        actions={<StatusBadge status={r.status} />}
      />
      <p className="-mt-3 mb-6 text-sm text-gray-500">
        {r.trigger === 'automatic' ? 'Automatic split after salary arrived' : 'Manual split'} · {formatDateTime(r.createdAt)}
        {r.completedAt && ` · completed ${formatDateTime(r.completedAt)}`}
      </p>
      <div className="mb-6">
        <RunSummary run={r} />
      </div>
      <Card>
        <h2 className="p-6 pb-4 font-semibold text-gray-900">Allocations in priority order</h2>
        <RunItems run={r} />
      </Card>
      <p className="mt-4 font-mono text-xs text-gray-400">Run {r.id}</p>
    </>
  );
}
