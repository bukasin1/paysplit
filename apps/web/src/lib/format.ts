export { formatNaira, formatPercent } from "@paysplit/shared";

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const dateTimeFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatDate = (value: string | Date) =>
  dateFormat.format(new Date(value));
export const formatDateTime = (value: string | Date) =>
  dateTimeFormat.format(new Date(value));

export function timeAgo(value: string | Date) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

export const fullName = (
  u: { firstName?: string | null; lastName?: string | null } | null | undefined,
) => [u?.firstName, u?.lastName].filter(Boolean).join(" ");

export const initials = (
  u: { firstName?: string | null; lastName?: string | null } | null | undefined,
) => `${u?.firstName?.[0] ?? ""}${u?.lastName?.[0] ?? ""}`.toUpperCase() || "?";

export function ordinal(n: number) {
  const suffix =
    n % 10 === 1 && n !== 11
      ? "st"
      : n % 10 === 2 && n !== 12
        ? "nd"
        : n % 10 === 3 && n !== 13
          ? "rd"
          : "th";
  return `${n}${suffix}`;
}

export const TRANSACTION_LABELS: Record<string, string> = {
  salary_payin: "Salary received",
  wallet_allocation: "Moved to wallet",
  transfer_out: "Transfer",
  transfer_settled: "Transfer settled",
  transfer_reversed: "Transfer refunded",
  wallet_withdrawal: "Wallet withdrawal",
};

export const WALLET_COLORS = [
  "#33A7F5",
  "#34C759",
  "#FF9538",
  "#FF383C",
  "#8B5CF6",
  "#14B8A6",
];

/** The next calendar date with this day of the month (clamped to short months), today included. */
export function nextPayDay(day: number, now = new Date()) {
  const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  let date = new Date(
    now.getFullYear(),
    now.getMonth(),
    Math.min(day, lastDay(now.getFullYear(), now.getMonth())),
  );
  if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    const y = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    const m = (now.getMonth() + 1) % 12;
    date = new Date(y, m, Math.min(day, lastDay(y, m)));
  }
  return date;
}

export const maskAccount = (n: string) => `*****${n.slice(-4)}`;

/** Short, readable reference for a ledger transaction. */
export const shortRef = (t: { id: string; createdAt: string }) =>
  `PAY-${t.createdAt.slice(0, 10).replaceAll("-", "")}-${t.id.slice(0, 4).toUpperCase()}`;
