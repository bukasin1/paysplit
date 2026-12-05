import { describe, expect, it } from 'vitest';
import { type AllocationRule, orderRules, planAllocations } from './allocation.js';

const naira = (n: number) => n * 100;
let seq = 0;
const rule = (r: Partial<AllocationRule> & Pick<AllocationRule, 'method' | 'value'>): AllocationRule => ({
  id: `r${++seq}`,
  priority: 1,
  createdAt: new Date(2026, 0, 1, 0, 0, seq),
  ...r,
});

describe('planAllocations', () => {
  it('runs the brief example: 10%, 100k, 50k, 200k from 600k', () => {
    const rules = [
      rule({ method: 'percentage', value: 1000, priority: 1 }),
      rule({ method: 'fixed', value: naira(100_000), priority: 2 }),
      rule({ method: 'fixed', value: naira(50_000), priority: 3 }),
      rule({ method: 'fixed', value: naira(200_000), priority: 4 }),
    ];
    const plan = planAllocations(rules, naira(600_000), naira(600_000));
    expect(plan.allocations.map((a) => a.amount)).toEqual([
      naira(60_000),
      naira(100_000),
      naira(50_000),
      naira(200_000),
    ]);
    expect(plan.allocatedAmount).toBe(naira(410_000));
    expect(plan.remainderAmount).toBe(naira(190_000));
  });

  it('takes percentages from the original salary, not the remainder', () => {
    const rules = [
      rule({ method: 'fixed', value: naira(500), priority: 1 }),
      rule({ method: 'percentage', value: 5000, priority: 2 }),
    ];
    const plan = planAllocations(rules, naira(1000), naira(1000));
    expect(plan.allocations[1]).toMatchObject({
      requestedAmount: naira(500),
      status: 'allocated',
    });
    expect(plan.remainderAmount).toBe(0);
  });

  it('skips a rule it cannot pay in full and keeps evaluating later rules', () => {
    const rules = [
      rule({ method: 'fixed', value: naira(700), priority: 1 }),
      rule({ method: 'fixed', value: naira(500), priority: 2 }),
      rule({ method: 'fixed', value: naira(200), priority: 3 }),
    ];
    const plan = planAllocations(rules, naira(1000), naira(1000));
    expect(plan.allocations.map((a) => a.status)).toEqual(['allocated', 'skipped', 'allocated']);
    expect(plan.allocations[1]).toMatchObject({
      requestedAmount: naira(500),
      availableBefore: naira(300),
      amount: 0,
    });
    expect(plan.remainderAmount).toBe(naira(100));
  });

  it('floors percentage amounts to whole kobo', () => {
    const plan = planAllocations([rule({ method: 'percentage', value: 3333 })], 100_001, 100_001);
    expect(plan.allocations[0].amount).toBe(33_330);
  });

  it('handles large salaries without precision loss', () => {
    const big = 9_000_000_000_000_00; // 9 trillion naira in kobo
    const plan = planAllocations([rule({ method: 'percentage', value: 3333 })], big, big);
    expect(plan.allocations[0].amount).toBe(299_970_000_000_000);
  });

  it('allocates against what is available when less than the salary remains', () => {
    const plan = planAllocations([rule({ method: 'percentage', value: 5000 })], naira(1000), naira(400));
    expect(plan.allocations[0].status).toBe('skipped');
    expect(plan.remainderAmount).toBe(naira(400));
  });

  it('rejects non-integer or negative amounts', () => {
    expect(() => planAllocations([], 10.5, 10)).toThrow(RangeError);
    expect(() => planAllocations([], 10, -1)).toThrow(RangeError);
  });
});

describe('orderRules', () => {
  it('orders by priority, then creation time, then id', () => {
    const t = new Date(2026, 0, 1);
    const rules: AllocationRule[] = [
      { id: 'c', method: 'fixed', value: 1, priority: 2, createdAt: t },
      {
        id: 'b',
        method: 'fixed',
        value: 1,
        priority: 1,
        createdAt: new Date(t.getTime() + 1),
      },
      { id: 'a', method: 'fixed', value: 1, priority: 1, createdAt: t },
      {
        id: 'd',
        method: 'fixed',
        value: 1,
        priority: 1,
        createdAt: new Date(t.getTime() + 1),
      },
    ];
    expect(orderRules(rules).map((r) => r.id)).toEqual(['a', 'b', 'd', 'c']);
  });
});
