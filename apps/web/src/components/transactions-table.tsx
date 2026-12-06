"use client";

import { useQuery } from "@tanstack/react-query";
import { clsx } from "clsx";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Printer,
} from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatNaira, TRANSACTION_LABELS } from "@/lib/format";
import type { Transaction, TransactionDetail } from "@/lib/types";
import {
  Button,
  ErrorState,
  Loading,
  Modal,
  StatusBadge,
  Table,
  Td,
} from "./ui";

export function counterparty(t: Transaction) {
  if (t.beneficiary) return t.beneficiary.nickname || t.beneficiary.accountName;
  if (t.payin) return t.payin.senderName ?? "Salary";
  return t.description;
}

export function Amount({ t }: { t: Transaction }) {
  const sign = t.direction === "in" ? "+" : t.direction === "out" ? "−" : "";
  return (
    <span
      className={clsx(
        "font-semibold",
        t.direction === "in" && "text-green-600",
        t.direction === "out" && "text-danger",
        t.direction === "internal" && "text-gray-900",
      )}
    >
      {sign}
      {formatNaira(t.amount)}
    </span>
  );
}

const ICONS = {
  in: ArrowDownLeft,
  out: ArrowUpRight,
  internal: ArrowLeftRight,
};

export function TransactionsTable({ items }: { items: Transaction[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <Table head={["Transaction", "Type", "Date", "Status", "Amount"]}>
        {items.map((t) => {
          const Icon = ICONS[t.direction];
          return (
            <tr
              key={t.id}
              className="cursor-pointer hover:bg-gray-50"
              onClick={() => setSelected(t.id)}
            >
              <Td>
                <div className="flex items-center gap-3">
                  <span
                    className={clsx(
                      "flex size-8 items-center justify-center rounded-full",
                      t.direction === "in"
                        ? "bg-green-50 text-green-600"
                        : t.direction === "out"
                          ? "bg-red-50 text-danger"
                          : "bg-brand-50 text-brand-500",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="max-w-64 truncate font-medium text-gray-900">
                      {counterparty(t)}
                    </p>
                    <p className="max-w-64 truncate text-xs text-gray-500">
                      {t.description}
                    </p>
                  </div>
                </div>
              </Td>
              <Td>{TRANSACTION_LABELS[t.type] ?? t.type}</Td>
              <Td className="text-gray-500">{formatDateTime(t.createdAt)}</Td>
              <Td>
                <StatusBadge status={t.status} />
              </Td>
              <Td>
                <Amount t={t} />
              </Td>
            </tr>
          );
        })}
      </Table>
      <ReceiptModal id={selected} onClose={() => setSelected(null)} />
    </>
  );
}

export function ReceiptModal({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const detail = useQuery({
    queryKey: ["transactions", id],
    queryFn: () => api<TransactionDetail>(`/transactions/${id}`),
    enabled: !!id,
  });
  const t = detail.data;
  return (
    <Modal open={!!id} onClose={onClose} title="Transaction receipt">
      {detail.isPending ? (
        <Loading />
      ) : detail.error ? (
        <ErrorState error={detail.error} retry={() => detail.refetch()} />
      ) : t ? (
        <div className="space-y-5">
          <div className="text-center">
            <p className="text-3xl">
              <Amount t={t} />
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {TRANSACTION_LABELS[t.type] ?? t.type}
            </p>
            <div className="mt-2">
              <StatusBadge status={t.status} />
            </div>
          </div>
          <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 text-sm">
            <Row label="Description" value={t.description} />
            <Row label="Date" value={formatDateTime(t.createdAt)} />
            <Row
              label="Reference"
              value={
                <span className="font-mono text-xs break-all">
                  {t.transfer?.reference ?? t.reference}
                </span>
              }
            />
            {t.payin && <Row label="From" value={t.payin.senderName ?? "—"} />}
            {t.payin?.narration && (
              <Row label="Narration" value={t.payin.narration} />
            )}
            {t.beneficiary && (
              <Row
                label="To"
                value={`${t.beneficiary.accountName} · ${t.beneficiary.bankName} · ${t.beneficiary.accountNumber}`}
              />
            )}
            {t.transfer?.providerReference && (
              <Row
                label="Bank reference"
                value={
                  <span className="font-mono text-xs">
                    {t.transfer.providerReference}
                  </span>
                }
              />
            )}
            {t.transfer?.failureReason && (
              <Row label="Reason" value={t.transfer.failureReason} />
            )}
          </dl>
          {!!t.entries?.length && (
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase">
                Ledger entries
              </p>
              <ul className="space-y-1 text-sm">
                {t.entries.map((e, i) => (
                  <li key={i} className="flex justify-between">
                    <span className="text-gray-600">
                      {e.walletName ?? ACCOUNT_LABELS[e.account] ?? e.account}
                    </span>
                    <span
                      className={
                        e.amount > 0 ? "text-green-600" : "text-danger"
                      }
                    >
                      {e.amount > 0 ? "+" : "−"}
                      {formatNaira(Math.abs(e.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button
            variant="outline"
            className="no-print w-full"
            onClick={() => window.print()}
          >
            <Printer className="size-4" /> Print / save as PDF
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}

const ACCOUNT_LABELS: Record<string, string> = {
  salary: "Salary account",
  wallet: "Wallet",
  in_transit: "Transfer in progress",
  external: "External bank",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-gray-500">{label}</dt>
      <dd className="text-right text-gray-900">{value}</dd>
    </div>
  );
}
