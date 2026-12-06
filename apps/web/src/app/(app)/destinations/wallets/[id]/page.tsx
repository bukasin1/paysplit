"use client";

import { routes } from "@/lib/routes";
import { toKobo } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpFromLine, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ActivityPanel, type ActivityRow } from "@/components/activity-panel";
import { WalletForm } from "@/components/forms";
import { LinkedRule } from "@/components/linked-rule";
import { Frame, GoalBar, Metric, PageTitle } from "@/components/panels";
import { toast } from "@/components/toast";
import {
  Button,
  ErrorState,
  Field,
  FormError,
  Input,
  Loading,
  Modal,
} from "@/components/ui";
import { api, newIdempotencyKey } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import type { RuleList, WalletDetail } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "All", match: () => true },
  {
    id: "allocated",
    label: "Allocated",
    match: (r: ActivityRow) => r.amount >= 0,
  },
  { id: "moved", label: "Moved", match: (r: ActivityRow) => r.amount < 0 },
];

const CRUMB = [
  { href: routes.dashboard, label: "Dashboard" },
  { href: routes.wallets, label: "Destinations" },
];

export default function WalletPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const [modal, setModal] = useState<"edit" | "withdraw" | "archive" | null>(
    null,
  );
  const wallet = useQuery({
    queryKey: ["wallets", id],
    queryFn: () => api<WalletDetail>(`/wallets/${id}`),
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api<RuleList>("/rules"),
  });

  const archive = useMutation({
    mutationFn: () => api(`/wallets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["wallets"] });
      client.invalidateQueries({ queryKey: ["rules"] });
      toast("Wallet archived");
      router.replace(routes.wallets);
    },
  });

  if (wallet.isPending) return <Loading label="Loading wallet…" />;
  if (wallet.error)
    return (
      <>
        <PageTitle title="Destinations" crumb={CRUMB} current="Wallet" />
        <Frame>
          <ErrorState error={wallet.error} retry={() => wallet.refetch()} />
          <p className="pb-6 text-center text-sm">
            <Link
              href={routes.wallets}
              className="text-brand-500 hover:underline"
            >
              Back to all wallets
            </Link>
          </p>
        </Frame>
      </>
    );
  const w = wallet.data;
  const rows: ActivityRow[] = w.activity.map((a) => ({
    ...a,
    status: "completed",
  }));
  const allocated = rows
    .filter((r) => r.type === "wallet_allocation")
    .reduce((sum, r) => sum + r.amount, 0);
  const movedBack = rows
    .filter((r) => r.type === "wallet_withdrawal")
    .reduce((sum, r) => sum - r.amount, 0);
  const rule = rules.data?.items.find(
    (r) => r.destination.type === "wallet" && r.destination.id === w.id,
  );

  return (
    <>
      <PageTitle title="Destinations" crumb={CRUMB} current={w.name} />
      <Frame className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 pt-1">
          <h2 className="flex items-center gap-3 text-xl text-[#171918]">
            <Link
              href={routes.wallets}
              aria-label="Back to destinations"
              className="hover:text-brand-500"
            >
              <ArrowLeft className="size-5" />
            </Link>
            {w.name}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setModal("edit")}>
              <Pencil className="size-4" /> Edit Wallet
            </Button>
            <Button
              variant="ghost"
              className="text-danger"
              onClick={() => setModal("archive")}
            >
              <Trash2 className="size-4" /> Archive
            </Button>
            <Button
              disabled={w.balance <= 0}
              title={w.balance <= 0 ? "Nothing to move yet" : undefined}
              onClick={() => setModal("withdraw")}
            >
              <ArrowUpFromLine className="size-4" /> Move
            </Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            title="Available Balance"
            value={formatNaira(w.balance)}
            caption="Available in wallet"
          />
          <Metric
            title="Total Allocated"
            value={formatNaira(allocated)}
            caption="Cumulative salary split"
          />
          <Metric
            title="Total Moved back"
            value={formatNaira(movedBack)}
            caption="Transferred to salary account"
          />
          <Metric title="Goal Progress Target">
            {w.targetAmount ? (
              <div className="mt-auto pt-8">
                <div className="mb-2 flex justify-between text-xs text-[#555653]">
                  <span>Target: {formatNaira(w.targetAmount)}</span>
                  <span className="font-semibold text-[#171918]">
                    {Math.min(
                      100,
                      Math.floor((w.balance / w.targetAmount) * 100),
                    )}
                    %
                  </span>
                </div>
                <GoalBar balance={w.balance} target={w.targetAmount} />
              </div>
            ) : (
              <div className="mt-auto pt-8 text-sm text-[#555653]">
                No target yet.{" "}
                <button
                  type="button"
                  className="text-brand-500 hover:underline"
                  onClick={() => setModal("edit")}
                >
                  Set a target
                </button>
              </div>
            )}
          </Metric>
        </div>
        <div className="space-y-3">
          <h3 className="px-3 text-lg text-[#171918]">Linked Rule</h3>
          <LinkedRule rule={rule} destination={{ type: "wallet", id: w.id }} />
        </div>
        <ActivityPanel
          title="Wallet Transaction History"
          rows={rows}
          query={wallet}
          filters={FILTERS}
          empty={{
            title: "No activity yet",
            body: "Money arrives here when a split rule funds this wallet on pay day.",
          }}
        />
      </Frame>

      <Modal
        open={modal === "edit"}
        onClose={() => setModal(null)}
        title="Edit wallet"
      >
        <WalletForm
          wallet={w}
          onDone={() => {
            client.invalidateQueries({ queryKey: ["wallets", id] });
            toast("Wallet updated");
            setModal(null);
          }}
        />
      </Modal>
      <Modal
        open={modal === "withdraw"}
        onClose={() => setModal(null)}
        title="Move to salary account"
        description={`Available: ${formatNaira(w.balance)}`}
      >
        <WithdrawForm wallet={w} onDone={() => setModal(null)} />
      </Modal>
      <Modal
        open={modal === "archive"}
        onClose={() => setModal(null)}
        title="Archive this wallet?"
      >
        <p className="text-sm text-gray-600">
          Its split rule will stop.{" "}
          {w.balance > 0 &&
            "Move the balance to your salary account first: wallets with money in them cannot be archived."}
        </p>
        <FormError error={archive.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setModal(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={archive.isPending}
            onClick={() => archive.mutate()}
          >
            Archive wallet
          </Button>
        </div>
      </Modal>
    </>
  );
}

function WithdrawForm({
  wallet,
  onDone,
}: {
  wallet: WalletDetail;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const [amount, setAmount] = useState("");
  const [key] = useState(newIdempotencyKey);
  const kobo = toKobo(amount);
  const valid = kobo > 0 && kobo <= wallet.balance;
  const withdraw = useMutation({
    mutationFn: () =>
      api(`/wallets/${wallet.id}/withdraw`, {
        body: { amount: kobo },
        idempotencyKey: key,
      }),
    onSuccess: () => {
      for (const k of ["wallets", "salary-account", "transactions"])
        client.invalidateQueries({ queryKey: [k] });
      toast(`${formatNaira(kobo)} moved to your salary account`);
      onDone();
    },
  });
  return (
    <div className="space-y-4">
      <Field
        label="Amount (₦)"
        error={
          amount && !valid
            ? "Enter an amount up to the wallet balance"
            : undefined
        }
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        )}
      </Field>
      <button
        type="button"
        className="text-xs text-brand-500 hover:underline"
        onClick={() => setAmount(String(wallet.balance / 100))}
      >
        Use full balance
      </button>
      <FormError error={withdraw.error} />
      <Button
        className="w-full"
        disabled={!valid}
        loading={withdraw.isPending}
        onClick={() => withdraw.mutate()}
      >
        Move {valid ? formatNaira(kobo) : ""}
      </Button>
    </div>
  );
}
