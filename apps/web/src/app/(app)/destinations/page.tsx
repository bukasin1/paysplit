'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BeneficiaryForm } from '@/components/forms';
import { toast } from '@/components/toast';
import { Badge, Button, Card, EmptyState, ErrorState, FormError, Input, Loading, Modal, PageHeader, Table, Td } from '@/components/ui';
import { WalletCard } from '@/components/wallet-card';
import { api } from '@/lib/api';
import { formatDate, formatNaira, formatPercent } from '@/lib/format';
import type { Beneficiary, RuleList, Wallet } from '@/lib/types';

export default function DestinationsPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Beneficiary | 'new' | null>(null);
  const [removing, setRemoving] = useState<Beneficiary | null>(null);
  const beneficiaries = useQuery({ queryKey: ['beneficiaries'], queryFn: () => api<Beneficiary[]>('/beneficiaries') });
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[] }>('/wallets') });
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });

  const archive = useMutation({
    mutationFn: (id: string) => api(`/beneficiaries/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['beneficiaries'] });
      client.invalidateQueries({ queryKey: ['rules'] });
      toast('Recipient removed');
      setRemoving(null);
    },
  });

  const ruleFor = (id: string) => rules.data?.items.find((r) => r.destination.type === 'beneficiary' && r.destination.id === id);
  const q = search.trim().toLowerCase();
  const list = beneficiaries.data?.filter((b) =>
    [b.accountName, b.nickname, b.bankName, b.accountNumber, b.category].some((v) => v?.toLowerCase().includes(q)),
  );

  return (
    <>
      <PageHeader
        title="Destinations"
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> Add recipient
          </Button>
        }
      />

      <Card className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <h2 className="font-semibold text-gray-900">Recipients</h2>
            <p className="text-sm text-gray-500">Bank accounts you send part of your salary to.</p>
          </div>
          <Input className="max-w-64" placeholder="Search recipients" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {beneficiaries.isPending ? (
          <Loading />
        ) : beneficiaries.error ? (
          <ErrorState error={beneficiaries.error} retry={() => beneficiaries.refetch()} />
        ) : !list?.length ? (
          <EmptyState
            title={q ? 'No recipients match your search' : 'No recipients yet'}
            body={q ? undefined : 'Add family, landlords or bills you pay every month.'}
            action={!q && <Button onClick={() => setEditing('new')}>Add a recipient</Button>}
          />
        ) : (
          <Table head={['Name', 'Bank', 'Category', 'Split rule', 'Added', '']}>
            {list.map((b) => {
              const rule = ruleFor(b.id);
              return (
                <tr key={b.id}>
                  <Td>
                    <p className="font-medium text-gray-900">{b.nickname || b.accountName}</p>
                    {b.nickname && <p className="text-xs text-gray-500">{b.accountName}</p>}
                  </Td>
                  <Td>
                    {b.bankName}
                    <p className="font-mono text-xs text-gray-500">{b.accountNumber}</p>
                  </Td>
                  <Td>
                    <Badge tone="blue">{b.category}</Badge>
                  </Td>
                  <Td>
                    {rule ? (
                      <span className={rule.active ? '' : 'text-gray-400'}>
                        {rule.method === 'fixed' ? formatNaira(rule.value) : formatPercent(rule.value)}
                        {!rule.active && ' (paused)'}
                      </span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </Td>
                  <Td className="text-gray-500">{formatDate(b.createdAt)}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" aria-label="Edit" onClick={() => setEditing(b)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => setRemoving(b)}>
                        <Trash2 className="size-4 text-danger" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <h2 className="mb-4 font-semibold text-gray-900">Wallets</h2>
      {wallets.data?.items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {wallets.data.items.map((w) => (
            <WalletCard key={w.id} wallet={w} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No wallets yet" body="Create one from My Wallets." />
        </Card>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add recipient' : 'Edit recipient'}>
        {editing && (
          <BeneficiaryForm
            beneficiary={editing === 'new' ? undefined : editing}
            onDone={() => {
              toast(editing === 'new' ? 'Recipient added' : 'Recipient updated');
              setEditing(null);
            }}
          />
        )}
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Remove recipient?">
        <p className="text-sm text-gray-600">
          {removing?.nickname || removing?.accountName} will no longer receive splits and their rule will be removed. Transfers
          already in progress will still complete.
        </p>
        <FormError error={archive.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={archive.isPending} onClick={() => removing && archive.mutate(removing.id)}>
            Remove
          </Button>
        </div>
      </Modal>
    </>
  );
}
