"use client";

import { usePathname } from "next/navigation";
import { LinkTabs, PageTitle } from "@/components/panels";

const TABS = [
  { href: "/destinations", label: "Wallets" },
  { href: "/destinations/beneficiaries", label: "Beneficiary" },
];

export function DestinationsTitle() {
  return (
    <PageTitle
      title="Destinations"
      crumb={[{ href: "/dashboard", label: "Dashboard" }]}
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
