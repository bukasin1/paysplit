"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { useState } from "react";
import { api, newIdempotencyKey } from "@/lib/api";
import { formatNaira, formatPercent } from "@/lib/format";
import type { SplitPreview, SplitRunDetail } from "@/lib/types";
import { toast } from "./toast";
import {
  Button,
  ErrorState,
  FormError,
  Loading,
  Modal,
  StatusBadge,
} from "./ui";

/** "Run split now": shows exactly what will move, then runs once per click (retries reuse the key). */
export function RunSplitButton({
  variant = "primary",
  className,
}: {
  variant?: "primary" | "dark" | "outline";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const client = useQueryClient();
  const preview = useQuery({
    queryKey: ["split-preview"],
    queryFn: () => api<SplitPreview>("/splits/preview"),
    enabled: open,
  });
  const run = useMutation({
    mutationFn: () =>
      api<SplitRunDetail>("/splits/run", {
        method: "POST",
        idempotencyKey: key,
      }),
    onSuccess: (result) => {
      for (const k of [
        "salary-account",
        "wallets",
        "transactions",
        "split-runs",
        "split-preview",
        "notifications",
      ]) {
        client.invalidateQueries({ queryKey: [k] });
      }
      toast(`Split complete: ${formatNaira(result.allocatedAmount)} allocated`);
      setOpen(false);
    },
  });

  return (
    <>
      <Button
        variant={variant}
        className={className}
        onClick={() => {
          setKey(newIdempotencyKey());
          run.reset();
          setOpen(true);
        }}
      >
        <Play className="size-4" /> Run split now
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Run your split now"
        description="Here's what will move from your salary account."
      >
        {preview.isPending ? (
          <Loading />
        ) : preview.error ? (
          <ErrorState error={preview.error} retry={() => preview.refetch()} />
        ) : (
          <div className="space-y-4">
            <div className="flex justify-between rounded-xl bg-gray-50 px-4 py-3 text-sm">
              <span className="text-gray-500">Available in salary account</span>
              <span className="font-semibold">
                {formatNaira(preview.data.availableAmount)}
              </span>
            </div>
            {preview.data.items.length === 0 ? (
              <p className="text-center text-sm text-gray-500">
                You have no active split rules yet.
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {preview.data.items.map((item) => (
                  <li
                    key={item.ruleId}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {item.destinationName}
                      </p>
                      <p className="text-xs text-gray-500">
                        Priority {item.priority} ·{" "}
                        {item.method === "fixed"
                          ? formatNaira(item.value)
                          : formatPercent(item.value)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">
                        {formatNaira(item.amount)}
                      </p>
                      {item.status !== "allocated" && (
                        <StatusBadge status={item.status} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-between border-t border-gray-100 pt-3 text-sm">
              <span className="text-gray-500">Stays in salary account</span>
              <span className="font-semibold">
                {formatNaira(preview.data.remainderAmount)}
              </span>
            </div>
            <FormError error={run.error} />
            <Button
              className="w-full"
              loading={run.isPending}
              disabled={
                !preview.data.items.length || preview.data.allocatedAmount <= 0
              }
              onClick={() => run.mutate()}
            >
              Confirm and split {formatNaira(preview.data.allocatedAmount)}
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
