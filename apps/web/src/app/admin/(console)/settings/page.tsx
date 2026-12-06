"use client";

import { routes } from "@/lib/routes";
import { PersonalDetails, Security } from "@/components/account-settings";
import { Frame, PageTitle } from "@/components/panels";
import { ErrorState, Loading } from "@/components/ui";
import { fullName, initials } from "@/lib/format";
import { useMe, useSignOut } from "@/lib/session";

export default function AdminSettingsPage() {
  const me = useMe();
  const signOut = useSignOut();
  if (me.isPending) return <Loading />;
  if (me.error || !me.data)
    return <ErrorState error={me.error} retry={() => me.refetch()} />;
  const m = me.data;

  return (
    <>
      <PageTitle
        title="Setting"
        crumb={[{ href: routes.admin.overview, label: "Dashboard" }]}
      />
      <Frame className="grid items-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <section className="rounded-3xl bg-linear-to-b from-[#eaf6ff] to-[#f9f9f9] p-4">
          <div className="flex items-center gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-500 text-lg font-semibold text-white ring-4 ring-white">
              {initials(m)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-2xl text-[#171918]">{fullName(m)}</p>
              <p className="text-sm text-[#555653]">Administrator</p>
            </div>
          </div>
          <dl className="mt-6 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#555653]">Account ID:</dt>
              <dd className="truncate text-[#171918]">{m.email}</dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
            className="mt-6 h-12 w-full rounded-xl border border-brand-500 text-brand-500 hover:bg-brand-50 disabled:opacity-60"
          >
            {signOut.isPending ? "Signing out…" : "Sign Out"}
          </button>
        </section>
        <div className="flex flex-col gap-4">
          <PersonalDetails user={m} />
          <Security inline />
        </div>
      </Frame>
    </>
  );
}
