'use client';

import { routes } from '@/lib/routes';
/** Building blocks for the admin console: pay-in tables, the test pay-in flow and split-run details. */

import { toKobo } from '@paysplit/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import type { AdminPayin, Person, TestPayin } from '@/lib/admin-types';
import { formatDateTime, formatNaira, formatPercent, fullName } from '@/lib/format';
import type { SplitRunDetail } from '@/lib/types';
import { toast } from './toast';
import { Badge, Button, Field, FormError, Input, Loading, Modal, StatusBadge, Table, Td } from './ui';

/** Name and email, linking to the user's admin page. */
export function Employee({ person }: { person: Person }) {
  return (
    <Link href={routes.admin.user(person.id)} className="block min-w-0 hover:text-brand-500">
      <span className="block truncate text-[#171918]">{fullName(person)}</span>
      <span className="block max-w-48 truncate text-xs text-[#7b7b7b]">{person.email}</span>
    </Link>
  );
}

export function TestBadge() {
  return (
    <Badge tone="orange">
      <FlaskConical className="mr-1 size-3" /> Test
    </Badge>
  );
}

export function PayinsTable({ items, showUser = true }: { items: AdminPayin[]; showUser?: boolean }) {
  return (
    <Table head={[...(showUser ? ['User'] : []), 'Amount', 'Sender', 'Reference', 'Received', 'Split', 'Allocated', '']}>
      {items.map((p) => (
        <tr key={p.id}>
          {showUser && (
            <Td>
              <Link href={routes.admin.user(p.user.id)} className="font-medium text-gray-900 hover:text-brand-500">
                {fullName(p.user)}
              </Link>
              <p className="text-xs text-gray-500">{p.user.email}</p>
            </Td>
          )}
          <Td className="font-semibold text-gray-900">{formatNaira(p.amount)}</Td>
          <Td>{p.senderName ?? '—'}</Td>
          <Td className="font-mono text-xs">{p.providerReference}</Td>
          <Td className="text-gray-500">{formatDateTime(p.paidAt ?? p.createdAt)}</Td>
          <Td>{p.runStatus ? <StatusBadge status={p.runStatus} /> : <span className="text-gray-400">Not run</span>}</Td>
          <Td>{p.allocatedAmount !== null ? formatNaira(p.allocatedAmount) : '—'}</Td>
          <Td className="space-x-2 text-right">
            {p.isTest && <TestBadge />}
            {p.runId && (
              <Link href={routes.admin.splitRun(p.runId)} className="text-sm text-brand-500 hover:underline">
                View split
              </Link>
            )}
          </Td>
        </tr>
      ))}
    </Table>
  );
}

const IN_PROGRESS = ['submitted', 'confirmed'];

/**
 * Sends a sandbox salary payment through the provider's signed-webhook flow, then polls until the
 * pay-in is confirmed and its split has run. Success is only shown once the backend reports it.
 */
export function TestPayinButton({
  user,
  blocker,
  label = 'Send test pay-in',
  size = 'md',
}: {
  user: { id: string; firstName: string; lastName: string };
  blocker: string | null;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [createdId, setCreatedId] = useState<string | null>(null);
  const kobo = toKobo(amount);

  const create = useMutation({
    mutationFn: () =>
      api<TestPayin>('/admin/test-payins', { body: { userId: user.id, amount: kobo, narration: narration || undefined } }),
    onSuccess: (row) => setCreatedId(row.id),
  });
  const status = useQuery({
    queryKey: ['admin', 'test-payin', createdId],
    queryFn: () => api<TestPayin>(`/admin/test-payins/${createdId}`),
    enabled: !!createdId,
    refetchInterval: (q) => (q.state.data && !IN_PROGRESS.includes(q.state.data.status) ? false : 1500),
  });
  const result = status.data;
  const done = result && !IN_PROGRESS.includes(result.status);

  const close = () => {
    setOpen(false);
    if (createdId) client.invalidateQueries({ queryKey: ['admin'] });
    setCreatedId(null);
    setAmount('');
    setNarration('');
    create.reset();
    if (done) toast('Test pay-in processed');
  };

  return (
    <>
      <Button size={size} disabled={!!blocker} title={blocker ?? undefined} onClick={() => setOpen(true)}>
        <FlaskConical className="size-4" /> {label}
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={`Test salary for ${user.firstName} ${user.lastName}`}
        description="Sandbox only. Goes through the same signed webhook, ledger and automatic split as a real salary."
      >
        {!createdId ? (
          <div className="space-y-4">
            <Field label="Amount (₦)" error={amount && !(kobo > 0) ? 'Enter a valid amount' : undefined}>
              {(id) => <Input id={id} inputMode="decimal" placeholder="600,000" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            </Field>
            <Field label="Narration (optional)">
              {(id) => <Input id={id} maxLength={100} placeholder="December salary" value={narration} onChange={(e) => setNarration(e.target.value)} />}
            </Field>
            <FormError error={create.error} />
            <Button className="w-full" disabled={!(kobo > 0)} loading={create.isPending} onClick={() => create.mutate()}>
              Send {kobo > 0 ? formatNaira(kobo) : ''}
            </Button>
          </div>
        ) : !done ? (
          <div className="py-4">
            <Loading label={result?.status === 'confirmed' ? 'Pay-in confirmed, running the split…' : 'Waiting for the provider to confirm…'} />
            {status.error && <FormError error={status.error} />}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Split status</span>
              <StatusBadge status={result.status} />
            </div>
            {result.run && <RunSummary run={result.run} />}
            <div className="flex justify-end gap-2">
              {result.runId && (
                <Link href={routes.admin.splitRun(result.runId)} onClick={close} className="self-center text-sm text-brand-500 hover:underline">
                  Open split details
                </Link>
              )}
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function RunSummary({ run }: { run: SplitRunDetail }) {
  return (
    <div className="grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-4 text-sm">
      {(
        [
          ['Salary', run.baseAmount],
          ['Allocated', run.allocatedAmount],
          ['Remainder', run.remainderAmount],
        ] as const
      ).map(([label, value]) => (
        <div key={label}>
          <p className="text-xs text-gray-500">{label}</p>
          <p className="font-semibold text-gray-900">{formatNaira(value)}</p>
        </div>
      ))}
    </div>
  );
}

export function RunItems({ run }: { run: SplitRunDetail }) {
  const items = [...run.items].sort((a, b) => a.rule.priority - b.rule.priority);
  return (
    <Table head={['Priority', 'Destination', 'Rule', 'Requested', 'Allocated', 'Status', 'Transfer']}>
      {items.map((item) => (
        <tr key={item.id}>
          <Td>{item.rule.priority}</Td>
          <Td className="font-medium text-gray-900">
            {item.rule.destinationName}
            <p className="text-xs font-normal text-gray-500">{item.walletId ? 'Wallet' : 'Bank transfer'}</p>
          </Td>
          <Td>{item.rule.method === 'fixed' ? formatNaira(item.rule.value) : formatPercent(item.rule.value)}</Td>
          <Td>{formatNaira(item.requestedAmount)}</Td>
          <Td className="font-semibold">{formatNaira(item.amount)}</Td>
          <Td>
            <StatusBadge status={item.status} />
            {item.reason && <p className="mt-1 max-w-56 text-xs whitespace-normal text-gray-500">{item.reason}</p>}
          </Td>
          <Td>
            {item.transfer ? (
              <>
                <StatusBadge status={item.transfer.status} />
                <p className="mt-1 font-mono text-xs text-gray-500">{item.transfer.reference}</p>
                {item.transfer.failureReason && <p className="text-xs text-danger">{item.transfer.failureReason}</p>}
              </>
            ) : (
              <span className="text-gray-400">—</span>
            )}
          </Td>
        </tr>
      ))}
    </Table>
  );
}
