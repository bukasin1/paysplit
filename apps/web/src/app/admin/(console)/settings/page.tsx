'use client';

import { PersonalDetails, Security } from '@/components/account-settings';
import { ErrorState, Loading, PageHeader } from '@/components/ui';
import { useMe } from '@/lib/session';

export default function AdminSettingsPage() {
  const me = useMe();
  if (me.isPending) return <Loading />;
  if (me.error || !me.data) return <ErrorState error={me.error} retry={() => me.refetch()} />;

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <PersonalDetails user={me.data} />
        <Security />
      </div>
    </>
  );
}
