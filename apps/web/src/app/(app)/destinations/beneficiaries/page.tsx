"use client";

import { routes } from "@/lib/routes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BeneficiaryForm } from "@/components/forms";
import {
  Chip,
  DataTable,
  FilterTabs,
  Frame,
  Pages,
  PAGE_SIZE,
  Panel,
  SearchBox,
} from "@/components/panels";
import { toast } from "@/components/toast";
import {
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  Modal,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, maskAccount, nextPayDay } from "@/lib/format";
import type { Beneficiary, Profile, RuleList } from "@/lib/types";
import { DestinationsTabs, DestinationsTitle } from "../header";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
] as const;

export default function BeneficiariesPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Beneficiary | "new" | null>(null);
  const [removing, setRemoving] = useState<Beneficiary | null>(null);
  const beneficiaries = useQuery({
    queryKey: ["beneficiaries"],
    queryFn: () => api<Beneficiary[]>("/beneficiaries"),
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api<RuleList>("/rules"),
  });
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Profile>("/me/profile"),
  });

  const archive = useMutation({
    mutationFn: (id: string) =>
      api(`/beneficiaries/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["beneficiaries"] });
      client.invalidateQueries({ queryKey: ["rules"] });
      toast("Recipient removed");
      setRemoving(null);
    },
  });

  const ruleFor = (id: string) =>
    rules.data?.items.find(
      (r) => r.destination.type === "beneficiary" && r.destination.id === id,
    );
  const payDay = profile.data?.expectedPayDay;
  const q = search.trim().toLowerCase();
  const all = beneficiaries.data ?? [];
  const list = all.filter((b) => {
    const rule = ruleFor(b.id);
    const state =
      filter === "all" ||
      (filter === "active" ? rule?.active : rule && !rule.active);
    return (
      state &&
      [b.accountName, b.nickname, b.bankName, b.accountNumber, b.category].some(
        (v) => v?.toLowerCase().includes(q),
      )
    );
  });
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <DestinationsTitle />
      <Frame>
        <DestinationsTabs
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add beneficiary
            </Button>
          }
        />
        <Panel
          title="All Beneficiary"
          tools={
            <>
              <SearchBox
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                label="Search beneficiaries"
              />
              <FilterTabs
                options={FILTERS}
                value={filter}
                onChange={(v) => {
                  setFilter(v);
                  setPage(1);
                }}
              />
            </>
          }
          footer={
            beneficiaries.data && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {shown.length} of {list.length} beneficiaries
                </span>
                <Pages page={current} pages={pages} onPage={setPage} />
              </>
            )
          }
        >
          {beneficiaries.isPending ? (
            <Loading label="Loading beneficiaries…" />
          ) : beneficiaries.error ? (
            <ErrorState
              error={beneficiaries.error}
              retry={() => beneficiaries.refetch()}
            />
          ) : !shown.length ? (
            <EmptyState
              title={
                all.length ? "No beneficiaries match" : "No beneficiaries yet"
              }
              body={
                all.length
                  ? "Try another filter or search."
                  : "Add family, landlords or bills you pay every month."
              }
              action={
                !all.length && (
                  <Button onClick={() => setEditing("new")}>
                    Add a beneficiary
                  </Button>
                )
              }
            />
          ) : (
            <DataTable
              head={[
                "Recipient / Entity",
                "Bank Name",
                "Account Number",
                "Category",
                "Next split",
                "Action",
              ]}
            >
              {shown.map((b) => {
                const rule = ruleFor(b.id);
                return (
                  <tr key={b.id}>
                    <td>
                      <Link
                        href={routes.beneficiary(b.id)}
                        className="text-[#171918] hover:text-brand-500"
                      >
                        {b.nickname || b.accountName}
                      </Link>
                    </td>
                    <td className="text-[#171918]">{b.bankName}</td>
                    <td className="text-[#171918]">
                      {maskAccount(b.accountNumber)}
                    </td>
                    <td>
                      <Chip>{b.category}</Chip>
                    </td>
                    <td className="font-semibold whitespace-nowrap text-[#171918]">
                      {!rule ? (
                        <span className="font-normal text-[#7b7b7b]">
                          No split rule
                        </span>
                      ) : !rule.active ? (
                        <span className="font-normal text-[#7b7b7b]">
                          Paused
                        </span>
                      ) : payDay ? (
                        formatDate(nextPayDay(payDay))
                      ) : (
                        "Next salary"
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <Link
                          href={routes.beneficiary(b.id)}
                          aria-label={`View ${b.accountName}`}
                          className="p-1 text-[#171918] hover:text-brand-500"
                        >
                          <Eye className="size-4" />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Edit ${b.accountName}`}
                          onClick={() => setEditing(b)}
                          className="p-1 text-[#171918] hover:text-brand-500"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${b.accountName}`}
                          onClick={() => setRemoving(b)}
                          className="p-1 text-danger hover:opacity-80"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )}
        </Panel>
      </Frame>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add beneficiary" : "Edit beneficiary"}
        description={
          editing === "new"
            ? "We confirm the account name with the bank before saving."
            : undefined
        }
      >
        {editing && (
          <BeneficiaryForm
            beneficiary={editing === "new" ? undefined : editing}
            onDone={() => {
              toast(
                editing === "new"
                  ? "Beneficiary added. Add a split rule to pay them on pay day."
                  : "Beneficiary updated",
              );
              setEditing(null);
            }}
          />
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remove beneficiary?"
      >
        <p className="text-sm text-gray-600">
          {removing?.nickname || removing?.accountName} will no longer receive
          splits and their rule will be removed. Transfers already in progress
          will still complete.
        </p>
        <FormError error={archive.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={archive.isPending}
            onClick={() => removing && archive.mutate(removing.id)}
          >
            Remove
          </Button>
        </div>
      </Modal>
    </>
  );
}
