"use client";

import { routes } from "@/lib/routes";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PayinsTable, TestPayinButton } from "@/components/admin";
import {
  Chip,
  DataTable,
  FilterTabs,
  Frame,
  Metric,
  PageTitle,
  Panel,
} from "@/components/panels";
import { toast } from "@/components/toast";
import { TransactionHistory } from "@/components/transaction-history";
import { EmptyState, ErrorState, Loading, StatusBadge } from "@/components/ui";
import { WalletCard } from "@/components/wallet-card";
import { api } from "@/lib/api";
import type { AdminUserDetail } from "@/lib/admin-types";
import { COUNTRIES } from "@/lib/countries";
import {
  formatDate,
  formatDateTime,
  formatNaira,
  formatPercent,
  fullName,
  initials,
  maskAccount,
  ordinal,
} from "@/lib/format";
import { planSplit } from "@/lib/split";

const TABS = [
  { id: "transactions", label: "Transactions" },
  { id: "payins", label: "Pay-ins & Splits" },
  { id: "split", label: "Split" },
  { id: "wallets", label: "Wallets" },
  { id: "beneficiary", label: "Beneficiary" },
  { id: "profile", label: "Profile & Verification" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("transactions");
  const user = useQuery({
    queryKey: ["admin", "user", id],
    queryFn: () => api<AdminUserDetail>(`/admin/users/${id}`),
  });
  if (user.isPending) return <Loading />;
  if (user.error)
    return <ErrorState error={user.error} retry={() => user.refetch()} />;
  const u = user.data;
  const categories = new Set(u.beneficiaries.map((b) => b.category)).size;
  const activeRules = u.rules.items.filter((r) => r.active).length;

  return (
    <>
      <PageTitle
        title="Users"
        current={fullName(u)}
        crumb={[
          { href: routes.admin.overview, label: "Dashboard" },
          { href: routes.admin.users, label: "Manage Users" },
        ]}
      />

      <section className="mb-6 flex flex-wrap items-center gap-4 rounded-3xl bg-[#f4f4f4] p-5 sm:p-8">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xl font-semibold text-white">
          {initials(u)}
        </span>
        <div className="min-w-56 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[28px] text-[#171918]">{fullName(u)}</h1>
            <StatusBadge status={u.kycStatus} />
            {u.disabledAt && <StatusBadge status="disabled" />}
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#555653]">
            <span className="text-base text-[#171918]">{u.email}</span>
            <span>
              Country:{" "}
              {COUNTRIES.find((c) => c.code === u.country)?.name ??
                u.country ??
                "—"}
            </span>
            <span>Joined: {formatDate(u.createdAt)}</span>
          </p>
        </div>
        <div className="sm:text-right">
          <TestPayinButton
            user={u}
            blocker={u.testPayinBlocker}
            label="Pay salary"
          />
          {u.testPayinBlocker && (
            <p className="mt-1 text-xs text-[#7b7b7b]">{u.testPayinBlocker}</p>
          )}
        </div>
      </section>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          title="Active Wallets"
          value={String(u.wallets.items.length)}
          caption={`Cumulative balance: ${formatNaira(u.wallets.totalBalance)}`}
        />
        <Metric
          title="Saved Beneficiaries"
          value={String(u.beneficiaries.length)}
          caption={`Across ${categories} categor${categories === 1 ? "y" : "ies"}`}
        />
        <Metric
          title="Active Split Rules"
          value={String(activeRules)}
          caption={`${u.rules.items.length - activeRules} paused`}
        />
        <Metric
          title="Expected Salary Date"
          value={
            u.expectedPayDay
              ? `${ordinal(u.expectedPayDay)} of month`
              : "Not set"
          }
          caption={
            u.monthlySalary ? `${formatNaira(u.monthlySalary)} expected` : " "
          }
        />
      </div>

      <div className="mb-4 overflow-x-auto">
        <div className="w-max">
          <FilterTabs options={TABS} value={tab} onChange={setTab} />
        </div>
      </div>

      <Frame>
        {tab === "transactions" && (
          <TransactionHistory
            path={`/admin/users/${u.id}/transactions`}
            receipts={false}
            emptyBody="This customer's pay-ins, wallet allocations and transfers will appear here."
          />
        )}
        {tab === "payins" && <PayinsAndRuns user={u} />}
        {tab === "split" && <Rules user={u} />}
        {tab === "wallets" &&
          (u.wallets.items.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {u.wallets.items.map((w) => (
                <WalletCard key={w.id} wallet={w} href={null} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No wallets"
              body="Wallets this customer creates will appear here."
            />
          ))}
        {tab === "beneficiary" && <Beneficiaries user={u} />}
        {tab === "profile" && <ProfileAndKyc user={u} />}
      </Frame>
    </>
  );
}

function PayinsAndRuns({ user: u }: { user: AdminUserDetail }) {
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Salary Pay-ins">
        {u.payins.length ? (
          <PayinsTable items={u.payins} showUser={false} />
        ) : (
          <EmptyState
            title="No pay-ins yet"
            body="Use Pay salary above to send a sandbox salary."
          />
        )}
      </Panel>
      <Panel title="Split Runs">
        {u.runs.length ? (
          <DataTable
            minWidth={640}
            head={["Date", "Trigger", "Salary", "Allocated", "Status", ""]}
          >
            {u.runs.map((run) => (
              <tr key={run.id}>
                <td className="whitespace-nowrap text-[#171918]">
                  {formatDateTime(run.createdAt)}
                </td>
                <td className="text-[#171918] capitalize">{run.trigger}</td>
                <td className="whitespace-nowrap text-[#171918]">
                  {formatNaira(run.baseAmount)}
                </td>
                <td className="whitespace-nowrap text-[#171918]">
                  {formatNaira(run.allocatedAmount)}
                </td>
                <td>
                  <StatusBadge status={run.status} />
                </td>
                <td>
                  <Link
                    href={routes.admin.splitRun(run.id)}
                    className="text-brand-500 hover:underline"
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title="No split runs yet"
            body="A split runs automatically when a salary arrives."
          />
        )}
      </Panel>
    </div>
  );
}

function Rules({ user: u }: { user: AdminUserDetail }) {
  const plan = u.monthlySalary
    ? planSplit(u.monthlySalary, u.rules.items)
    : null;
  const amount = (id: string) =>
    plan?.lines.find((l) => l.rule.id === id)?.amount;
  return (
    <Panel title="All Split Rules">
      {u.rules.items.length ? (
        <DataTable
          minWidth={760}
          head={[
            "Priority",
            "Rule Name",
            "Destination",
            "Method",
            "Date Created",
            "Per Salary",
            "Status",
          ]}
        >
          {u.rules.items.map((r) => {
            const per = amount(r.id);
            return (
              <tr key={r.id}>
                <td className="text-[#171918]">{r.priority}</td>
                <td className="text-[#171918]">{r.name || "—"}</td>
                <td className="text-[#171918]">
                  {r.destination.name} (
                  {r.destination.type === "wallet"
                    ? "wallet"
                    : (r.destination.bankName ?? "bank")}
                  )
                </td>
                <td className="whitespace-nowrap text-[#171918]">
                  {r.method === "fixed"
                    ? formatNaira(r.value)
                    : formatPercent(r.value)}
                </td>
                <td className="whitespace-nowrap text-[#171918]">
                  {formatDateTime(r.createdAt)}
                </td>
                <td className="whitespace-nowrap text-[#171918]">
                  {!r.active
                    ? "—"
                    : per === undefined
                      ? "—"
                      : per === 0
                        ? "Skipped"
                        : formatNaira(per)}
                </td>
                <td>
                  <StatusBadge status={r.active ? "active" : "paused"} />
                </td>
              </tr>
            );
          })}
        </DataTable>
      ) : (
        <EmptyState
          title="No split rules"
          body="Rules this customer sets up will appear here."
        />
      )}
    </Panel>
  );
}

function Beneficiaries({ user: u }: { user: AdminUserDetail }) {
  return (
    <Panel title="All Beneficiaries">
      {u.beneficiaries.length ? (
        <DataTable
          minWidth={640}
          head={[
            "Recipient / Entity",
            "Bank Name",
            "Account Number",
            "Category",
            "Added",
          ]}
        >
          {u.beneficiaries.map((b) => (
            <tr key={b.id}>
              <td className="text-[#171918]">{b.nickname || b.accountName}</td>
              <td className="text-[#171918]">{b.bankName}</td>
              <td className="text-[#171918]">{maskAccount(b.accountNumber)}</td>
              <td>
                <Chip>{b.category}</Chip>
              </td>
              <td className="whitespace-nowrap text-[#171918]">
                {formatDate(b.createdAt)}
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState
          title="No beneficiaries"
          body="Bank recipients this customer saves will appear here."
        />
      )}
    </Panel>
  );
}

function ProfileAndKyc({ user: u }: { user: AdminUserDetail }) {
  const a = u.salaryAccount;
  const latestId = u.kyc.find((k) => k.idNumberMasked);
  const details = [
    ["Employer", u.employerName ?? "—"],
    ["Salary Amount", u.monthlySalary ? formatNaira(u.monthlySalary) : "—"],
    ["Phone Number", u.phone ?? "—"],
    [
      "Government ID",
      latestId
        ? `${latestId.idType?.toUpperCase()} ${latestId.idNumberMasked}`
        : "—",
    ],
    ["Email verified", u.emailVerified ? "Yes" : "No"],
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <Panel title="Account Details">
        <div className="p-4 text-sm">
          {a ? (
            <dl>
              <div className="flex items-start justify-between">
                <dt className="text-[#555653]">Account Number:</dt>
                <button
                  type="button"
                  aria-label="Copy account number"
                  className="text-[#171918] hover:text-brand-500"
                  onClick={() =>
                    navigator.clipboard.writeText(a.accountNumber).then(
                      () => toast("Account number copied"),
                      () => toast("Couldn't copy the account number", "error"),
                    )
                  }
                >
                  <Copy className="size-[18px]" />
                </button>
              </div>
              <dd className="mt-1 text-[32px] leading-10 tracking-wide text-[#171918]">
                {a.accountNumber}
              </dd>
              <dt className="mt-4 text-[#555653]">Account Name:</dt>
              <dd className="text-[#171918]">{a.accountName}</dd>
              <dt className="mt-3 text-[#555653]">Bank Name:</dt>
              <dd className="text-[#171918]">{a.bankName}</dd>
              <dt className="mt-3 text-[#555653]">Balance not yet split:</dt>
              <dd className="text-[#171918]">{formatNaira(a.balance)}</dd>
            </dl>
          ) : (
            <p className="text-[#555653]">
              No salary account yet. It opens once identity is verified.
            </p>
          )}
        </div>
        <h3 className="border-t border-[#e4e4e4] px-4 pt-4 text-lg text-[#171918]">
          Other Details
        </h3>
        <dl className="space-y-3 p-4 text-sm">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[#555653]">{label}:</dt>
              <dd className="text-[#171918]">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="KYC Verification Checklist">
        {u.kyc.length ? (
          <ul className="divide-y divide-[#f1f1f1]">
            {u.kyc.map((k) => (
              <li
                key={k.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4"
              >
                <div>
                  <p className="text-[#171918]">
                    {k.idType
                      ? `${k.idType.toUpperCase()} ${k.idNumberMasked ?? ""}`
                      : "ID document"}{" "}
                    + liveness
                  </p>
                  <p className="text-xs text-[#7b7b7b]">
                    Submitted: {formatDateTime(k.createdAt)} · Step: {k.step}
                  </p>
                  {k.matchedName && (
                    <p className="text-xs text-[#7b7b7b]">
                      Matched name: {k.matchedName}
                    </p>
                  )}
                  {k.failureReason && (
                    <p className="mt-1 text-xs text-danger">
                      {k.failureReason}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <StatusBadge status={k.status} />
                  <p className="mt-1 text-xs text-[#7b7b7b] capitalize">
                    by: {k.provider}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No identity checks yet"
            body="Checks appear here once the customer starts KYC."
          />
        )}
      </Panel>
    </div>
  );
}
