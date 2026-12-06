'use client';

import { AppShell } from '@/components/app-shell';
import { CustomerGate } from '@/components/guards';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/transactions', label: 'Transactions' },
  { href: '/destinations', label: 'Destinations' },
  { href: '/rules', label: 'Split Rules' },
];
const MENU = [
  { href: '/destinations', label: 'My Wallets' },
  { href: '/salary-account', label: 'Salary account' },
  { href: '/settings', label: 'Profile & settings' },
];

export default function CustomerLayout({ children }: LayoutProps<'/'>) {
  return (
    <CustomerGate>
      {(me) => (
        <AppShell me={me} nav={NAV} menu={MENU} home="/dashboard">
          {children}
        </AppShell>
      )}
    </CustomerGate>
  );
}
