"use client";

import { routes } from "@/lib/routes";
import { usePathname } from "next/navigation";
import { LinkTabs, PageTitle } from "@/components/panels";

const TABS = [
  { href: routes.wallets, label: "Wallets" },
  { href: routes.beneficiaries, label: "Beneficiary" },
];

export function DestinationsTitle() {
  return (
    <PageTitle
      title="Destinations"
      crumb={[{ href: routes.dashboard, label: "Dashboard" }]}
    />
  );
}

export function DestinationsTabs({ action }: { action: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <LinkTabs tabs={TABS} active={usePathname()} />
      {action}
    </div>
  );
}
