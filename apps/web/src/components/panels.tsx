"use client";

import type { Route } from "next";
/** Building blocks of the Figma app screens: page title, panels, tables, filters and goal bars. */

import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";

export function PageTitle({
  title,
  crumb,
  current = title,
  actions,
}: {
  title: string;
  crumb: { href: Route; label: string }[];
  /** Last breadcrumb, when it differs from the title (e.g. a wallet's name). */
  current?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl text-[#171918]">{title}</h1>
        <nav
          aria-label="Breadcrumb"
          className="mt-2 flex flex-wrap gap-2 text-sm text-[#555653]"
        >
          {crumb.map((c) => (
            <span key={c.href} className="flex gap-2">
              <Link href={c.href} className="text-brand-500 hover:underline">
                {c.label}
              </Link>
              /
            </span>
          ))}
          <span>{current}</span>
        </nav>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** The large white frame that holds a page's content. */
export function Frame({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={clsx(
        "rounded-[32px] border border-[#e4e4e4] bg-white p-3 sm:p-4",
        className,
      )}
      {...props}
    />
  );
}

export function Metric({
  title,
  value,
  caption,
  extra,
  href,
  children,
}: {
  title: string;
  value?: string;
  caption?: string;
  extra?: React.ReactNode;
  href?: Route;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-[20px] bg-linear-to-b from-[#eaf6ff] to-[#eaf6ff]/0 p-5">
      <div className="flex items-center justify-between">
        <p className="text-[#171918]">{title}</p>
        {href && (
          <Link
            href={href}
            aria-label={title}
            className="text-[#555653] hover:text-brand-500"
          >
            <ChevronRight className="size-[18px]" />
          </Link>
        )}
      </div>
      {children ?? (
        <>
          <p className="mt-9 mb-auto truncate text-[32px] leading-10 font-semibold text-[#171918]">
            {value}
          </p>
          <div className="mt-4 flex items-center justify-between gap-2 text-sm text-[#555653]">
            <span>{caption}</span>
            <span className="text-black">{extra}</span>
          </div>
        </>
      )}
    </div>
  );
}

/** Grey tray with a title row and a white inner card, as used for every table and side panel. */
export function Panel({
  title,
  tools,
  footer,
  className,
  children,
}: {
  title: React.ReactNode;
  tools?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={clsx(
        "flex min-w-0 flex-col gap-2.5 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3 px-2 pt-1 sm:px-4">
        <h2 className="mr-auto text-lg text-[#171918]">{title}</h2>
        {tools}
      </div>
      <div className="min-w-0 flex-1 overflow-x-auto rounded-[20px] border border-[#e4e4e4] bg-white">
        {children}
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-sm">
          {footer}
        </div>
      )}
    </section>
  );
}

export function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-xl border border-[#e4e4e4] bg-white px-3.5">
      <Search className="size-5 text-[#555653]" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search"
        aria-label={label}
        className="w-24 bg-transparent text-sm outline-none"
      />
    </label>
  );
}

export function FilterTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex rounded-xl border border-[#e4e4e4] bg-[#e4e4e4]/30 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={clsx(
            "rounded-[10px] px-2 py-2 text-sm text-[#171918]",
            value === o.id && "bg-white shadow-xs",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Wallets/Beneficiary switch at the top of Destinations; each tab is its own page. */
export function LinkTabs({
  tabs,
  active,
}: {
  tabs: { href: Route; label: string }[];
  active: string;
}) {
  return (
    <nav className="flex rounded-xl border border-[#e4e4e4] bg-[#e4e4e4]/30 p-0.5">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={clsx(
            "rounded-[10px] px-3 py-2 text-sm",
            active === t.href
              ? "bg-[#e4e4e4]/70 text-[#171918]"
              : "text-[#555653] hover:text-[#171918]",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function DataTable({
  head,
  minWidth = 720,
  children,
}: {
  head: React.ReactNode[];
  minWidth?: number;
  children: React.ReactNode;
}) {
  return (
    <table className="w-full text-sm" style={{ minWidth }}>
      <thead>
        <tr className="h-[46px] border-b border-[#e4e4e4] text-left text-xs text-[#555653]">
          {head.map((h, i) => (
            <th key={i} className="px-3.5 font-normal whitespace-nowrap">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="[&>tr]:h-[50px] [&>tr]:border-b [&>tr]:border-[#e4e4e4] [&>tr:last-child]:border-0 [&_td]:px-3.5">
        {children}
      </tbody>
    </table>
  );
}

export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-[#e4e4e4] bg-[#f9f9f9] px-3 py-1.5 whitespace-nowrap text-[#171918]">
      {children}
    </span>
  );
}

/** Progress towards a savings target: dark striped fill with a round handle at the current point. */
export function GoalBar({
  balance,
  target,
}: {
  balance: number;
  target: number;
}) {
  const pct = Math.min(100, Math.floor((balance / target) * 100));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative h-5 rounded-full bg-black/5"
    >
      <div
        className="goal-fill h-5 rounded-full"
        style={{ width: `max(${pct}%, 20px)` }}
      />
      <span
        className="absolute top-1/2 size-8 -translate-x-full -translate-y-1/2 rounded-full border border-white bg-radial from-white to-[#b5b5b5] shadow"
        style={{ left: `max(${pct}%, 32px)` }}
      />
    </div>
  );
}

/** Numbered pages for client-side lists. */
export function Pages({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="flex size-8 items-center justify-center rounded-full text-[#555653] disabled:opacity-40"
      >
        <ChevronLeft className="size-4" />
      </button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1">
          {i > 0 && n - nums[i - 1] > 1 && (
            <span className="px-1 text-[#7b7b7b]">…</span>
          )}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            onClick={() => onPage(n)}
            className={clsx(
              "size-8 rounded-full text-sm",
              n === page
                ? "bg-black text-white"
                : "text-[#171918] hover:bg-[#f2f2f2]",
            )}
          >
            {n}
          </button>
        </span>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="flex size-8 items-center justify-center rounded-full bg-[#f2f2f2] text-[#171918] disabled:opacity-40"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

export const PAGE_SIZE = 10;
