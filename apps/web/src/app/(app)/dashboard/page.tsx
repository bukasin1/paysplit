'use client';

import { ruleAmount } from '@paysplit/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { RunSplitButton } from '@/components/run-split';
import { SalaryAccountDetails, useSalaryAccount } from '@/components/salary-account-card';
import { TransactionsTable } from '@/components/transactions-table';
import { ButtonLink, Card, EmptyState, ErrorState, Kpi, Loading, StatusBadge } from '@/components/ui';
import { WalletCard } from '@/components/wallet-card';
import { api } from '@/lib/api';
import { formatDate, formatNaira, formatPercent, ordinal, WALLET_COLORS } from '@/lib/format';
import { useMe } from '@/lib/session';
import type { Page, Profile, RuleList, SplitRun, Transaction, Wallet } from '@/lib/types';

function nextPayDay(day: number) {
  const now = new Date();
  const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  let date = new Date(now.getFullYear(), now.getMonth(), Math.min(day, lastDay(now.getFullYear(), now.getMonth())));
  if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    const y = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    const m = (now.getMonth() + 1) % 12;
    date = new Date(y, m, Math.min(day, lastDay(y, m)));
  }
  return date;
}

export default function DashboardPage() {
  const { data: me } = useMe();
  const account = useSalaryAccount();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[]; totalBalance: number }>('/wallets') });
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });
  const runs = useQuery({ queryKey: ['split-runs'], queryFn: () => api<SplitRun[]>('/splits/runs') });
  const transactions = useQuery({
    queryKey: ['transactions', 'recent'],
    queryFn: () => api<Page<Transaction>>('/transactions?limit=6'),
  });

  const salary = profile.data?.monthlySalary ?? 0;
  const activeRules = rules.data?.items.filter((r) => r.active) ?? [];
  const lastRun = runs.data?.[0];

  return (
    <div className="space-y-8">
      <section className="hero-glow -mx-4 -mt-8 px-4 pt-10 pb-24 text-white sm:-mx-6 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-gray-400">Welcome back, {me?.firstName}</p>
            <p className="mt-3 text-sm text-gray-300">Salary account balance</p>
            <p className="mt-1 text-4xl font-light tracking-tight">
              {account.data ? formatNaira(account.data.balance) : account.isPending ? '—' : formatNaira(0)}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <SalaryAccountDetails account={account.data} />
            <RunSplitButton />
          </div>
        </div>
      </section>

      <div className="-mt-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total in wallets" value={formatNaira(wallets.data?.totalBalance ?? 0)} caption={`${wallets.data?.items.length ?? 0} wallets`} />
        <Kpi label="Monthly salary" value={formatNaira(salary)} caption={profile.data?.employerName ?? ''} />
        <Kpi
          label="Next pay day"
          value={profile.data?.expectedPayDay ? formatDate(nextPayDay(profile.data.expectedPayDay)) : '—'}
          caption={profile.data?.expectedPayDay ? `Usually the ${ordinal(profile.data.expectedPayDay)}` : ''}
        />
        <Kpi
          label="Last split"
          value={lastRun ? formatNaira(lastRun.allocatedAmount) : 'None yet'}
          caption={lastRun ? formatDate(lastRun.createdAt) : 'Runs when salary arrives'}
          extra={lastRun && <StatusBadge status={lastRun.status} />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-gray-900">Salary partition</h2>
              <p className="text-sm text-gray-500">How your next {formatNaira(salary)} salary will be split</p>
            </div>
            <Link href="/rules" className="text-sm text-brand-500 hover:underline">
              Manage rules
            </Link>
          </div>
          {rules.isPending ? (
            <Loading />
          ) : !activeRules.length ? (
            <EmptyState
              title="No active split rules"
              body="Rules decide where your salary goes the moment it lands."
              action={<ButtonLink href="/rules">Create a rule</ButtonLink>}
            />
          ) : (
            <Partition salary={salary} rules={activeRules} />
          )}
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-gray-900">Recent split runs</h2>
          {runs.isPending ? (
            <Loading />
          ) : !runs.data?.length ? (
            <EmptyState title="No splits yet" body="Your first split runs automatically when salary arrives." />
          ) : (
            <ul className="mt-4 divide-y divide-gray-100">
              {runs.data.slice(0, 5).map((run) => (
                <li key={run.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium text-gray-900">{formatNaira(run.allocatedAmount)} split</p>
                    <p className="text-xs text-gray-500">
                      {formatDate(run.createdAt)} · {run.trigger === 'automatic' ? 'On salary' : 'Manual'}
                    </p>
                  </div>
                  <StatusBadge status={run.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">My wallets</h2>
          <Link href="/wallets" className="flex items-center gap-1 text-sm text-brand-500 hover:underline">
            View all <ArrowRight className="size-4" />
          </Link>
        </div>
        {wallets.error ? (
          <ErrorState error={wallets.error} retry={() => wallets.refetch()} />
        ) : wallets.isPending ? (
          <Loading />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {wallets.data.items.slice(0, 3).map((w) => (
              <WalletCard key={w.id} wallet={w} />
            ))}
            <Link
              href="/wallets"
              className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 text-sm text-gray-500 hover:border-brand-300 hover:text-brand-500"
            >
              <Plus className="size-5" /> New wallet
            </Link>
          </div>
        )}
      </section>

      <Card>
        <div className="flex items-center justify-between p-6 pb-4">
          <h2 className="font-semibold text-gray-900">Recent activity</h2>
          <Link href="/transactions" className="flex items-center gap-1 text-sm text-brand-500 hover:underline">
            View all <ArrowRight className="size-4" />
          </Link>
        </div>
        {transactions.isPending ? (
          <Loading />
        ) : transactions.error ? (
          <ErrorState error={transactions.error} retry={() => transactions.refetch()} />
        ) : !transactions.data.items.length ? (
          <EmptyState title="No transactions yet" body="Salary arrivals, wallet moves and transfers will appear here." />
        ) : (
          <TransactionsTable items={transactions.data.items} />
        )}
      </Card>
    </div>
  );
}

function Partition({ salary, rules }: { salary: number; rules: RuleList['items'] }) {
  const slices: { rule: RuleList['items'][number]; amount: number; color: string }[] = [];
  let remaining = salary;
  for (const [i, rule] of rules.entries()) {
    const requested = ruleAmount(rule.method, rule.value, salary);
    const amount = rule.method === 'fixed' && requested > remaining ? 0 : Math.min(requested, remaining);
    remaining -= amount;
    slices.push({ rule, amount, color: WALLET_COLORS[i % WALLET_COLORS.length] });
  }
  const pct = (n: number) => (salary > 0 ? (n / salary) * 100 : 0);

  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-gray-100">
        {slices.map((s) => (
          <div key={s.rule.id} style={{ width: `${pct(s.amount)}%`, background: s.color }} title={s.rule.destination.name} />
        ))}
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {slices.map((s) => (
          <li key={s.rule.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="truncate text-gray-700">{s.rule.destination.name}</span>
              <span className="text-xs text-gray-400">
                {s.rule.method === 'fixed' ? 'fixed' : formatPercent(s.rule.value)}
              </span>
            </span>
            <span className={s.amount ? 'font-medium text-gray-900' : 'text-xs text-orange-600'}>
              {s.amount ? formatNaira(s.amount) : 'Skipped: not enough left'}
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-gray-300" />
            <span className="text-gray-700">Stays in salary account</span>
          </span>
          <span className="font-medium text-gray-900">{formatNaira(remaining)}</span>
        </li>
      </ul>
    </div>
  );
}
