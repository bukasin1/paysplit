import { describe, expect, it } from 'vitest';
import { formatNaira, formatPercent, ruleAmount, toBasisPoints, toKobo } from './index.js';

describe('money helpers', () => {
  it('parses naira input into whole kobo without float drift', () => {
    expect(toKobo('600000')).toBe(60_000_000);
    expect(toKobo('₦1,234.5')).toBe(123_450);
    expect(toKobo('0.07')).toBe(7);
    expect(toKobo('19.99')).toBe(1_999);
  });

  it('rejects malformed amounts', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1e3']) expect(toKobo(bad)).toBeNaN();
  });

  it('parses percentages into basis points', () => {
    expect(toBasisPoints('10')).toBe(1_000);
    expect(toBasisPoints('12.5%')).toBe(1_250);
    expect(toBasisPoints('x')).toBeNaN();
  });

  it('computes rule amounts from the salary, flooring to whole kobo', () => {
    expect(ruleAmount('percentage', 1_000, 60_000_000)).toBe(6_000_000);
    expect(ruleAmount('percentage', 3_333, 100)).toBe(33);
    expect(ruleAmount('fixed', 10_000_000, 60_000_000)).toBe(10_000_000);
  });

  it('formats for display', () => {
    expect(formatNaira(60_000_000)).toMatch(/600,000\.00/);
    expect(formatPercent(1_250)).toBe('12.5%');
  });
});
