'use client';

import { toKobo } from '@paysplit/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, Pencil, Trash2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { WalletForm } from '@/components/forms';
import { toast } from '@/components/toast';
import { Button, Card, EmptyState, ErrorState, Field, FormError, Input, Kpi, Loading, Modal, PageHeader, Table, Td } from '@/components/ui';
import { api, newIdempotencyKey } from '@/lib/api';
import { formatDateTime, formatNaira, TRANSACTION_LABELS } from '@/lib/format';
import type { WalletDetail } from '@/lib/types';

export default function WalletPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const [modal, setModal] = useState<'edit' | 'withdraw' | 'archive' | null>(null);
  const wallet = useQuery({ queryKey: ['wallets', id], queryFn: () => api<WalletDetail>(`/wallets/${id}`) });

  const archive = useMutation({
    mutationFn: () => api(`/wallets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['wallets'] });
      client.invalidateQueries({ queryKey: ['rules'] });
      toast('Wallet archived');
      router.replace('/wallets');
    },
  });

  if (wallet.isPending) return <Loading />;
  if (wallet.error) return <ErrorState error={wallet.error} retry={() => wallet.refetch()} />;
  const w = wallet.data;
  const progress = w.targetAmount ? Math.min(100, (w.balance / w.targetAmount) * 100) : null;

  return (
    <>
      <PageHeader
        title={w.name}
        crumb={[{ href: '/wallets', label: 'My Wallets' }]}
        actions={
          <>
            <Button variant="outline" onClick={() => setModal('edit')}>
              <Pencil className="size-4" /> Edit
            </Button>
            <Button variant="outline" onClick={() => setModal('archive')}>
              <Trash2 className="size-4" /> Archive
            </Button>
            <Button disabled={w.balance <= 0} onClick={() => setModal('withdraw')}>
              <ArrowDownToLine className="size-4" /> Move to salary account
            </Button>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi label="Balance" value={formatNaira(w.balance)} caption={w.category} />
        <Kpi label="Savings goal" value={w.targetAmount ? formatNaira(w.targetAmount) : 'Not set'} caption={progress !== null ? `${Math.floor(progress)}% reached` : ''} />
        <Kpi label="Description" value={<span className="text-base font-normal">{w.description || '—'}</span>} />
      </div>
      {progress !== null && (
        <div className="mb-6 h-2 rounded-full bg-gray-100">
          <div className="h-2 rounded-full" style={{ width: `${progress}%`, background: w.color ?? '#33A7F5' }} />
        </div>
      )}
      <Card>
        <h2 className="p-6 pb-4 font-semibold text-gray-900">Activity</h2>
        {w.activity.length ? (
          <Table head={['Description', 'Type', 'Date', 'Amount']}>
            {w.activity.map((a) => (
              <tr key={a.id}>
                <Td className="max-w-80 truncate">{a.description}</Td>
                <Td>{TRANSACTION_LABELS[a.type] ?? a.type}</Td>
                <Td className="text-gray-500">{formatDateTime(a.createdAt)}</Td>
                <Td className={a.amount > 0 ? 'font-semibold text-green-600' : 'font-semibold text-danger'}>
                  {a.amount > 0 ? '+' : '−'}
                  {formatNaira(Math.abs(a.amount))}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No activity yet" body="Money arrives here when a split rule funds this wallet." />
        )}
      </Card>

      <Modal open={modal === 'edit'} onClose={() => setModal(null)} title="Edit wallet">
        <WalletForm
          wallet={w}
          onDone={() => {
            client.invalidateQueries({ queryKey: ['wallets', id] });
            setModal(null);
          }}
        />
      </Modal>
      <Modal open={modal === 'withdraw'} onClose={() => setModal(null)} title="Move to salary account" description={`Available: ${formatNaira(w.balance)}`}>
        <WithdrawForm wallet={w} onDone={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'archive'} onClose={() => setModal(null)} title="Archive this wallet?">
        <p className="text-sm text-gray-600">
          Its split rule will stop. {w.balance > 0 && 'Move the balance to your salary account first — wallets with money in them cannot be archived.'}
        </p>
        <FormError error={archive.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setModal(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={archive.isPending} onClick={() => archive.mutate()}>
            Archive wallet
          </Button>
        </div>
      </Modal>
    </>
  );
}

function WithdrawForm({ wallet, onDone }: { wallet: WalletDetail; onDone: () => void }) {
  const client = useQueryClient();
  const [amount, setAmount] = useState('');
  const [key] = useState(newIdempotencyKey);
  const kobo = toKobo(amount);
  const valid = kobo > 0 && kobo <= wallet.balance;
  const withdraw = useMutation({
    mutationFn: () => api(`/wallets/${wallet.id}/withdraw`, { body: { amount: kobo }, idempotencyKey: key }),
    onSuccess: () => {
      for (const k of ['wallets', 'salary-account', 'transactions']) client.invalidateQueries({ queryKey: [k] });
      toast(`${formatNaira(kobo)} moved to your salary account`);
      onDone();
    },
  });
  return (
    <div className="space-y-4">
      <Field label="Amount (₦)" error={amount && !valid ? 'Enter an amount up to the wallet balance' : undefined}>
        {(id) => <Input id={id} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
      </Field>
      <button type="button" className="text-xs text-brand-500 hover:underline" onClick={() => setAmount(String(wallet.balance / 100))}>
        Use full balance
      </button>
      <FormError error={withdraw.error} />
      <Button className="w-full" disabled={!valid} loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
        Move {valid ? formatNaira(kobo) : ''}
      </Button>
    </div>
  );
}
