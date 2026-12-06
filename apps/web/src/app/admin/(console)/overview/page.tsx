"use client";

import type { Route } from "next";
import { routes } from "@/lib/routes";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Eye, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Employee, TestBadge } from "@/components/admin";
import {
  DataTable,
  Frame,
  Metric,
  Panel,
  SearchBox,
} from "@/components/panels";
import {
  EmptyState,
  ErrorState,
  Loading,
  StatusBadge,
  statusLabel,
} from "@/components/ui";
import { api } from "@/lib/api";
import type { Overview, Person } from "@/lib/admin-types";
import { formatDate, formatNaira, fullName } from "@/lib/format";
import { useMe } from "@/lib/session";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
};

const matches = (p: Person, term: string) =>
  `${fullName(p)} ${p.email}`.toLowerCase().includes(term.trim().toLowerCase());

function FullLink({ href, label }: { href: Route; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1 text-brand-500 hover:underline"
    >
      {label} <ChevronRight className="size-4" />
    </Link>
  );
}

export default function OverviewPage() {
  const me = useMe();
  const overview = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => api<Overview>("/admin/overview"),
  });
  const [userSearch, setUserSearch] = useState("");
  const [payinSearch, setPayinSearch] = useState("");
  if (overview.isPending) return <Loading />;
  if (overview.error)
    return (
      <ErrorState error={overview.error} retry={() => overview.refetch()} />
    );
  const o = overview.data;
  const users = o.recentUsers.filter((u) => matches(u, userSearch));
  const payins = o.recentPayins.filter(
    (p) =>
      matches(p.user, payinSearch) ||
      p.providerReference
        .toLowerCase()
        .includes(payinSearch.trim().toLowerCase()),
  );
  const rate = o.users.total
    ? Math.round((o.users.verified / o.users.total) * 100)
    : 0;

  return (
    <>
      <div className="mb-8">
        <h1 className="text-[32px] text-[#171918]">
          {greeting()}, {me.data?.firstName}!
        </h1>
        <p className="mt-2 text-[#555653]">
          {new Intl.DateTimeFormat("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date())}
        </p>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          title="Total Users"
          value={String(o.users.total)}
          caption="Enrolled employees"
          extra={
            <Link
              href={routes.admin.users}
              className="text-brand-500 hover:underline"
            >
              Browse/view all
            </Link>
          }
          href={routes.admin.users}
        />
        <Metric
          title="Verified Users"
          value={String(o.users.verified)}
          caption={`${rate}% verification rate`}
          href={routes.admin.users}
        />
        <Metric
          title="Pending Verification"
          value={String(o.users.pendingVerification)}
          caption="Identity checks in progress or in review"
          href={routes.admin.users}
        />
        <Metric
          title="Total Salary Paid"
          value={formatNaira(o.salary.total)}
          caption={`Paid in to ${o.salary.recipients} employee${o.salary.recipients === 1 ? "" : "s"}`}
          href={routes.admin.payins}
        />
      </div>
      <Frame className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Recent Users"
          tools={
            <SearchBox
              value={userSearch}
              onChange={setUserSearch}
              label="Search recent users"
            />
          }
          footer={
            users.length > 0 && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {users.length} of {o.users.total} users
                </span>
                <FullLink href={routes.admin.users} label="View Full List" />
              </>
            )
          }
        >
          {!o.recentUsers.length ? (
            <EmptyState
              title="No customers yet"
              body="New sign-ups will appear here."
            />
          ) : !users.length ? (
            <EmptyState
              title="No users match"
              body="Try another name or email."
            />
          ) : (
            <DataTable
              minWidth={560}
              head={["Employee", "Joined", "Verification", "Status", "Action"]}
            >
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Employee person={u} />
                  </td>
                  <td className="whitespace-nowrap text-[#171918]">
                    {formatDate(u.createdAt)}
                  </td>
                  <td className="whitespace-nowrap text-[#171918]">
                    {statusLabel(u.kycStatus)}
                  </td>
                  <td>
                    <StatusBadge
                      status={u.disabledAt ? "disabled" : "active"}
                    />
                  </td>
                  <td>
                    <Link
                      href={routes.admin.user(u.id)}
                      aria-label={`View ${fullName(u)}`}
                      className="text-[#171918] hover:text-brand-500"
                    >
                      <Eye className="size-[18px]" />
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
        <Panel
          title="Recent Salary payment"
          tools={
            <SearchBox
              value={payinSearch}
              onChange={setPayinSearch}
              label="Search recent salary payments"
            />
          }
          footer={
            payins.length > 0 && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {payins.length} of {o.salary.count} payments
                </span>
                <FullLink href={routes.admin.payins} label="View Full Ledger" />
              </>
            )
          }
        >
          {!o.recentPayins.length ? (
            <EmptyState
              title="No salary payments yet"
              body="Send a test pay-in from a verified customer's page."
            />
          ) : !payins.length ? (
            <EmptyState
              title="No payments match"
              body="Try another name, email or reference."
            />
          ) : (
            <DataTable
              minWidth={560}
              head={["Employee", "Pay ID", "Split", "Amount", "Action"]}
            >
              {payins.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Employee person={p.user} />
                  </td>
                  <td
                    className="max-w-40 truncate text-[#171918]"
                    title={p.providerReference}
                  >
                    {p.providerReference}
                  </td>
                  <td className="whitespace-nowrap">
                    {p.runStatus ? (
                      <StatusBadge status={p.runStatus} />
                    ) : (
                      <span className="text-[#7b7b7b]">Not run</span>
                    )}{" "}
                    {p.isTest && <TestBadge />}
                  </td>
                  <td className="whitespace-nowrap text-success">
                    {formatNaira(p.amount)}
                  </td>
                  <td>
                    {p.runId ? (
                      <Link
                        href={routes.admin.splitRun(p.runId)}
                        aria-label="View split"
                        className="text-[#171918] hover:text-brand-500"
                      >
                        <Receipt className="size-[18px]" />
                      </Link>
                    ) : (
                      <span className="text-[#7b7b7b]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
      </Frame>
    </>
  );
}
