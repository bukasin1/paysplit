"use client";

/** Create/edit forms shared by the setup wizard and the app pages. */

import { zodResolver } from "@hookform/resolvers/zod";
import {
  BENEFICIARY_CATEGORIES,
  formatNaira,
  ruleAmount,
  toBasisPoints,
  toKobo,
  WALLET_CATEGORIES,
} from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { clsx } from "clsx";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { api } from "@/lib/api";
import { WALLET_COLORS } from "@/lib/format";
import type { Bank, Beneficiary, Rule, RuleList, Wallet } from "@/lib/types";
import { Button, Field, FormError, Input, Segmented, Select } from "./ui";

const optionalAmount = z
  .string()
  .refine((v) => !v || toKobo(v) > 0, "Enter a valid amount");

const walletFormSchema = z.object({
  name: z.string().trim().min(1, "Give the wallet a name").max(60),
  category: z.string().min(1),
  description: z.string().trim().max(200),
  targetAmount: optionalAmount,
  color: z.string(),
});

export function WalletForm({
  wallet,
  onDone,
}: {
  wallet?: Wallet;
  onDone: (wallet: Wallet) => void;
}) {
  const client = useQueryClient();
  const form = useForm({
    resolver: zodResolver(walletFormSchema),
    defaultValues: {
      name: wallet?.name ?? "",
      category: wallet?.category ?? WALLET_CATEGORIES[0],
      description: wallet?.description ?? "",
      targetAmount: wallet?.targetAmount
        ? String(wallet.targetAmount / 100)
        : "",
      color: wallet?.color ?? WALLET_COLORS[0],
    },
  });
  const save = useMutation({
    mutationFn: (v: z.infer<typeof walletFormSchema>) => {
      const body = {
        ...v,
        description: v.description || null,
        targetAmount: v.targetAmount ? toKobo(v.targetAmount) : null,
      };
      return wallet
        ? api<Wallet>(`/wallets/${wallet.id}`, { method: "PATCH", body })
        : api<Wallet>("/wallets", { body });
    },
    onSuccess: (saved) => {
      client.invalidateQueries({ queryKey: ["wallets"] });
      onDone(saved);
    },
  });
  const { errors } = form.formState;
  const color = useWatch({ control: form.control, name: "color" });

  return (
    <form
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
      noValidate
    >
      <Field label="Wallet name" error={errors.name?.message}>
        {(id) => (
          <Input
            id={id}
            placeholder="e.g. Rent fund"
            {...form.register("name")}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          {(id) => (
            <Select id={id} {...form.register("category")}>
              {WALLET_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Savings target (₦, optional)"
          error={errors.targetAmount?.message}
        >
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              placeholder="1,000,000"
              {...form.register("targetAmount")}
            />
          )}
        </Field>
      </div>
      <Field label="Description (optional)">
        {(id) => (
          <Input
            id={id}
            placeholder="What is this wallet for?"
            {...form.register("description")}
          />
        )}
      </Field>
      <div>
        <p className="mb-2 text-sm font-medium text-gray-700">Colour</p>
        <div className="flex gap-2">
          {WALLET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              onClick={() => form.setValue("color", c)}
              className={clsx(
                "size-8 rounded-full ring-offset-2",
                color === c && "ring-2 ring-gray-900",
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <FormError error={save.error} />
      <Button type="submit" className="w-full" loading={save.isPending}>
        {wallet ? "Save changes" : "Create wallet"}
      </Button>
    </form>
  );
}

export function useBanks() {
  return useQuery({
    queryKey: ["banks"],
    queryFn: () => api<Bank[]>("/banks"),
    staleTime: 60 * 60_000,
  });
}

interface ResolvedAccount {
  accountName: string;
  accountNumber: string;
  bankCode: string;
  bankName: string;
}

/** New recipients: look up the account name with the bank first, then save. Existing: edit labels only. */
export function BeneficiaryForm({
  beneficiary,
  onDone,
}: {
  beneficiary?: Beneficiary;
  onDone: (b: Beneficiary) => void;
}) {
  const client = useQueryClient();
  const banks = useBanks();
  const [bankCode, setBankCode] = useState(beneficiary?.bankCode ?? "");
  const [accountNumber, setAccountNumber] = useState(
    beneficiary?.accountNumber ?? "",
  );
  const [resolved, setResolved] = useState<ResolvedAccount | null>(null);
  const [nickname, setNickname] = useState(beneficiary?.nickname ?? "");
  const [category, setCategory] = useState(
    beneficiary?.category ?? BENEFICIARY_CATEGORIES[0],
  );
  const [narration, setNarration] = useState(beneficiary?.narration ?? "");

  const lookup = useMutation({
    mutationFn: () =>
      api<ResolvedAccount>("/banks/resolve-account", {
        body: { bankCode, accountNumber },
      }),
    onSuccess: setResolved,
  });
  const save = useMutation({
    mutationFn: () => {
      const labels = {
        nickname: nickname || null,
        category,
        narration: narration || null,
      };
      return beneficiary
        ? api<Beneficiary>(`/beneficiaries/${beneficiary.id}`, {
            method: "PATCH",
            body: labels,
          })
        : api<Beneficiary>("/beneficiaries", {
            body: { bankCode, accountNumber, ...labels },
          });
    },
    onSuccess: (saved) => {
      client.invalidateQueries({ queryKey: ["beneficiaries"] });
      client.invalidateQueries({ queryKey: ["rules"] });
      onDone(saved);
    },
  });

  const editing = !!beneficiary;
  const canLookup = /^\d{10}$/.test(accountNumber) && !!bankCode;

  return (
    <div className="space-y-4">
      <Field label="Bank" error={banks.error?.message}>
        {(id) => (
          <Select
            id={id}
            disabled={editing || banks.isPending}
            value={bankCode}
            onChange={(e) => {
              setBankCode(e.target.value);
              setResolved(null);
            }}
          >
            <option value="">
              {banks.isPending ? "Loading banks…" : "Select a bank"}
            </option>
            {editing && (
              <option value={beneficiary.bankCode}>
                {beneficiary.bankName}
              </option>
            )}
            {banks.data?.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Account number" error={lookup.error?.message}>
        {(id) => (
          <div className="flex gap-2">
            <Input
              id={id}
              disabled={editing}
              inputMode="numeric"
              maxLength={10}
              placeholder="10 digits"
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value.replace(/\D/g, ""));
                setResolved(null);
              }}
            />
            {!editing && (
              <Button
                variant="outline"
                disabled={!canLookup}
                loading={lookup.isPending}
                onClick={() => lookup.mutate()}
              >
                Verify
              </Button>
            )}
          </div>
        )}
      </Field>
      {(resolved || editing) && (
        <>
          <div className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800">
            <CheckCircle2 className="size-4" />
            <span className="font-medium">
              {resolved?.accountName ?? beneficiary?.accountName}
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nickname (optional)">
              {(id) => (
                <Input
                  id={id}
                  placeholder="e.g. Mum"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              )}
            </Field>
            <Field label="Category">
              {(id) => (
                <Select
                  id={id}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {BENEFICIARY_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label="Transfer narration (optional)">
            {(id) => (
              <Input
                id={id}
                maxLength={60}
                placeholder="Shown on their statement"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
              />
            )}
          </Field>
          <FormError error={save.error} />
          <Button
            className="w-full"
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            {editing ? "Save changes" : "Add recipient"}
          </Button>
        </>
      )}
    </div>
  );
}

type Destination = { type: "wallet" | "beneficiary"; id: string; name: string };

export function RuleForm({
  rule,
  salary,
  defaultDestination,
  destination: preset,
  onDone,
}: {
  rule?: Rule;
  /** Pre-selects this wallet or recipient for a new rule. */
  destination?: { type: Destination["type"]; id: string };
  /** Monthly salary in kobo, for the live preview. */
  salary?: number | null;
  defaultDestination?: Destination["type"];
  onDone: () => void;
}) {
  const client = useQueryClient();
  const wallets = useQuery({
    queryKey: ["wallets"],
    queryFn: () => api<{ items: Wallet[] }>("/wallets"),
  });
  const beneficiaries = useQuery({
    queryKey: ["beneficiaries"],
    queryFn: () => api<Beneficiary[]>("/beneficiaries"),
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api<RuleList>("/rules"),
  });

  const [method, setMethod] = useState<Rule["method"]>(
    rule?.method ?? "percentage",
  );
  const [value, setValue] = useState(
    rule
      ? String(rule.method === "fixed" ? rule.value / 100 : rule.value / 100)
      : "",
  );
  const [priority, setPriority] = useState(rule?.priority ?? 1);
  const [destination, setDestination] = useState(
    rule
      ? `${rule.destination.type}:${rule.destination.id}`
      : preset
        ? `${preset.type}:${preset.id}`
        : "",
  );

  const taken = new Set(
    rules.data?.items
      .filter((r) => r.id !== rule?.id)
      .map((r) => `${r.destination.type}:${r.destination.id}`),
  );
  const options: Destination[] = [
    ...(wallets.data?.items.map((w) => ({
      type: "wallet" as const,
      id: w.id,
      name: w.name,
    })) ?? []),
    ...(beneficiaries.data?.map((b) => ({
      type: "beneficiary" as const,
      id: b.id,
      name: `${b.nickname || b.accountName} · ${b.bankName}`,
    })) ?? []),
  ].filter((d) => !taken.has(`${d.type}:${d.id}`));
  const ordered = defaultDestination
    ? [...options].sort(
        (a, b) =>
          Number(b.type === defaultDestination) -
          Number(a.type === defaultDestination),
      )
    : options;

  const parsed = method === "fixed" ? toKobo(value) : toBasisPoints(value);
  const valid =
    Number.isFinite(parsed) &&
    parsed > 0 &&
    (method === "fixed" || parsed <= 10_000);
  const otherPercent =
    (rules.data?.totalPercentage ?? 0) -
    (rule?.method === "percentage" && rule.active ? rule.value : 0);
  const overCap =
    method === "percentage" && valid && otherPercent + parsed > 10_000;

  const save = useMutation({
    mutationFn: () => {
      const fields = { method, value: parsed, priority };
      if (rule)
        return api(`/rules/${rule.id}`, { method: "PATCH", body: fields });
      const [type, id] = destination.split(":");
      return api("/rules", { body: { ...fields, destination: { type, id } } });
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rules"] });
      client.invalidateQueries({ queryKey: ["split-preview"] });
      onDone();
    },
  });

  return (
    <div className="space-y-4">
      <Field
        label="Destination"
        hint={
          !rule && !options.length
            ? "Every wallet and recipient already has a rule."
            : undefined
        }
      >
        {(id) => (
          <Select
            id={id}
            disabled={!!rule}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          >
            {rule ? (
              <option value={destination}>{rule.destination.name}</option>
            ) : (
              <option value="">Choose a wallet or recipient</option>
            )}
            {!rule &&
              ordered.map((d) => (
                <option key={`${d.type}:${d.id}`} value={`${d.type}:${d.id}`}>
                  {d.type === "wallet" ? "Wallet" : "Recipient"} — {d.name}
                </option>
              ))}
          </Select>
        )}
      </Field>
      <div>
        <p className="mb-2 text-sm font-medium text-gray-700">Split method</p>
        <Segmented
          value={method}
          onChange={(m) => {
            setMethod(m);
            setValue("");
          }}
          options={[
            { value: "percentage", label: "Percentage" },
            { value: "fixed", label: "Fixed amount" },
          ]}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={method === "fixed" ? "Amount (₦)" : "Percentage of salary"}
          error={
            value && !valid
              ? method === "fixed"
                ? "Enter a valid amount"
                : "Enter a percentage between 0.01 and 100"
              : overCap
                ? `Your percentage rules would total ${(otherPercent + parsed) / 100}%. Keep them at or under 100%.`
                : undefined
          }
          hint={
            valid && salary
              ? `≈ ${formatNaira(ruleAmount(method, parsed, salary))} of a ${formatNaira(salary)} salary`
              : undefined
          }
        >
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              placeholder={method === "fixed" ? "100,000" : "10"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </Field>
        <Field label="Priority" hint="1 runs first.">
          {(id) => (
            <Select
              id={id}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <FormError error={save.error} />
      <Button
        className="w-full"
        disabled={!valid || overCap || (!rule && !destination)}
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        {rule ? "Save rule" : "Create rule"}
      </Button>
    </div>
  );
}
