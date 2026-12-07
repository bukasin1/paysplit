"use client";

/** Searchable, tabbed and paged ledger history (Figma "Transaction & Splits History"). */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { clsx } from "clsx";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Chip,
  DataTable,
  FilterTabs,
  Pages,
  PAGE_SIZE,
  Panel,
  SearchBox,
} from "./panels";
import { ReceiptModal } from "./transactions-table";
import { EmptyState, ErrorState, Loading, StatusBadge } from "./ui";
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
      return recipient ? `Refund: transfer to ${recipient}` : t.description;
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

export function TransactionHistory({
  path,
  receipts = true,
  emptyBody = "Your salary pay-ins, wallet allocations and transfers will appear here.",
}: {
  /** List endpoint that takes the `/transactions` filters and cursor. */
  path: string;
  /** Rows open the receipt; the receipt endpoint is the customer's own. */
  receipts?: boolean;
  emptyBody?: string;
}) {
  const [tab, setTab] = useState<Tab>("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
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
    queryKey: [path, filters, view.cursors[view.page]],
    queryFn: () =>
      api<Page<Transaction>>(
        `${path}${qs({ ...filters, cursor: view.cursors[view.page], limit: PAGE_SIZE })}`,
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
            body={filtered ? "Try another tab or search term." : emptyBody}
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
                    className={clsx(
                      receipts && "cursor-pointer hover:bg-[#f9f9f9]",
                    )}
                    onClick={() => receipts && setOpen(t.id)}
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
                      {receipts && (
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
                      )}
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
      {receipts && <ReceiptModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
