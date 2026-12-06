"use client";

import { clsx } from "clsx";
import { ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import {
  formatDateTime,
  formatNaira,
  shortRef,
  TRANSACTION_LABELS,
} from "@/lib/format";
import {
  DataTable,
  FilterTabs,
  Pages,
  PAGE_SIZE,
  Panel,
  SearchBox,
  Chip,
} from "./panels";
import { ReceiptModal } from "./transactions-table";
import { EmptyState, ErrorState, Loading, StatusBadge } from "./ui";

/** One ledger movement as seen from the page showing it; `amount` is signed (+ in, − out). */
export interface ActivityRow {
  id: string;
  type: string;
  description: string;
  amount: number;
  createdAt: string;
  status: string;
}

interface Query {
  isPending: boolean;
  error: unknown;
  refetch: () => unknown;
}

/** Searchable, filterable, paged ledger table. Clicking a row opens its receipt. */
export function ActivityPanel({
  title,
  rows,
  query,
  filters,
  empty,
  receiptIcon,
}: {
  title: string;
  rows: ActivityRow[];
  query: Query;
  filters?: { id: string; label: string; match: (r: ActivityRow) => boolean }[];
  empty: { title: string; body: string };
  /** Show a download icon instead of a chevron (Figma's transfer history). */
  receiptIcon?: boolean;
}) {
  const [filter, setFilter] = useState(filters?.[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = search.trim().toLowerCase();
  const match = filters?.find((f) => f.id === filter)?.match;
  const list = rows.filter(
    (r) => (!match || match(r)) && r.description.toLowerCase().includes(q),
  );
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const Icon = receiptIcon ? Download : ChevronRight;

  return (
    <Panel
      title={title}
      tools={
        <>
          <SearchBox
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            label={`Search ${title.toLowerCase()}`}
          />
          {filters && (
            <FilterTabs
              options={filters}
              value={filter}
              onChange={(v) => {
                setFilter(v);
                setPage(1);
              }}
            />
          )}
        </>
      }
      footer={
        !query.isPending &&
        !query.error && (
          <>
            <span className="text-[#7b7b7b]">
              Showing {shown.length} of {list.length} activity entries
            </span>
            <Pages page={current} pages={pages} onPage={setPage} />
          </>
        )
      }
    >
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => query.refetch()} />
      ) : !shown.length ? (
        <EmptyState
          title={rows.length ? "No matching activity" : empty.title}
          body={rows.length ? "Try another filter or search." : empty.body}
        />
      ) : (
        <DataTable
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
          {shown.map((r) => (
            <tr
              key={r.id}
              className="cursor-pointer hover:bg-[#fafafa]"
              onClick={() => setOpen(r.id)}
            >
              <td className="whitespace-nowrap text-[#171918]">
                {shortRef(r)}
              </td>
              <td className="max-w-[240px] truncate text-[#171918]">
                {r.description}
              </td>
              <td>
                <Chip>{TRANSACTION_LABELS[r.type] ?? r.type}</Chip>
              </td>
              <td className="whitespace-nowrap text-[#171918]">
                {formatDateTime(r.createdAt)}
              </td>
              <td>
                <StatusBadge status={r.status} />
              </td>
              <td
                className={clsx(
                  "font-medium whitespace-nowrap",
                  r.amount >= 0
                    ? "text-brand-500"
                    : r.type.startsWith("transfer")
                      ? "text-danger"
                      : "text-[#171918]",
                )}
              >
                {r.amount >= 0 ? "+" : "−"}
                {formatNaira(Math.abs(r.amount))}
              </td>
              <td className="w-10 text-right">
                <button
                  type="button"
                  aria-label="Open receipt"
                  className="text-[#171918] hover:text-brand-500"
                >
                  <Icon className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <ReceiptModal id={open} onClose={() => setOpen(null)} />
    </Panel>
  );
}
