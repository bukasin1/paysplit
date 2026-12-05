'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader, Table, Td } from '@/components/ui';
import { api } from '@/lib/api';
import type { AuditEntry } from '@/lib/admin-types';
import { formatDateTime, fullName } from '@/lib/format';

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ['admin', 'audit', page],
    queryFn: () => api<{ items: AuditEntry[]; page: number; pageSize: number }>(`/admin/audit-logs?page=${page}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Audit log" />
      <Card>
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorState error={list.error} retry={() => list.refetch()} />
        ) : !list.data.items.length ? (
          <EmptyState title="Nothing recorded yet" />
        ) : (
          <>
            <Table head={['When', 'Actor', 'Action', 'Target', 'Details', 'IP']}>
              {list.data.items.map(({ log, actor }) => (
                <tr key={log.id}>
                  <Td className="text-gray-500">{formatDateTime(log.createdAt)}</Td>
                  <Td>
                    {actor ? fullName(actor) : 'System'}
                    <p className="text-xs text-gray-500">
                      <Badge tone={log.actorRole === 'admin' ? 'blue' : 'gray'}>{log.actorRole}</Badge>
                    </p>
                  </Td>
                  <Td className="font-mono text-xs">{log.action}</Td>
                  <Td className="text-xs">
                    {log.targetType ? (
                      <>
                        {log.targetType}
                        <p className="font-mono text-gray-400">{log.targetId}</p>
                      </>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td className="max-w-72 truncate font-mono text-xs text-gray-500" title={JSON.stringify(log.metadata)}>
                    {log.metadata ? JSON.stringify(log.metadata) : '—'}
                  </Td>
                  <Td className="text-xs text-gray-500">{log.ip ?? '—'}</Td>
                </tr>
              ))}
            </Table>
            <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Newer
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={list.data.items.length < list.data.pageSize}
                onClick={() => setPage(page + 1)}
              >
                Older
              </Button>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
