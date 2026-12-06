"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { clsx } from "clsx";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Chip,
  DataTable,
  FilterTabs,
  Frame,
  PageTitle,
  Pages,
  PAGE_SIZE,
  Panel,
  SearchBox,
} from "@/components/panels";
import { ReceiptModal } from "@/components/transactions-table";
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Modal,
  StatusBadge,
} from "@/components/ui";
import { api, qs } from "@/lib/api";
import { formatDateTime, formatNaira, shortRef } from "@/lib/format";
import type { Page, Transaction } from "@/lib/types";

const TABS = [
  { id: "", label: "All" },
  { id: "wallet", label: "Wallet" },
  { id: "beneficiary", label: "Beneficiary" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const ICONS = {
  in: ArrowDownLeft,
  out: ArrowUpRight,
  internal: ArrowLeftRight,
};
const COLORS = {
  in: "text-success",
  out: "text-danger",
  internal: "text-brand-500",
};
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function destination(t: Transaction) {
  const recipient = t.beneficiary
    ? t.beneficiary.nickname || t.beneficiary.accountName
    : null;
  switch (t.type) {
    case "salary_payin":
      return `Transfer from ${t.payin?.senderName ?? "your employer"}`;
    case "wallet_allocation":
      return t.wallet ? `${t.wallet.name} Wallet` : t.description;
    case "wallet_withdrawal":
      return t.wallet ? `${t.wallet.name} to salary account` : t.description;
    case "transfer_out":
      return recipient ? `Transfer to ${recipient}` : t.description;
    case "transfer_reversed":
      return recipient ? `Refund from ${recipient}` : t.description;
    default:
      return t.description;
  }
}

function category(t: Transaction) {
  if (t.type === "salary_payin") return "Salary";
  const c = t.wallet?.category ?? t.beneficiary?.category;
  return c ? capitalize(c) : "—";
}

function signedAmount(t: Transaction) {
  const out = t.direction === "out" || t.type === "wallet_allocation";
  return `${out ? "−" : t.direction === "in" ? "" : "+"}${formatNaira(t.amount)}`;
}

/** Waits until typing pauses before searching, so each keystroke isn't a request. */
function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export default function TransactionsPage() {
  const [tab, setTab] = useState<Tab>("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const filters = { category: tab, search: useDebounced(search.trim()) };

  // The API pages by cursor, so page N is fetched with the cursor page N-1 returned.
  const key = JSON.stringify(filters);
  const fresh = {
    key,
    cursors: [undefined] as (string | undefined)[],
    page: 0,
  };
  const [nav, setNav] = useState(fresh);
  const view = nav.key === key ? nav : fresh;
  const list = useQuery({
    queryKey: ["transactions", filters, view.cursors[view.page]],
    queryFn: () =>
      api<Page<Transaction>>(
        `/transactions${qs({ ...filters, cursor: view.cursors[view.page], limit: PAGE_SIZE })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const next = list.data?.nextCursor;
  const onLast = view.page === view.cursors.length - 1;
  const pages =
    view.cursors.length + (onLast && next && !list.isPlaceholderData ? 1 : 0);
  const goTo = (n: number) => {
    const i = n - 1;
    setNav(
      i === view.cursors.length && next
        ? { ...view, cursors: [...view.cursors, next], page: i }
        : { ...view, page: i },
    );
  };
  const items = list.data?.items ?? [];
  const first = view.page * PAGE_SIZE;
  const filtered = !!(filters.category || filters.search);

  return (
    <>
      <PageTitle
        title="Transactions"
        crumb={[{ href: "/dashboard", label: "Dashboard" }]}
        actions={
          <Button onClick={() => setExporting(true)}>
            <Upload className="size-4" /> Export Statement CSV
          </Button>
        }
      />
      <Frame>
        <Panel
          title="Transaction & Splits History"
          tools={
            <>
              <SearchBox
                value={search}
                onChange={setSearch}
                label="Search transactions"
              />
              <FilterTabs options={TABS} value={tab} onChange={setTab} />
            </>
          }
          footer={
            items.length > 0 && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {first + 1}–{first + items.length}{" "}
                  {pages > view.page + 1 ? "" : `of ${first + items.length}`}{" "}
                  entries
                </span>
                <Pages page={view.page + 1} pages={pages} onPage={goTo} />
              </>
            )
          }
        >
          {list.isPending ? (
            <Loading label="Loading transactions…" />
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} retry={() => list.refetch()} />
          ) : !items.length ? (
            <EmptyState
              title={filtered ? "No transactions match" : "No transactions yet"}
              body={
                filtered
                  ? "Try another tab or search term."
                  : "Your salary pay-ins, wallet allocations and transfers will appear here."
              }
            />
          ) : (
            <div
              className={clsx(
                "transition-opacity",
                list.isPlaceholderData && "opacity-60",
              )}
            >
              <DataTable
                minWidth={900}
                head={[
                  "Reference",
                  "Destination",
                  "Category",
                  "Date",
                  "Status",
                  "Amount",
                  "",
                ]}
              >
                {items.map((t) => {
                  const Icon = ICONS[t.direction];
                  return (
                    <tr
                      key={t.id}
                      className="cursor-pointer hover:bg-[#f9f9f9]"
                      onClick={() => setOpen(t.id)}
                    >
                      <td className="whitespace-nowrap text-[#171918]">
                        {shortRef(t)}
                      </td>
                      <td>
                        <span className="flex items-center gap-2 text-[#171918]">
                          <Icon
                            className={clsx(
                              "size-4 shrink-0",
                              COLORS[t.direction],
                            )}
                          />
                          <span className="max-w-64 truncate">
                            {destination(t)}
                          </span>
                        </span>
                      </td>
                      <td>
                        <Chip>{category(t)}</Chip>
                      </td>
                      <td className="whitespace-nowrap text-[#171918]">
                        {formatDateTime(t.createdAt)}
                      </td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td
                        className={clsx(
                          "font-medium whitespace-nowrap",
                          COLORS[t.direction],
                        )}
                      >
                        {signedAmount(t)}
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-label={`Open receipt ${shortRef(t)}`}
                          className="p-1 text-[#171918]"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(t.id);
                          }}
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </DataTable>
              {list.error && (
                <p className="px-4 py-2 text-xs text-danger">
                  Couldn&apos;t load that page. Check your connection and try
                  again.
                </p>
              )}
            </div>
          )}
        </Panel>
      </Frame>
      <ReceiptModal id={open} onClose={() => setOpen(null)} />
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
