"use client";

import { routes } from "@/lib/routes";
import { clsx } from "clsx";
import { Upload } from "lucide-react";
import { useState } from "react";
import { Frame, PageTitle } from "@/components/panels";
import { TransactionHistory } from "@/components/transaction-history";
import { Button, Field, Input, Modal } from "@/components/ui";
import { qs } from "@/lib/api";

export default function TransactionsPage() {
  const [exporting, setExporting] = useState(false);
  return (
    <>
      <PageTitle
        title="Transactions"
        crumb={[{ href: routes.dashboard, label: "Dashboard" }]}
        actions={
          <Button onClick={() => setExporting(true)}>
            <Upload className="size-4" /> Export Statement CSV
          </Button>
        }
      />
      <Frame>
        <TransactionHistory path="/transactions" />
      </Frame>
      <ExportModal open={exporting} onClose={() => setExporting(false)} />
    </>
  );
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function ExportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const today = new Date();
  const [from, setFrom] = useState(
    isoDay(new Date(today.getFullYear(), today.getMonth(), 1)),
  );
  const [to, setTo] = useState(isoDay(today));
  const invalid = !from || !to || from > to;
  const href = `/api/transactions/statement.csv${qs({
    from: from && new Date(`${from}T00:00:00`).toISOString(),
    to: to && new Date(`${to}T23:59:59.999`).toISOString(),
  })}`;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export statement"
      description="Download every movement in this date range as a CSV file."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="To"
          error={
            from > to ? "The end date must be after the start date" : undefined
          }
        >
          {(id) => (
            <Input
              id={id}
              type="date"
              value={to}
              min={from}
              max={isoDay(today)}
              onChange={(e) => setTo(e.target.value)}
            />
          )}
        </Field>
      </div>
      <a
        href={invalid ? undefined : href}
        aria-disabled={invalid}
        onClick={() => !invalid && setTimeout(onClose, 300)}
        className={clsx(
          "mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-white",
          invalid
            ? "pointer-events-none bg-brand-200"
            : "bg-brand-500 hover:bg-brand-600",
        )}
      >
        <Upload className="size-4" /> Download CSV
      </a>
    </Modal>
  );
}
