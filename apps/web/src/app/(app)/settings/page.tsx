"use client";

import { routes } from "@/lib/routes";
import { toKobo } from "@paysplit/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, Copy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  PersonalDetails,
  SaveButton,
  Section,
  Security,
  Toggle,
  useSaved,
} from "@/components/account-settings";
import { Frame, PageTitle } from "@/components/panels";
import { useSalaryAccount } from "@/components/salary-account-card";
import { toast } from "@/components/toast";
import {
  ErrorState,
  Field,
  FormError,
  Input,
  Loading,
  Select,
  statusLabel,
} from "@/components/ui";
import { WalletIcon } from "@/components/wallet-card";
import { api } from "@/lib/api";
import {
  formatNaira,
  fullName,
  initials,
  ordinal,
  WALLET_COLORS,
} from "@/lib/format";
import type { Profile, Wallet } from "@/lib/types";

const SUPPORT_EMAIL = "support@paysplit.app";

export default function SettingsPage() {
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Profile>("/me/profile"),
  });
  if (profile.isPending) return <Loading />;
  if (profile.error)
    return <ErrorState error={profile.error} retry={() => profile.refetch()} />;
  const p = profile.data;

  return (
    <>
      <PageTitle
        title="Profile & Setting"
        crumb={[{ href: routes.dashboard, label: "Dashboard" }]}
      />
      <Frame className="grid items-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <ProfileCard profile={p} />
          <AccountDetails />
          <Help />
        </div>
        <div className="flex flex-col gap-4">
          <PersonalDetails user={p} country={p.country} />
          <IncomeDetails profile={p} />
          <Notifications profile={p} />
          <Security />
        </div>
      </Frame>
    </>
  );
}

function copy(value: string, label: string) {
  navigator.clipboard.writeText(value).then(
    () => toast(`${label} copied`),
    () => toast(`Couldn't copy the ${label.toLowerCase()}`, "error"),
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => copy(value, label)}
      className="text-[#171918] hover:text-brand-500"
    >
      <Copy className="size-[18px]" />
    </button>
  );
}

function ProfileCard({ profile }: { profile: Profile }) {
  const accountId = profile.id.slice(0, 8).toUpperCase();
  const since = new Date(profile.createdAt).toLocaleDateString("en-NG", {
    month: "long",
    year: "numeric",
  });
  return (
    <section className="rounded-3xl bg-linear-to-b from-[#eaf6ff] to-[#f9f9f9] p-4">
      <div className="flex items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-500 text-lg font-semibold text-white ring-4 ring-white">
          {initials(profile)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-2xl text-[#171918]">
            {fullName(profile)}
          </p>
          <p className="text-sm text-[#555653]">
            {profile.kycStatus === "approved"
              ? "Identity verified"
              : `Identity ${statusLabel(profile.kycStatus).toLowerCase()}`}
          </p>
        </div>
      </div>
      <dl className="mt-6 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#555653]">Account ID:</dt>
          <dd className="flex items-center gap-2 text-[#171918]">
            {accountId} <CopyButton value={accountId} label="Account ID" />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#555653]">Member since:</dt>
          <dd className="text-[#171918]">{since}</dd>
        </div>
      </dl>
    </section>
  );
}

function AccountDetails() {
  const account = useSalaryAccount();
  const wallets = useQuery({
    queryKey: ["wallets"],
    queryFn: () => api<{ items: Wallet[] }>("/wallets"),
  });
  const a = account.data;

  return (
    <section className="flex flex-col gap-2 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
      <h2 className="px-3 pt-2 text-lg text-[#171918]">Account Details</h2>
      <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-4">
        {account.isPending ? (
          <div className="h-32 animate-pulse rounded-xl bg-gray-100" />
        ) : account.error ? (
          <ErrorState error={account.error} retry={() => account.refetch()} />
        ) : !a ? (
          <p className="text-sm text-[#555653]">
            Your salary account isn&apos;t open yet.{" "}
            <Link
              href={routes.salaryAccount}
              className="text-brand-500 hover:underline"
            >
              Open it now
            </Link>
          </p>
        ) : (
          <dl className="text-sm">
            <div className="flex items-start justify-between">
              <dt className="text-[#555653]">Account Number:</dt>
              <CopyButton value={a.accountNumber} label="Account number" />
            </div>
            <dd className="mt-1 text-[32px] leading-10 tracking-wide text-[#171918]">
              {a.accountNumber}
            </dd>
            <dt className="mt-4 text-[#555653]">Account Name:</dt>
            <dd className="text-[#171918]">{a.accountName}</dd>
            <dt className="mt-3 text-[#555653]">Bank Name:</dt>
            <dd className="text-[#171918]">{a.bankName}</dd>
          </dl>
        )}
      </div>

      <div className="flex items-center justify-between px-3 pt-2">
        <h3 className="text-lg text-[#171918]">Wallets</h3>
        <Link
          href={routes.wallets}
          className="text-sm text-brand-500 hover:underline"
        >
          View all
        </Link>
      </div>
      {wallets.isPending ? (
        <div className="h-16 animate-pulse rounded-[20px] bg-white" />
      ) : wallets.error ? (
        <ErrorState error={wallets.error} retry={() => wallets.refetch()} />
      ) : wallets.data.items.length === 0 ? (
        <p className="rounded-[20px] border border-[#e4e4e4] bg-white p-4 text-sm text-[#555653]">
          No wallets yet.{" "}
          <Link
            href={routes.wallets}
            className="text-brand-500 hover:underline"
          >
            Create one
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {wallets.data.items.slice(0, 3).map((w, i) => (
            <li key={w.id}>
              <Link
                href={routes.wallet(w.id)}
                className="flex items-center gap-3 rounded-[20px] border border-white p-3 hover:brightness-[0.98]"
                style={{
                  background: `linear-gradient(90deg, ${w.color ?? WALLET_COLORS[i % WALLET_COLORS.length]}1f, #ffffff)`,
                }}
              >
                <WalletIcon wallet={w} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-black">
                    {w.name}
                  </span>
                  <span className="block truncate text-xs text-[#555653]">
                    {w.category}
                  </span>
                </span>
                <span className="whitespace-nowrap text-[#171918]">
                  {formatNaira(w.balance)}
                </span>
                <ChevronRight className="size-[18px] text-[#555653]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Help() {
  return (
    <Section title="Here to help">
      <p className="text-sm text-[#555653]">
        Questions about your account? Our support team is available around the
        clock.
      </p>
      <a
        href={`mailto:${SUPPORT_EMAIL}`}
        className="mt-4 inline-block text-sm text-brand-500 hover:underline"
      >
        Contact support →
      </a>
    </Section>
  );
}

function IncomeDetails({ profile }: { profile: Profile }) {
  const saved = useSaved();
  const initial = {
    employerName: profile.employerName ?? "",
    salary: profile.monthlySalary ? String(profile.monthlySalary / 100) : "",
    payDay: profile.expectedPayDay ?? 25,
  };
  const [employerName, setEmployerName] = useState(initial.employerName);
  const [salary, setSalary] = useState(initial.salary);
  const [payDay, setPayDay] = useState(initial.payDay);
  const validSalary = toKobo(salary) > 0;
  const dirty =
    employerName.trim() !== initial.employerName ||
    salary !== initial.salary ||
    payDay !== initial.payDay;
  const save = useMutation({
    mutationFn: () =>
      api("/me/onboarding", {
        method: "PUT",
        body: {
          country: profile.country ?? "NG",
          phone: profile.phone,
          employerName: employerName.trim(),
          monthlySalary: toKobo(salary),
          expectedPayDay: payDay,
        },
      }),
    onSuccess: saved,
  });
  return (
    <Section
      title="Salary Income Source"
      action={
        <SaveButton
          dirty={dirty}
          valid={validSalary && !!employerName.trim()}
          loading={save.isPending}
          onClick={() => save.mutate()}
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Employer"
          className="sm:col-span-2"
          error={employerName.trim() ? undefined : "Enter your employer"}
        >
          {(id) => (
            <Input
              id={id}
              value={employerName}
              onChange={(e) => setEmployerName(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Monthly Salary Amount"
          error={salary && !validSalary ? "Enter a valid amount" : undefined}
          hint="Used to preview your splits. Real splits use the salary that arrives."
        >
          {(id) => (
            <div className="flex">
              <span className="flex h-11 items-center rounded-l-xl border border-r-0 border-gray-300 bg-gray-50 px-3 text-sm text-gray-700">
                NGN
              </span>
              <Input
                id={id}
                inputMode="decimal"
                placeholder="850,000"
                className="rounded-l-none"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
              />
            </div>
          )}
        </Field>
        <Field label="Expected Payday Day of Month">
          {(id) => (
            <Select
              id={id}
              value={payDay}
              onChange={(e) => setPayDay(Number(e.target.value))}
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {ordinal(d)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {save.error && (
        <div className="mt-4">
          <FormError error={save.error} />
        </div>
      )}
    </Section>
  );
}

const CHANNELS = [
  {
    key: "inApp",
    label: "In-app notifications",
    body: "Salary arrivals, splits and transfer updates in the bell menu.",
  },
  {
    key: "email",
    label: "Email notifications",
    body: "The same updates, sent to your email address.",
  },
] as const;

function Notifications({ profile }: { profile: Profile }) {
  const saved = useSaved();
  const [prefs, setPrefs] = useState(
    profile.notificationPreferences ?? { email: true, inApp: true },
  );
  const save = useMutation({
    mutationFn: ({ next }: { next: typeof prefs; prev: typeof prefs }) =>
      api("/me/preferences", { method: "PUT", body: next }),
    onSuccess: saved,
    onError: (error, { prev }) => {
      setPrefs(prev);
      toast(
        `Couldn't save your notification settings: ${error.message}`,
        "error",
      );
    },
  });
  return (
    <Section title="Notifications">
      <ul className="divide-y divide-[#f1f1f1]">
        {CHANNELS.map((c) => (
          <li
            key={c.key}
            className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
          >
            <div>
              <p className="text-[#171918]">{c.label}</p>
              <p className="text-sm text-[#555653]">{c.body}</p>
            </div>
            <Toggle
              label={c.label}
              checked={prefs[c.key]}
              disabled={save.isPending}
              onChange={() => {
                const next = { ...prefs, [c.key]: !prefs[c.key] };
                setPrefs(next);
                save.mutate({ next, prev: prefs });
              }}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}
