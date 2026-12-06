"use client";

import { routes } from "@/lib/routes";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { clsx } from "clsx";
import { Eye } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Employee, TestPayinButton } from "@/components/admin";
import {
  DataTable,
  FilterTabs,
  Frame,
  Metric,
  PageTitle,
  Pages,
  Panel,
  SearchBox,
} from "@/components/panels";
import { EmptyState, ErrorState, Loading, StatusBadge } from "@/components/ui";
import { api, qs } from "@/lib/api";
import type { AdminUserRow, Overview, Paged } from "@/lib/admin-types";
import { COUNTRIES } from "@/lib/countries";
import {
  formatDateTime,
  formatNaira,
  fullName,
  maskAccount,
  ordinal,
} from "@/lib/format";

const TABS = [
  { id: "", label: "All" },
  { id: "approved", label: "Verified" },
  { id: "unverified", label: "Unverified" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const countryName = (code: string | null) =>
  COUNTRIES.find((c) => c.code === code)?.name ?? code ?? "—";

export default function UsersPage() {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const overview = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => api<Overview>("/admin/overview"),
  });
  const users = useQuery({
    queryKey: ["admin", "users", term, tab, page],
    queryFn: () =>
      api<Paged<AdminUserRow>>(
        `/admin/users${qs({ search: term || undefined, kycStatus: tab, page })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const o = overview.data;
  const d = users.data;
  const pages = d ? Math.ceil(d.total / d.pageSize) : 0;
  const first = d ? (d.page - 1) * d.pageSize : 0;

  return (
    <>
      <PageTitle
        title="Users"
        current="Manage Users"
        crumb={[{ href: routes.admin.overview, label: "Dashboard" }]}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Metric
          title="Total Users"
          value={o ? String(o.users.total) : "…"}
          caption="Enrolled employees"
        />
        <Metric
          title="Verified Users"
          value={o ? String(o.users.verified) : "…"}
          caption={
            o?.users.total
              ? `${Math.round((o.users.verified / o.users.total) * 100)}% verification rate`
              : " "
          }
        />
        <Metric
          title="Pending Verification"
          value={o ? String(o.users.pendingVerification) : "…"}
          caption="Identity checks in progress or in review"
        />
      </div>
      <Frame>
        <Panel
          title="All Employees"
          tools={
            <>
              <SearchBox
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                label="Search name or email"
              />
              <FilterTabs
                options={TABS}
                value={tab}
                onChange={(t) => {
                  setTab(t);
                  setPage(1);
                }}
              />
            </>
          }
          footer={
            d &&
            d.items.length > 0 && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {first + 1}–{first + d.items.length} of {d.total}{" "}
                  users
                </span>
                <Pages page={d.page} pages={pages} onPage={setPage} />
              </>
            )
          }
        >
          {users.isPending ? (
            <Loading label="Loading users…" />
          ) : users.error && !d ? (
            <ErrorState error={users.error} retry={() => users.refetch()} />
          ) : !d?.items.length ? (
            <EmptyState
              title={term || tab ? "No users match" : "No users yet"}
              body={
                term || tab
                  ? "Try another tab or search term."
                  : "Customers appear here once they sign up."
              }
            />
          ) : (
            <div
              className={clsx(
                "transition-opacity",
                users.isPlaceholderData && "opacity-60",
              )}
            >
              <DataTable
                minWidth={1100}
                head={[
                  "Employee",
                  "Country",
                  "Date Joined",
                  "KYC Verification",
                  "Salary Account",
                  "Total Amount Paid",
                  "Pay date",
                  "Salary Amount",
                  "Action",
                ]}
              >
                {d.items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <Employee person={u} />
                    </td>
                    <td className="whitespace-nowrap text-[#171918]">
                      {countryName(u.country)}
                    </td>
                    <td className="whitespace-nowrap text-[#171918]">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td>
                      <StatusBadge
                        status={u.disabledAt ? "disabled" : u.kycStatus}
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      {u.accountNumber ? (
                        <>
                          <span className="block text-[#171918]">
                            {u.bankName}
                          </span>
                          <span className="block text-xs text-[#7b7b7b]">
                            {maskAccount(u.accountNumber)} NGN
                          </span>
                        </>
                      ) : (
                        <span className="text-[#7b7b7b]">Not opened</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-[#171918]">
                      {formatNaira(u.totalSalary)}
                    </td>
                    <td className="text-[#171918]">
                      {u.expectedPayDay ? ordinal(u.expectedPayDay) : "—"}
                    </td>
                    <td className="whitespace-nowrap text-[#171918]">
                      {u.monthlySalary ? formatNaira(u.monthlySalary) : "—"}
                    </td>
                    <td>
                      <span className="flex items-center justify-end gap-3">
                        {u.testPayinBlocker ? (
                          <span className="text-xs whitespace-nowrap text-[#7b7b7b]">
                            {u.testPayinBlocker}
                          </span>
                        ) : (
                          <TestPayinButton
                            user={u}
                            blocker={null}
                            label="Pay salary"
                            size="sm"
                          />
                        )}
                        <Link
                          href={routes.admin.user(u.id)}
                          aria-label={`View ${fullName(u)}`}
                          className="text-[#171918] hover:text-brand-500"
                        >
                          <Eye className="size-[18px]" />
                        </Link>
                      </span>
                    </td>
                  </tr>
                ))}
              </DataTable>
              {users.error && (
                <p className="px-4 py-2 text-xs text-danger">
                  Couldn&apos;t load that page. Check your connection and try
                  again.
                </p>
              )}
            </div>
          )}
        </Panel>
      </Frame>
    </>
  );
}
