'use client';

import { routes } from '@/lib/routes';
import { AppShell } from '@/components/app-shell';
import { AdminGate } from '@/components/guards';

const NAV = [
  { href: routes.admin.overview, label: 'Overview' },
  { href: routes.admin.users, label: 'Manage Users' },
  { href: routes.admin.payins, label: 'Pay-ins' },
  { href: routes.admin.transfers, label: 'Transfers' },
  { href: routes.admin.audit, label: 'Audit log' },
  { href: routes.admin.settings, label: 'Settings' },
];
const MENU = [{ href: routes.admin.settings, label: 'Settings' }];

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <AdminGate>
      {(me) => (
        <AppShell me={me} nav={NAV} menu={MENU} home={routes.admin.overview} badge="ADMIN">
          {children}
        </AppShell>
      )}
    </AdminGate>
  );
}
