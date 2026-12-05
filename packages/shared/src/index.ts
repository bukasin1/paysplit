/** Shared by the API and the web app. Money is always whole kobo; percentages are basis points (10000 = 100%). */

export type KycStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'action_required'
  | 'approved'
  | 'rejected'
  | 'reverification_required';

export type RuleMethod = 'fixed' | 'percentage';
export type TransferStatus = 'pending' | 'successful' | 'failed' | 'reversed';
export type SplitRunStatus = 'pending' | 'successful' | 'partially_completed' | 'failed';

export const WALLET_CATEGORIES = ['Savings', 'Emergency', 'Rent & Housing', 'Investment', 'Travel', 'Education', 'Other'];
export const BENEFICIARY_CATEGORIES = ['Family', 'Bills', 'Rent', 'Business', 'Charity', 'Other'];

const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2 });

/** 12345600 -> "₦123,456.00" */
export const formatNaira = (kobo: number): string => naira.format(kobo / 100);

/** "1,500.50" or 1500.5 -> 150050. Returns NaN for anything that isn't a positive amount with up to 2 decimals. */
export function toKobo(input: string | number): number {
  const text = String(input).replace(/[,\s₦]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return Number.NaN;
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** 1250 -> "12.5%" */
export const formatPercent = (basisPoints: number): string => `${basisPoints / 100}%`;

/** "12.5" -> 1250. NaN if invalid. */
export function toBasisPoints(input: string | number): number {
  const text = String(input).replace(/[%\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return Number.NaN;
  return Math.round(Number(text) * 100);
}

/** What a rule asks for from a salary of `base` kobo (floored, like the split engine). */
export function ruleAmount(method: RuleMethod, value: number, base: number): number {
  return method === 'fixed' ? value : Number((BigInt(base) * BigInt(value)) / 10000n);
}
