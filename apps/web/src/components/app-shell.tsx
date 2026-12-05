'use client';

import { clsx } from 'clsx';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { fullName, initials } from '@/lib/format';
import { useSignOut } from '@/lib/session';
import type { Me } from '@/lib/types';
import { Logo } from './logo';
import { NotificationsBell } from './notifications-bell';

export interface NavItem {
  href: string;
  label: string;
}

/** White top bar with centred tabs, notifications and an avatar menu (customer and admin). */
export function AppShell({
  me,
  nav,
  menu,
  home,
  badge,
  children,
}: {
  me: Me;
  nav: NavItem[];
  menu: NavItem[];
  home: string;
  badge?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-surface">
      <header className="no-print sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 md:hidden"
              aria-label="Menu"
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
            <Logo href={home} />
            {badge && <span className="rounded-md bg-gray-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">{badge}</span>}
          </div>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active(item.href) ? 'bg-brand-50 text-brand-600' : 'text-gray-600 hover:text-gray-900',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            {!badge && <NotificationsBell />}
            <AvatarMenu me={me} items={menu} />
          </div>
        </div>
        {mobileOpen && (
          <nav className="border-t border-gray-100 px-4 py-2 md:hidden">
            {[...nav, ...menu].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={clsx('block rounded-lg px-3 py-2.5 text-sm', active(item.href) ? 'bg-brand-50 text-brand-600' : 'text-gray-700')}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

function AvatarMenu({ me, items }: { me: Me; items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const signOut = useSignOut();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded-full p-1 hover:bg-gray-100"
        aria-label="Account menu"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-white">
          {initials(me)}
        </span>
        <ChevronDown className="size-4 text-gray-500" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-gray-200 bg-white py-1 shadow-xl">
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="truncate text-sm font-medium text-gray-900">{fullName(me)}</p>
            <p className="truncate text-xs text-gray-500">{me.email}</p>
          </div>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => signOut.mutate()}
            className="flex w-full items-center gap-2 border-t border-gray-100 px-4 py-2.5 text-left text-sm text-danger hover:bg-red-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
