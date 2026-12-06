'use client';

import { AppShell } from '@/components/app-shell';
import { AdminGate } from '@/components/guards';

const NAV = [
  { href: '/admin/overview', label: 'Overview' },
  { href: '/admin/users', label: 'Manage Users' },
  { href: '/admin/payins', label: 'Pay-ins' },
  { href: '/admin/transfers', label: 'Transfers' },
  { href: '/admin/audit', label: 'Audit log' },
  { href: '/admin/settings', label: 'Settings' },
];
const MENU = [{ href: '/admin/settings', label: 'Settings' }];

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <AdminGate>
      {(me) => (
        <AppShell me={me} nav={NAV} menu={MENU} home="/admin/overview" badge="ADMIN">
          {children}
        </AppShell>
      )}
    </AdminGate>
  );
}
