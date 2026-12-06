import { ruleAmount } from "@paysplit/shared";
import type { Rule } from "./types";

/** Splits a salary by active rules in priority order, as the split engine does: a fixed rule that no longer fits is skipped. */
export function planSplit(salary: number, rules: Rule[]) {
  let remaining = salary;
  const totals = { wallet: 0, beneficiary: 0 };
  const lines = rules
    .filter((r) => r.active)
    .map((rule) => {
      const requested = ruleAmount(rule.method, rule.value, salary);
      const amount =
        rule.method === "fixed" && requested > remaining
          ? 0
          : Math.min(requested, remaining);
      remaining -= amount;
      totals[rule.destination.type] += amount;
      return { rule, amount };
    });
  return { ...totals, lines, allocated: salary - remaining, remaining };
}
