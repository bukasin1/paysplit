"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { type ActivityRow, ActivityPanel } from "@/components/activity-panel";
import { WalletForm } from "@/components/forms";
import { Frame } from "@/components/panels";
import { toast } from "@/components/toast";
import {
  Button,
  EmptyState,
  ErrorState,
  Loading,
  Modal,
} from "@/components/ui";
import { WalletCard } from "@/components/wallet-card";
import { api } from "@/lib/api";
import type { Page, Transaction, Wallet } from "@/lib/types";
import { DestinationsTabs, DestinationsTitle } from "./header";

const WALLET_FILTERS = [
  { id: "all", label: "All", match: () => true },
  { id: "in", label: "Money in", match: (r: ActivityRow) => r.amount >= 0 },
  { id: "out", label: "Money out", match: (r: ActivityRow) => r.amount < 0 },
];

export default function WalletsPage() {
  const [creating, setCreating] = useState(false);
  const wallets = useQuery({
    queryKey: ["wallets"],
    queryFn: () => api<{ items: Wallet[] }>("/wallets"),
  });
  const activity = useQuery({
    queryKey: ["transactions", "dashboard"],
    queryFn: () => api<Page<Transaction>>("/transactions?limit=100"),
  });
  const rows: ActivityRow[] = (activity.data?.items ?? [])
    .filter(
      (t) => t.type === "wallet_allocation" || t.type === "wallet_withdrawal",
    )
    .map((t) => ({
      ...t,
      amount: t.type === "wallet_withdrawal" ? -t.amount : t.amount,
    }));

  return (
    <>
      <DestinationsTitle />
      <Frame>
        <DestinationsTabs
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" /> Create Wallet
            </Button>
          }
        />
        {wallets.isPending ? (
          <Loading label="Loading wallets…" />
        ) : wallets.error ? (
          <ErrorState error={wallets.error} retry={() => wallets.refetch()} />
        ) : wallets.data.items.length ? (
          <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {wallets.data.items.map((w) => (
              <WalletCard key={w.id} wallet={w} />
            ))}
          </div>
        ) : (
          <div className="mb-6 rounded-[20px] border border-dashed border-[#e4e4e4]">
            <EmptyState
              title="No wallets yet"
              body="Create wallets for rent, emergencies or any goal, then add a split rule to fund them every pay day."
              action={
                <Button onClick={() => setCreating(true)}>
                  Create a wallet
                </Button>
              }
            />
          </div>
        )}
        <ActivityPanel
          title="All Wallet Activity"
          rows={rows}
          query={activity}
          filters={WALLET_FILTERS}
          empty={{
            title: "No wallet activity yet",
            body: "Money split into your wallets, and moved back out, shows here.",
          }}
        />
      </Frame>
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Create New Wallet"
      >
        <WalletForm
          onDone={(w) => {
            toast(`${w.name} created. Add a split rule to fund it on pay day.`);
            setCreating(false);
          }}
        />
      </Modal>
    </>
  );
}
