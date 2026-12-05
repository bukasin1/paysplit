'use client';

import { ruleAmount } from '@paysplit/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Landmark, Pause, Pencil, Play, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react';
import { useState } from 'react';
import { RuleForm } from '@/components/forms';
import { RunSplitButton } from '@/components/run-split';
import { toast } from '@/components/toast';
import { Badge, Button, Card, EmptyState, ErrorState, FormError, Kpi, Loading, Modal, PageHeader, Table, Td } from '@/components/ui';
import { api } from '@/lib/api';
import { formatNaira, formatPercent } from '@/lib/format';
import type { Profile, Rule, RuleList } from '@/lib/types';

export default function RulesPage() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const [removing, setRemoving] = useState<Rule | null>(null);
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  const salary = profile.data?.monthlySalary ?? 0;

  const refresh = () => {
    client.invalidateQueries({ queryKey: ['rules'] });
    client.invalidateQueries({ queryKey: ['split-preview'] });
  };
  const toggle = useMutation({
    mutationFn: (rule: Rule) => api(`/rules/${rule.id}`, { method: 'PATCH', body: { active: !rule.active } }),
    onSuccess: (_d, rule) => {
      refresh();
      toast(rule.active ? 'Rule paused' : 'Rule resumed');
    },
    onError: (error) => toast(error.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/rules/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh();
      toast('Rule deleted');
      setRemoving(null);
    },
  });

  const active = rules.data?.items.filter((r) => r.active) ?? [];
  const planned = active.reduce((sum, r) => sum + ruleAmount(r.method, r.value, salary), 0);

  return (
    <>
      <PageHeader
        title="Split Rules"
        actions={
          <>
            <RunSplitButton />
            <Button variant="outline" onClick={() => setEditing('new')}>
              <Plus className="size-4" /> New rule
            </Button>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi label="Active rules" value={active.length} caption={`${(rules.data?.items.length ?? 0) - active.length} paused`} />
        <Kpi
          label="Percentage allocated"
          value={formatPercent(rules.data?.totalPercentage ?? 0)}
          caption="Percentages use your full salary"
        />
        <Kpi
          label="Planned per salary"
          value={formatNaira(Math.min(planned, salary))}
          caption={
            planned > salary ? (
              <span className="text-orange-600">Rules exceed your {formatNaira(salary)} salary — lower priorities may be skipped</span>
            ) : (
              `${formatNaira(salary - planned)} stays in your salary account`
            )
          }
        />
      </div>

      <Card>
        {rules.isPending ? (
          <Loading />
        ) : rules.error ? (
          <ErrorState error={rules.error} retry={() => rules.refetch()} />
        ) : !rules.data.items.length ? (
          <EmptyState
            title="No split rules yet"
            body="Create a rule to send a fixed amount or percentage of every salary to a wallet or recipient."
            action={<Button onClick={() => setEditing('new')}>Create a rule</Button>}
          />
        ) : (
          <Table head={['Priority', 'Destination', 'Method', 'Value', 'Per salary', 'Status', '']}>
            {rules.data.items.map((rule) => (
              <tr key={rule.id} className={rule.active ? '' : 'bg-gray-50/60'}>
                <Td>
                  <span className="flex size-7 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold">
                    {rule.priority}
                  </span>
                </Td>
                <Td>
                  <div className="flex items-center gap-2">
                    {rule.destination.type === 'wallet' ? (
                      <WalletIcon className="size-4 text-brand-500" />
                    ) : (
                      <Landmark className="size-4 text-warning" />
                    )}
                    <div>
                      <p className="font-medium text-gray-900">{rule.destination.name}</p>
                      <p className="text-xs text-gray-500">
                        {rule.destination.type === 'wallet' ? 'Wallet' : rule.destination.bankName}
                      </p>
                    </div>
                  </div>
                </Td>
                <Td>{rule.method === 'fixed' ? 'Fixed amount' : 'Percentage'}</Td>
                <Td className="font-medium">{rule.method === 'fixed' ? formatNaira(rule.value) : formatPercent(rule.value)}</Td>
                <Td>{formatNaira(ruleAmount(rule.method, rule.value, salary))}</Td>
                <Td>{rule.active ? <Badge tone="green">Active</Badge> : <Badge>Paused</Badge>}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={rule.active ? 'Pause' : 'Resume'}
                      loading={toggle.isPending && toggle.variables?.id === rule.id}
                      onClick={() => toggle.mutate(rule)}
                    >
                      {rule.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </Button>
                    <Button variant="ghost" size="sm" aria-label="Edit" onClick={() => setEditing(rule)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" size="sm" aria-label="Delete" onClick={() => setRemoving(rule)}>
                      <Trash2 className="size-4 text-danger" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <p className="mt-4 text-xs text-gray-500">
        Rules run from priority 1 upward. A fixed rule that no longer fits in what&apos;s left is skipped, and the rules after it
        still run. Whatever is left stays in your salary account.
      </p>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New split rule' : 'Edit split rule'}>
        {editing && (
          <RuleForm
            rule={editing === 'new' ? undefined : editing}
            salary={salary}
            onDone={() => {
              toast(editing === 'new' ? 'Rule created' : 'Rule updated');
              setEditing(null);
            }}
          />
        )}
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Delete this rule?">
        <p className="text-sm text-gray-600">
          {removing?.destination.name} will stop receiving money from future salaries. Past splits are unaffected.
        </p>
        <FormError error={remove.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => removing && remove.mutate(removing.id)}>
            Delete rule
          </Button>
        </div>
      </Modal>
    </>
  );
}
