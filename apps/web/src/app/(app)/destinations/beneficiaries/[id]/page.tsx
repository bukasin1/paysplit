"use client";

import { routes } from "@/lib/routes";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Copy } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ActivityPanel, type ActivityRow } from "@/components/activity-panel";
import { LinkedRule } from "@/components/linked-rule";
import { Frame, Metric, PageTitle } from "@/components/panels";
import { toast } from "@/components/toast";
import { EmptyState, ErrorState, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import type { Beneficiary, Page, RuleList, Transaction } from "@/lib/types";

const CRUMB = [
  { href: routes.dashboard, label: "Dashboard" },
  { href: routes.beneficiaries, label: "Destinations" },
];

export default function BeneficiaryPage() {
  const { id } = useParams<{ id: string }>();
  const beneficiaries = useQuery({
    queryKey: ["beneficiaries"],
    queryFn: () => api<Beneficiary[]>("/beneficiaries"),
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api<RuleList>("/rules"),
  });
  const transfers = useQuery({
    queryKey: ["transactions", "beneficiary", id],
    queryFn: () =>
      api<Page<Transaction>>(`/transactions?beneficiaryId=${id}&limit=100`),
  });

  if (beneficiaries.isPending) return <Loading label="Loading beneficiary…" />;
  const b = beneficiaries.data?.find((x) => x.id === id);
  if (!b)
    return (
      <>
        <PageTitle title="Destinations" crumb={CRUMB} current="Beneficiary" />
        <Frame>
          {beneficiaries.error ? (
            <ErrorState
              error={beneficiaries.error}
              retry={() => beneficiaries.refetch()}
            />
          ) : (
            <EmptyState
              title="Beneficiary not found"
              body="It may have been removed. Your other beneficiaries are still on the Destinations page."
              action={
                <Link
                  href={routes.beneficiaries}
                  className="text-brand-500 hover:underline"
                >
                  Back to beneficiaries
                </Link>
              }
            />
          )}
        </Frame>
      </>
    );

  const name = b.nickname || b.accountName;
  const rows: ActivityRow[] = (transfers.data?.items ?? []).map((t) => ({
    ...t,
    amount: t.direction === "in" ? t.amount : -t.amount,
  }));
  const total = (transfers.data?.items ?? [])
    .filter(
      (t) =>
        t.type === "transfer_out" && !["failed", "reversed"].includes(t.status),
    )
    .reduce((sum, t) => sum + t.amount, 0);
  const rule = rules.data?.items.find(
    (r) => r.destination.type === "beneficiary" && r.destination.id === b.id,
  );
  const copy = () =>
    navigator.clipboard.writeText(b.accountNumber).then(
      () => toast("Account number copied"),
      () =>
        toast(
          "Could not copy. Select the number and copy it instead.",
          "error",
        ),
    );

  return (
    <>
      <PageTitle title="Destinations" crumb={CRUMB} current={name} />
      <Frame className="space-y-4">
        <h2 className="flex items-center gap-3 px-2 pt-1 text-xl text-[#171918]">
          <Link
            href={routes.beneficiaries}
            aria-label="Back to beneficiaries"
            className="hover:text-brand-500"
          >
            <ArrowLeft className="size-5" />
          </Link>
          {name}
        </h2>
        <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-3 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
            <Metric
              title="Total Allocated"
              value={transfers.isPending ? "…" : formatNaira(total)}
              caption="Cumulative salary split"
            />
            <h3 className="px-3 text-lg text-[#171918]">Linked Rule</h3>
            <LinkedRule
              rule={rule}
              destination={{ type: "beneficiary", id: b.id }}
              stacked
            />
            <dl className="space-y-3 rounded-[20px] border border-[#e4e4e4] bg-white p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <dt className="text-[#555653]">Account Number:</dt>
                  <dd className="mt-1 text-3xl tracking-wide text-[#171918]">
                    {b.accountNumber}
                  </dd>
                </div>
                <button
                  type="button"
                  aria-label="Copy account number"
                  onClick={copy}
                  className="p-1 hover:text-brand-500"
                >
                  <Copy className="size-5" />
                </button>
              </div>
              <Detail label="Account Name" value={b.accountName} />
              <Detail label="Bank Name" value={b.bankName} />
              <Detail label="Category" value={b.category} />
              <Detail label="Narration" value={b.narration || "None set"} />
            </dl>
          </div>
          <ActivityPanel
            title="Transfer History"
            rows={rows}
            query={transfers}
            receiptIcon
            empty={{
              title: "No transfers yet",
              body: rule
                ? "Transfers to this beneficiary appear here after your next salary is split."
                : "Add a split rule so part of each salary is sent here.",
            }}
          />
        </div>
      </Frame>
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[#555653]">{label}:</dt>
      <dd className="font-medium text-[#171918]">{value}</dd>
    </div>
  );
}
