// Pure split calculation: no I/O, no provider code. Amounts are integer kobo.

export interface AllocationRule {
  id: string;
  method: 'fixed' | 'percentage';
  /** Fixed: kobo. Percentage: basis points (10000 = 100%). */
  value: number;
  priority: number;
  createdAt: Date;
}

export interface Allocation {
  ruleId: string;
  requestedAmount: number;
  amount: number;
  /** Balance left before this rule was evaluated. */
  availableBefore: number;
  status: 'allocated' | 'skipped';
}

export interface AllocationPlan {
  allocations: Allocation[];
  allocatedAmount: number;
  remainderAmount: number;
}

/** Priority ascending (1 runs first); ties go to the older rule, then id, so runs are deterministic. */
export function orderRules<T extends AllocationRule>(rules: readonly T[]): T[] {
  return [...rules].sort(
    (a, b) => a.priority - b.priority || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );
}

/** Percentages are always taken from the original salary, floored to whole kobo. */
export function requestedAmount(rule: AllocationRule, baseAmount: number): number {
  if (rule.method === 'fixed') return rule.value;
  return Number((BigInt(baseAmount) * BigInt(rule.value)) / 10_000n);
}

/**
 * Applies rules in order against `available`. A rule that cannot be paid in
 * full is skipped (never partially paid) and later rules are still evaluated.
 * Whatever is left stays in the salary account.
 */
export function planAllocations(
  rules: readonly AllocationRule[],
  baseAmount: number,
  available: number,
): AllocationPlan {
  assertKobo(baseAmount);
  assertKobo(available);

  let remaining = available;
  const allocations = orderRules(rules).map((rule): Allocation => {
    const requested = requestedAmount(rule, baseAmount);
    const availableBefore = remaining;
    if (requested <= 0 || requested > remaining) {
      return {
        ruleId: rule.id,
        requestedAmount: requested,
        amount: 0,
        availableBefore,
        status: 'skipped',
      };
    }
    remaining -= requested;
    return {
      ruleId: rule.id,
      requestedAmount: requested,
      amount: requested,
      availableBefore,
      status: 'allocated',
    };
  });

  return {
    allocations,
    allocatedAmount: available - remaining,
    remainderAmount: remaining,
  };
}

function assertKobo(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Invalid kobo amount: ${amount}`);
  }
}
