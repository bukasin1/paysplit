'use client';

import { routes } from '@/lib/routes';
import { AppShell } from '@/components/app-shell';
import { CustomerGate } from '@/components/guards';

const NAV = [
  { href: routes.dashboard, label: 'Dashboard' },
  { href: routes.transactions, label: 'Transactions' },
  { href: routes.wallets, label: 'Destinations' },
  { href: routes.rules, label: 'Split Rules' },
];
const MENU = [
  { href: routes.wallets, label: 'My Wallets' },
  { href: routes.salaryAccount, label: 'Salary account' },
  { href: routes.settings, label: 'Profile & settings' },
];

export default function CustomerLayout({ children }: LayoutProps<'/'>) {
  return (
    <CustomerGate>
      {(me) => (
        <AppShell me={me} nav={NAV} menu={MENU} home={routes.dashboard}>
          {children}
        </AppShell>
      )}
    </CustomerGate>
  );
}
