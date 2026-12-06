'use client';

import { ruleAmount } from '@paysplit/shared';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { ArrowUp, ChevronRight, Download, Eye, EyeOff, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RunSplitButton } from '@/components/run-split';
import { useSalaryAccount } from '@/components/salary-account-card';
import { ButtonLink, EmptyState, ErrorState, Loading, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatNaira, TRANSACTION_LABELS, WALLET_COLORS } from '@/lib/format';
import { useMe } from '@/lib/session';
import type { Notification, Page, Profile, Rule, RuleList, Transaction, Wallet } from '@/lib/types';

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

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
};

/** Splits the expected salary by the active rules in priority order, as the split engine does. */
function partition(salary: number, rules: Rule[]) {
  let remaining = salary;
  const totals = { wallet: 0, beneficiary: 0 };
  for (const rule of rules) {
    const requested = ruleAmount(rule.method, rule.value, salary);
    const amount = rule.method === 'fixed' && requested > remaining ? 0 : Math.min(requested, remaining);
    remaining -= amount;
    totals[rule.destination.type] += amount;
  }
  return { ...totals, allocated: salary - remaining, remaining };
}

const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default function DashboardPage() {
  const { data: me } = useMe();
  const account = useSalaryAccount();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/me/profile') });
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api<{ items: Wallet[]; totalBalance: number }>('/wallets'),
  });
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<RuleList>('/rules') });
  const transactions = useQuery({
    queryKey: ['transactions', 'dashboard'],
    queryFn: () => api<Page<Transaction>>('/transactions?limit=100'),
  });
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ items: Notification[]; unread: number }>('/notifications'),
  });

  const salary = profile.data?.monthlySalary ?? 0;
  const activeRules = rules.data?.items.filter((r) => r.active) ?? [];
  const split = partition(salary, activeRules);
  const payDay = profile.data?.expectedPayDay;
  const funded = (account.data?.balance ?? 0) >= split.allocated && split.allocated > 0;

  return (
    <div className="-mx-4 -mt-8 sm:-mx-9">
      <section className="hero-glow px-4 pt-6 pb-5 text-white sm:px-9">
        <div className="mx-auto max-w-[1368px]">
          <NotificationCards items={notifications.data?.items ?? []} />
          <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-[38px] sm:leading-[44px]">
                {greeting()}, {me?.firstName}!
              </h1>
              <p className="text-[#c0c0c0]">
                {new Intl.DateTimeFormat('en-GB', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date())}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href="/api/transactions/statement.csv"
                className="flex h-15 items-center gap-2 rounded-xl border border-[#e4e4e4] bg-black/20 px-5 text-sm hover:bg-black/40"
              >
                Export <Download className="size-4" />
              </a>
              <RunSplitButton variant="dark" className="h-15 px-5" />
              <Link
                href="/destinations"
                className="flex h-15 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm hover:bg-brand-600"
              >
                <Plus className="size-4" /> Create Wallet
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-5 px-4 py-5 sm:px-9">
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-[1.46fr_1fr_1fr_1fr]">
          <BalanceCard account={account.data} pending={account.isPending} />
          <Metric
            title="Split Allocation"
            value={formatNaira(split.allocated)}
            caption={`${activeRules.length} split${activeRules.length === 1 ? '' : 's'} running`}
            extra={
              <span className="flex items-center gap-1 text-success">
                <ArrowUp className="size-3.5" /> {pctOf(split.allocated, salary)}% of Salary
              </span>
            }
            href="/rules"
          />
          <Metric
            title="Total in Wallets"
            value={formatNaira(wallets.data?.totalBalance ?? 0)}
            caption="Active wallets"
            extra={`${wallets.data?.items.length ?? 0} wallets`}
            href="/destinations"
          />
          <Metric
            title="Expected Next Split Run"
            value={payDay ? formatDate(nextPayDay(payDay)) : 'Not set'}
            caption="Fund Status:"
            extra={
              <span
                className={clsx(
                  'rounded-full px-1.5 py-1 text-xs font-medium',
                  funded ? 'bg-[#eef5f0] text-[#589e67]' : 'bg-[#f7eded] text-[#af4b4b]',
                )}
              >
                {funded ? 'Available' : 'Unavailable'}
              </span>
            }
            href="/settings"
          />
        </section>

        <div className="space-y-4 rounded-[32px] border border-[#e4e4e4] bg-white p-3 sm:p-4">
          <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
            <CashFlow query={transactions} />
            <Panel title="Salary Partition" action={{ href: '/rules', label: 'See rules' }}>
              {rules.isPending || profile.isPending ? (
                <Loading />
              ) : rules.error ? (
                <ErrorState error={rules.error} retry={() => rules.refetch()} />
              ) : !activeRules.length ? (
                <EmptyState
                  title="No active split rules"
                  body="Rules decide where your salary goes the moment it lands."
                  action={<ButtonLink href="/rules">Create a rule</ButtonLink>}
                />
              ) : (
                <Gauge salary={salary} split={split} />
              )}
            </Panel>
          </div>
          <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
            <RecentActivity query={transactions} />
            <Panel title="Wallets" action={{ href: '/destinations', label: 'View all' }}>
              {wallets.error ? (
                <ErrorState error={wallets.error} retry={() => wallets.refetch()} />
              ) : wallets.isPending ? (
                <Loading />
              ) : !wallets.data.items.length ? (
                <EmptyState
                  title="No wallets yet"
                  action={<ButtonLink href="/destinations">Create a wallet</ButtonLink>}
                />
              ) : (
                <WalletStack wallets={wallets.data.items} />
              )}
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

function NotificationCards({ items }: { items: Notification[] }) {
  const latest = items.slice(0, 3);
  if (!latest.length)
    return (
      <div className="notice-card max-w-[350px] rounded-[20px] p-5">
        <p className="text-sm text-white/70">Notifications</p>
        <p className="mt-6 text-lg leading-7">You&apos;re all caught up. Salary arrivals and splits will show here.</p>
      </div>
    );
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {latest.map((n) => (
        <Link
          key={n.id}
          href={n.link ?? '/transactions'}
          className="notice-card w-[300px] shrink-0 snap-start rounded-[20px] p-5 hover:brightness-110 sm:w-[350px]"
        >
          <span className="flex items-center justify-between text-sm text-white/70">
            {n.title}
            <span className="text-xs">{formatDate(n.createdAt)}</span>
          </span>
          <span className="mt-6 line-clamp-3 block text-lg leading-7">{n.body}</span>
        </Link>
      ))}
    </div>
  );
}

function BalanceCard({ account, pending }: { account: ReturnType<typeof useSalaryAccount>['data']; pending: boolean }) {
  const [hidden, setHidden] = useState(false);
  return (
    <div className="space-y-3 py-6 md:col-span-2 xl:col-span-1">
      <p className="text-[#171918]">Salary Account Balance</p>
      <div className="flex items-center gap-3">
        <p className="text-4xl font-bold text-[#171918] sm:text-[50px] sm:leading-[57px]">
          {pending ? '—' : hidden ? '₦•••••' : formatNaira(account?.balance ?? 0)}
        </p>
        <button
          type="button"
          onClick={() => setHidden((v) => !v)}
          aria-label={hidden ? 'Show balance' : 'Hide balance'}
          className="rounded-lg p-1 text-[#555653] hover:bg-gray-100"
        >
          {hidden ? <EyeOff className="size-7" /> : <Eye className="size-7" />}
        </button>
      </div>
      <p className="flex flex-wrap gap-3 text-sm">
        {account ? (
          <span className="text-[#555653]">
            *****{account.accountNumber.slice(-4)} {account.accountName}
          </span>
        ) : (
          !pending && <span className="text-[#555653]">Your salary account is being set up</span>
        )}
        <Link href="/salary-account" className="font-medium text-brand-500 hover:underline">
          View Account Details
        </Link>
      </p>
    </div>
  );
}

function Metric({
  title,
  value,
  caption,
  extra,
  href,
}: {
  title: string;
  value: string;
  caption: string;
  extra: React.ReactNode;
  href: string;
}) {
  return (
    <div className="flex flex-col rounded-[20px] bg-linear-to-b from-[#eaf6ff] to-[#eaf6ff]/0 p-5">
      <div className="flex items-center justify-between">
        <p className="text-[#171918]">{title}</p>
        <Link href={href} aria-label={title} className="text-[#555653] hover:text-brand-500">
          <ChevronRight className="size-[18px]" />
        </Link>
      </div>
      <p className="mt-9 mb-auto text-[32px] leading-10 font-semibold text-[#171918]">{value}</p>
      <div className="mt-4 flex items-center justify-between gap-2 text-sm text-[#555653]">
        <span>{caption}</span>
        <span className="text-black">{extra}</span>
      </div>
    </div>
  );
}

function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
      <div className="flex items-center justify-between px-5 pt-3">
        <h2 className="text-lg text-[#171918]">{title}</h2>
        <Link href={action.href} className="flex items-center gap-1 text-brand-500 hover:underline">
          {action.label} <ChevronRight className="size-[18px]" />
        </Link>
      </div>
      <div className="flex-1 rounded-[20px] border border-[#e4e4e4] bg-white p-5">{children}</div>
    </section>
  );
}

function Gauge({ salary, split }: { salary: number; split: ReturnType<typeof partition> }) {
  const w = pctOf(split.wallet, salary);
  const b = pctOf(split.beneficiary, salary);
  return (
    <div className="flex flex-col items-center gap-12">
      <div
        className="relative flex size-[188px] items-center justify-center rounded-full"
        style={{ background: `conic-gradient(#32a7f4 0 ${w}%, #171918 ${w}% ${w + b}%, #e4e4e4 ${w + b}% 100%)` }}
        role="img"
        aria-label={`${w}% to wallets, ${b}% to beneficiaries, ${100 - w - b}% stays in your salary account`}
      >
        <div className="flex size-[148px] flex-col items-center justify-center gap-2 rounded-full border border-[#c9c9c9] bg-white text-center">
          <span className="text-[10px] font-medium">Salary Remaining</span>
          <span className="text-[22px] leading-7 font-semibold text-[#171918]">{formatNaira(split.remaining)}</span>
          <span className="text-[10px] text-success">{pctOf(split.remaining, salary)}% Left</span>
        </div>
      </div>
      <div className="grid w-full grid-cols-2 gap-7">
        {[
          { label: 'Wallets', amount: split.wallet, color: 'bg-brand-500' },
          { label: 'Beneficiaries', amount: split.beneficiary, color: 'bg-[#171918]' },
        ].map((s) => (
          <div key={s.label} className="flex gap-2.5">
            <span className={clsx('w-1 rounded-sm', s.color)} />
            <div>
              <p className="text-lg font-medium text-[#171918]">{formatNaira(s.amount)}</p>
              <p className="text-xs text-[#555653]">{s.label}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type TxQuery = ReturnType<typeof useQuery<Page<Transaction>>>;

/** Last six months: money moved to wallets vs sent to beneficiaries, from the ledger. */
function CashFlow({ query }: { query: TxQuery }) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const sums = new Map(months.map((m) => [key(m), { wallets: 0, beneficiaries: 0, salary: 0 }]));
  for (const t of query.data?.items ?? []) {
    const s = sums.get(key(new Date(t.createdAt)));
    if (!s) continue;
    if (t.type === 'wallet_allocation') s.wallets += t.amount;
    if (t.type === 'transfer_out') s.beneficiaries += t.amount;
    if (t.type === 'salary_payin') s.salary += t.amount;
  }
  const rows = months.map((m) => ({ month: m, ...sums.get(key(m))! }));
  const max = Math.max(1, ...rows.map((r) => Math.max(r.wallets, r.beneficiaries)));
  const [prev, current] = rows.slice(-2);
  const change = prev.salary > 0 ? Math.round(((current.salary - prev.salary) / prev.salary) * 100) : null;
  const label = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' });

  return (
    <section className="flex flex-col gap-5 px-1 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-4">
          <h2 className="text-[#171918]">Salary Allocation &amp; Split Cash Flow</h2>
          <p className="flex items-baseline gap-2.5">
            <span className="text-[32px] leading-10 font-medium text-[#171918]">{formatNaira(current.salary)}</span>
            {change !== null && (
              <span className="text-xs text-[#555653]">
                <span className={change >= 0 ? 'text-success' : 'text-danger'}>
                  {change >= 0 ? '+' : ''}
                  {change}%
                </span>{' '}
                from last month
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-6 text-sm text-[#171918]">
          <span className="flex items-center gap-2">
            <span className="size-[7px] rounded-full bg-brand-500" /> Wallets
          </span>
          <span className="flex items-center gap-2">
            <span className="size-[7px] rounded-full bg-[#171918]" /> Beneficiaries
          </span>
          <span className="flex h-10 items-center rounded-xl border border-[#e4e4e4] bg-[#faf9f6] px-4">
            Last 6 months
          </span>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => query.refetch()} />
      ) : (
        <div>
          <div className="grid h-[260px] grid-cols-6 border-y border-[#e4e4e4]">
            {rows.map((r) => (
              <div
                key={key(r.month)}
                className="group relative flex items-end justify-center gap-1 border-l border-[#e4e4e4] px-1.5 first:border-l-0 sm:px-3"
              >
                {(['wallets', 'beneficiaries'] as const).map((series) => (
                  <span
                    key={series}
                    style={{ height: `${(r[series] / max) * 100}%` }}
                    className={clsx(
                      'w-1/2 border-t-2',
                      series === 'wallets'
                        ? 'border-brand-500 bg-linear-to-b from-[#e9f6ff] to-white'
                        : 'border-[#171918] bg-linear-to-b from-[#f4f4f3] to-white',
                    )}
                  />
                ))}
                <span className="pointer-events-none absolute top-3 z-10 hidden w-40 rounded-xl border border-[#e4e4e4] bg-white p-3 text-xs shadow-sm group-hover:block">
                  <span className="text-[#555653]">{label.format(r.month)}</span>
                  <span className="mt-2 flex items-center gap-2 text-sm font-medium">
                    <span className="size-[7px] rounded-full bg-brand-500" /> {formatNaira(r.wallets)}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-sm font-medium">
                    <span className="size-[7px] rounded-full bg-[#171918]" /> {formatNaira(r.beneficiaries)}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-6 text-center text-sm text-[#555653]">
            {rows.map((r) => (
              <span key={key(r.month)}>{label.format(r.month)}</span>
            ))}
          </div>
          {rows.every((r) => !r.wallets && !r.beneficiaries) && (
            <p className="mt-3 text-center text-sm text-[#555653]">
              Nothing split yet. Bars appear here once your first salary is split.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

const FILTERS = [
  { id: 'all', label: 'All Transactions' },
  { id: 'wallets', label: 'Wallets' },
  { id: 'beneficiaries', label: 'Beneficiaries' },
] as const;

function RecentActivity({ query }: { query: TxQuery }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [search, setSearch] = useState('');
  const all = query.data?.items ?? [];
  const matches = all.filter(
    (t) =>
      (filter === 'all' ||
        (filter === 'wallets' && (t.type === 'wallet_allocation' || t.type === 'wallet_withdrawal')) ||
        (filter === 'beneficiaries' && t.type.startsWith('transfer_'))) &&
      t.description.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const shown = matches.slice(0, 5);

  return (
    <section className="flex min-w-0 flex-col gap-2.5 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
      <div className="flex flex-wrap items-center gap-3 px-2 pt-1 sm:px-4">
        <h2 className="mr-auto text-lg text-[#171918]">Recent Activity &amp; Splits</h2>
        <label className="flex h-10 items-center gap-2 rounded-xl border border-[#e4e4e4] bg-white px-3.5">
          <Search className="size-5 text-[#555653]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            aria-label="Search activity"
            className="w-24 text-sm outline-none"
          />
        </label>
        <div role="tablist" className="flex rounded-xl border border-[#e4e4e4] bg-[#e4e4e4]/30 p-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={clsx('rounded-[10px] px-2 py-2.5 text-sm', filter === f.id && 'bg-white')}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-[20px] border border-[#e4e4e4] bg-white">
        {query.isPending ? (
          <Loading />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => query.refetch()} />
        ) : !shown.length ? (
          <EmptyState
            title={all.length ? 'No matching activity' : 'No activity yet'}
            body={
              all.length
                ? 'Try another filter or search.'
                : 'Salary arrivals, wallet moves and transfers will appear here.'
            }
          />
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="h-[46px] border-b border-[#e4e4e4] text-left text-xs text-[#555653]">
                <th className="px-3.5 font-normal">Destination / Rule</th>
                <th className="font-normal">Category</th>
                <th className="font-normal">Date</th>
                <th className="font-normal">Status</th>
                <th className="pr-3.5 text-right font-normal">Amount</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id} className="h-[50px] border-b border-[#e4e4e4] last:border-0">
                  <td className="max-w-[260px] truncate px-3.5">
                    <Link href={`/transactions/${t.id}`} className="text-[#171918] hover:text-brand-500">
                      {t.description}
                    </Link>
                  </td>
                  <td>
                    <span className="rounded-lg border border-[#e4e4e4] bg-[#f9f9f9] px-3 py-1.5 whitespace-nowrap">
                      {TRANSACTION_LABELS[t.type] ?? t.type}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-[#171918]">{formatDate(t.createdAt)}</td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="pr-3.5 text-right font-medium whitespace-nowrap text-brand-500">
                    {t.direction === 'out' ? '-' : t.direction === 'in' ? '+' : ''}
                    {formatNaira(t.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center justify-between px-2.5 py-1.5 text-sm">
        <span className="text-[#7b7b7b]">
          Showing {shown.length} of {matches.length} activity entries
        </span>
        <Link href="/transactions" className="flex items-center gap-1 text-brand-500 hover:underline">
          View Full Ledger <ChevronRight className="size-[18px]" />
        </Link>
      </div>
    </section>
  );
}

function WalletStack({ wallets }: { wallets: Wallet[] }) {
  return (
    <div className="-mx-5 -mt-5 -mb-5 flex flex-col">
      {wallets.slice(0, 3).map((w, i) => (
        <Link
          key={w.id}
          href={`/wallets/${w.id}`}
          className={clsx(
            'flex items-start justify-between rounded-[22px] border border-white p-4 pb-[60px] hover:brightness-[0.98]',
            i > 0 && '-mt-11',
          )}
          style={{ background: `linear-gradient(180deg, ${w.color ?? WALLET_COLORS[i]}22, #ffffff 90%)` }}
        >
          <span className="flex items-center gap-2.5">
            <span
              className="flex size-10 items-center justify-center rounded-md text-sm font-semibold text-white"
              style={{ background: w.color ?? WALLET_COLORS[i] }}
            >
              {w.name.slice(0, 1).toUpperCase()}
            </span>
            <span>
              <span className="block text-sm font-medium text-black">{w.name}</span>
              <span className="block text-xs text-[#555653] capitalize">{w.category}</span>
            </span>
          </span>
          <span className="text-lg text-[#171918]">{formatNaira(w.balance)}</span>
        </Link>
      ))}
    </div>
  );
}
