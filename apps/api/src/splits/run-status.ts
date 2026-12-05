import { eq } from 'drizzle-orm';
import type { Tx } from '../database/database.js';
import { type SplitItemStatus, type SplitRunStatus, splitItems, splitRuns } from '../database/schema.js';

/**
 * pending while any transfer is in flight; successful when every rule was paid;
 * partially_completed when some were; failed when none were.
 */
export function runStatus(items: SplitItemStatus[]): SplitRunStatus {
  if (items.includes('pending')) return 'pending';
  const completed = items.filter((s) => s === 'completed').length;
  if (completed === items.length) return 'successful';
  return completed > 0 ? 'partially_completed' : 'failed';
}

export async function refreshRunStatus(tx: Tx, runId: string): Promise<SplitRunStatus> {
  const items = await tx.select({ status: splitItems.status }).from(splitItems).where(eq(splitItems.runId, runId));
  const status = runStatus(items.map((i) => i.status));
  await tx
    .update(splitRuns)
    .set({ status, completedAt: status === 'pending' ? null : new Date() })
    .where(eq(splitRuns.id, runId));
  return status;
}
