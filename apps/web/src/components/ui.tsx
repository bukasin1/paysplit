'use client';

import type { Route } from 'next';
import { clsx } from 'clsx';
import { AlertCircle, Inbox, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId } from 'react';

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger' | 'dark';

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600 disabled:bg-brand-200',
  outline: 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 disabled:text-gray-400',
  ghost: 'text-gray-700 hover:bg-gray-100',
  danger: 'bg-danger text-white hover:bg-red-600 disabled:opacity-50',
  dark: 'border border-white/20 bg-white/5 text-white hover:bg-white/10',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...props
}: React.ComponentProps<'button'> & { variant?: ButtonVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed',
        size === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-5 text-sm',
        buttonStyles[variant],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = 'primary',
  className,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return (
    <Link
      className={clsx(
        'inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-medium transition-colors',
        buttonStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

const fieldStyles =
  'w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none disabled:bg-gray-50';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={clsx(fieldStyles, 'h-11', className)} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<'select'>) {
  return <select className={clsx(fieldStyles, 'h-11 pr-8', className)} {...props} />;
}

export function Field({
  label,
  error,
  hint,
  children,
  className,
}: {
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  children: (id: string) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={clsx('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-gray-500">{hint}</p> : null}
    </div>
  );
}

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={clsx('rounded-2xl border border-gray-200 bg-white', className)} {...props} />;
}

const badgeTones = {
  green: 'bg-green-50 text-green-700 ring-green-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
  blue: 'bg-brand-50 text-brand-700 ring-brand-200',
  gray: 'bg-gray-50 text-gray-600 ring-gray-200',
};
export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = 'gray', children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1', badgeTones[tone])}>
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, BadgeTone> = {
  approved: 'green',
  active: 'green',
  successful: 'green',
  completed: 'green',
  allocated: 'green',
  pending: 'orange',
  submitted: 'orange',
  confirmed: 'blue',
  in_progress: 'orange',
  pending_review: 'orange',
  partially_completed: 'orange',
  action_required: 'orange',
  paused: 'gray',
  not_started: 'gray',
  skipped: 'gray',
  failed: 'red',
  disabled: 'red',
  rejected: 'red',
  reversed: 'red',
  reverification_required: 'orange',
};

export const statusLabel = (status: string) =>
  status === 'approved' ? 'Verified' : status.replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase());

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? 'gray'}>{statusLabel(status)}</Badge>;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx('max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white shadow-xl', wide ? 'max-w-2xl' : 'max-w-lg')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative border-b border-gray-100 bg-gradient-to-b from-gray-100 to-white px-6 pt-6 pb-4 text-center">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex rounded-xl bg-gray-100 p-1 text-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={clsx(
            'rounded-lg px-3 py-1.5 font-medium transition-colors',
            value === option.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('size-5 animate-spin text-brand-500', className)} />;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
      <Spinner /> {label}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Inbox className="size-8 text-gray-300" />
      <p className="font-medium text-gray-900">{title}</p>
      {body && <p className="max-w-sm text-sm text-gray-500">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <AlertCircle className="size-8 text-danger" />
      <p className="text-sm text-gray-700">{error instanceof Error ? error.message : 'Something went wrong'}</p>
      {retry && (
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function PageHeader({
  title,
  crumb,
  actions,
}: {
  title: string;
  crumb?: { href: Route; label: string }[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
        {crumb && (
          <nav className="mt-1 flex gap-1 text-sm text-gray-500">
            {crumb.map((c) => (
              <span key={c.href} className="flex gap-1">
                <Link href={c.href} className="text-brand-500 hover:underline">
                  {c.label}
                </Link>
                /
              </span>
            ))}
            <span>{title}</span>
          </nav>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Kpi({
  label,
  value,
  caption,
  extra,
}: {
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <div className="kpi-card rounded-2xl border border-gray-200 p-5">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="mt-4 text-2xl font-semibold text-gray-900">{value}</p>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-500">
        <span>{caption}</span>
        {extra}
      </div>
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ className, ...props }: React.ComponentProps<'td'>) {
  return <td className={clsx('px-4 py-3 whitespace-nowrap text-gray-700', className)} {...props} />;
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm text-gray-500">
      <span>
        Showing {Math.min(total, (page - 1) * pageSize + 1)}–{Math.min(total, page * pageSize)} of {total}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
