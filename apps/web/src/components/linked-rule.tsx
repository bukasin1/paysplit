"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, RotateCw } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate, formatNaira, formatPercent } from "@/lib/format";
import type { Profile, Rule } from "@/lib/types";
import { RuleForm } from "./forms";
import { toast } from "./toast";
import { Badge, Button, Modal } from "./ui";

/** The split rule that funds a wallet or recipient, with a shortcut to change or create it. */
export function LinkedRule({
  rule,
  destination,
  stacked,
}: {
  rule: Rule | undefined;
  destination: { type: "wallet" | "beneficiary"; id: string };
  stacked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Profile>("/me/profile"),
  });
  const button = (
    <Button
      variant="outline"
      className="border-brand-500 text-brand-500 hover:bg-brand-50"
      onClick={() => setOpen(true)}
    >
      {rule ? <RotateCw className="size-4" /> : <Plus className="size-4" />}
      {rule ? "Reconfigure Rule" : "Add split rule"}
    </Button>
  );
  return (
    <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-3">
      <div
        className={
          stacked
            ? "space-y-3"
            : "flex flex-wrap items-center justify-between gap-3"
        }
      >
        <div>
          <p className="text-sm text-[#555653]">
            Allocation Method &amp; Value
          </p>
          {rule ? (
            <p className="mt-1 flex items-center gap-2 text-lg font-semibold text-[#171918]">
              {rule.method === "fixed"
                ? formatNaira(rule.value)
                : formatPercent(rule.value)}
              {!rule.active && <Badge>Paused</Badge>}
            </p>
          ) : (
            <p className="mt-1 text-sm text-[#171918]">
              No split rule yet. Nothing is sent here on pay day.
            </p>
          )}
        </div>
        <div
          className={
            stacked
              ? "space-y-3 [&>button]:w-full"
              : "flex flex-wrap items-center gap-4"
          }
        >
          {stacked ? button : null}
          {rule && (
            <p className="text-sm text-[#555653]">
              Last Modified: {formatDate(rule.updatedAt)}
            </p>
          )}
          {stacked ? null : button}
        </div>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={rule ? "Reconfigure rule" : "Add split rule"}
      >
        <RuleForm
          rule={rule}
          destination={destination}
          salary={profile.data?.monthlySalary}
          onDone={() => {
            toast(rule ? "Rule updated" : "Rule created");
            setOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
