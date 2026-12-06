"use client";

import { routes } from "@/lib/routes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { RuleForm } from "@/components/forms";
import {
  DataTable,
  FilterTabs,
  Frame,
  PageTitle,
  Pages,
  PAGE_SIZE,
  Panel,
  SearchBox,
} from "@/components/panels";
import { RunSplitButton } from "@/components/run-split";
import { toast } from "@/components/toast";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  Modal,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime, formatNaira, formatPercent } from "@/lib/format";
import { planSplit } from "@/lib/split";
import type { Profile, Rule, RuleList } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
] as const;
const COLORS = [
  "#32a7f4",
  "#2de2e6",
  "#171918",
  "#0b4f6c",
  "#1d3fa0",
  "#5ab8f7",
  "#8a38f5",
  "#0f9523",
];

const ruleName = (r: Rule) => r.name || r.destination.name;
const destinationLabel = (r: Rule) =>
  `${r.destination.name} (${r.destination.type === "wallet" ? "wallet" : (r.destination.bankName ?? "bank")})`;

export default function RulesPage() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const [removing, setRemoving] = useState<Rule | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [page, setPage] = useState(1);
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: () => api<RuleList>("/rules"),
  });
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Profile>("/me/profile"),
  });
  const salary = profile.data?.monthlySalary ?? 0;

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["rules"] });
    client.invalidateQueries({ queryKey: ["split-preview"] });
  };
  const toggle = useMutation({
    mutationFn: (rule: Rule) =>
      api(`/rules/${rule.id}`, {
        method: "PATCH",
        body: { active: !rule.active },
      }),
    onSuccess: (_d, rule) => {
      refresh();
      toast(
        rule.active ? `${ruleName(rule)} paused` : `${ruleName(rule)} resumed`,
      );
    },
    onError: (error) => toast(error.message, "error"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/rules/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      toast("Rule deleted");
      setRemoving(null);
    },
  });

  const all = rules.data?.items ?? [];
  const plan = planSplit(salary, all);
  const perSalary = new Map(plan.lines.map((l) => [l.rule.id, l.amount]));
  const color = new Map(
    plan.lines.map((l, i) => [l.rule.id, COLORS[i % COLORS.length]]),
  );
  const q = search.trim().toLowerCase();
  const list = all.filter(
    (r) =>
      (filter === "all" || (filter === "active" ? r.active : !r.active)) &&
      [ruleName(r), destinationLabel(r)].some((v) =>
        v.toLowerCase().includes(q),
      ),
  );
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const percent = salary ? Math.round((plan.allocated / salary) * 100) : 0;

  return (
    <>
      <PageTitle
        title="Split Rules"
        crumb={[{ href: routes.dashboard, label: "Dashboard" }]}
        actions={
          <>
            <RunSplitButton variant="outline" />
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add New Rule
            </Button>
          </>
        }
      />
      <Frame className="space-y-4">
        <section className="rounded-3xl bg-linear-to-b from-[#e8f5fe] to-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-xs text-[#555653]">Monthly Salary Baseline</p>
              <p className="mt-1 text-3xl text-[#171918]">
                {profile.isPending ? "…" : formatNaira(salary)}
              </p>
            </div>
            <div className="flex gap-6 text-right">
              <div>
                <p className="text-xs text-[#555653]">Total Allocated</p>
                <p className="mt-1 text-lg font-medium text-[#171918]">
                  {formatNaira(plan.allocated)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#555653]">
                  Spend Account Remainder
                </p>
                <p className="mt-1 text-lg font-medium text-success">
                  {formatNaira(plan.remaining)}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm">
            <p className="text-[#555653]">
              Allocation Progress:{" "}
              <span className="font-semibold text-[#171918]">
                {percent}% of Salary
              </span>
            </p>
            <p className="text-[#7b7b7b]">
              {formatNaira(plan.remaining)} unallocated
            </p>
          </div>
          <div
            className="mt-2 flex h-6 overflow-hidden rounded-sm bg-[#ececec]"
            role="img"
            aria-label={`${percent}% of salary allocated by active rules`}
          >
            {salary > 0 &&
              plan.lines.map(
                (l) =>
                  l.amount > 0 && (
                    <div
                      key={l.rule.id}
                      title={`${ruleName(l.rule)}: ${formatNaira(l.amount)}`}
                      className="stripes h-full"
                      style={{
                        width: `${(l.amount / salary) * 100}%`,
                        backgroundColor: color.get(l.rule.id),
                      }}
                    />
                  ),
              )}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#171918]">
            {plan.lines.map((l) => (
              <li key={l.rule.id} className="flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full"
                  style={{ background: color.get(l.rule.id) }}
                />
                {ruleName(l.rule)}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#d9d9d9]" />
              Spend Balance
            </li>
          </ul>
          {plan.lines.some((l) => l.amount === 0) && (
            <p className="mt-3 text-xs text-warning">
              Some fixed rules don&apos;t fit in what&apos;s left of your salary
              and will be skipped. Lower them or change their priority.
            </p>
          )}
        </section>

        <Panel
          title="All Salary Rules"
          tools={
            <>
              <SearchBox
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                label="Search rules"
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
            rules.data && (
              <>
                <span className="text-[#7b7b7b]">
                  Showing {shown.length} of {list.length} rules
                </span>
                <Pages page={current} pages={pages} onPage={setPage} />
              </>
            )
          }
        >
          {rules.isPending ? (
            <Loading label="Loading rules…" />
          ) : rules.error ? (
            <ErrorState error={rules.error} retry={() => rules.refetch()} />
          ) : !shown.length ? (
            <EmptyState
              title={all.length ? "No rules match" : "No split rules yet"}
              body={
                all.length
                  ? "Try another filter or search."
                  : "Create a rule to send a fixed amount or a percentage of every salary to a wallet or beneficiary."
              }
              action={
                !all.length && (
                  <Button onClick={() => setEditing("new")}>
                    Create a rule
                  </Button>
                )
              }
            />
          ) : (
            <DataTable
              minWidth={880}
              head={[
                "Priority",
                "Rule Name",
                "Destination",
                "Method",
                "Date Created",
                "Per Salary",
                "Action",
              ]}
            >
              {shown.map((rule) => (
                <tr key={rule.id} className={rule.active ? "" : "opacity-60"}>
                  <td>
                    <span className="flex size-7 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold">
                      {rule.priority}
                    </span>
                  </td>
                  <td className="text-[#171918]">
                    {ruleName(rule)} {!rule.active && <Badge>Paused</Badge>}
                  </td>
                  <td className="text-[#171918]">{destinationLabel(rule)}</td>
                  <td className="text-[#171918]">
                    {rule.method === "fixed"
                      ? formatNaira(rule.value)
                      : formatPercent(rule.value)}
                  </td>
                  <td className="whitespace-nowrap text-[#171918]">
                    {formatDateTime(rule.createdAt)}
                  </td>
                  <td className="font-semibold whitespace-nowrap text-[#171918]">
                    {!rule.active ? (
                      <span className="font-normal text-[#7b7b7b]">Paused</span>
                    ) : perSalary.get(rule.id) ? (
                      formatNaira(perSalary.get(rule.id)!)
                    ) : (
                      <span
                        className="font-normal text-warning"
                        title="Doesn't fit in what's left of your salary"
                      >
                        Skipped
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        aria-label={
                          rule.active
                            ? `Pause ${ruleName(rule)}`
                            : `Resume ${ruleName(rule)}`
                        }
                        disabled={
                          toggle.isPending && toggle.variables?.id === rule.id
                        }
                        onClick={() => toggle.mutate(rule)}
                        className="p-1 text-[#171918] hover:text-brand-500 disabled:opacity-40"
                      >
                        {rule.active ? (
                          <Pause className="size-4" />
                        ) : (
                          <Play className="size-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${ruleName(rule)}`}
                        onClick={() => setEditing(rule)}
                        className="p-1 text-[#171918] hover:text-brand-500"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${ruleName(rule)}`}
                        onClick={() => setRemoving(rule)}
                        className="p-1 text-danger hover:opacity-80"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
        <p className="px-2 text-xs text-[#7b7b7b]">
          Rules run from priority 1 upward. A fixed rule that no longer fits in
          what&apos;s left is skipped, and the rules after it still run.
          Whatever is left stays in your salary account.
        </p>
      </Frame>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Create Split Rule" : "Edit Split Rule"}
      >
        {editing && (
          <RuleForm
            rule={editing === "new" ? undefined : editing}
            salary={salary}
            onDone={() => {
              toast(
                editing === "new"
                  ? "Rule created. It runs on your next salary."
                  : "Rule updated",
              );
              setEditing(null);
            }}
          />
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Delete this rule?"
      >
        <p className="text-sm text-gray-600">
          {removing?.destination.name} will stop receiving money from future
          salaries. Past splits are unaffected.
        </p>
        <FormError error={remove.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => removing && remove.mutate(removing.id)}
          >
            Delete rule
          </Button>
        </div>
      </Modal>
    </>
  );
}
