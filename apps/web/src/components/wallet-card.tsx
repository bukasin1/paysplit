import type { Route } from "next";
import { routes } from "@/lib/routes";
import {
  ArrowRight,
  GraduationCap,
  HeartPulse,
  House,
  PiggyBank,
  Plane,
  TrendingUp,
  WalletMinimal,
} from "lucide-react";
import Link from "next/link";
import { formatDate, formatNaira, WALLET_COLORS } from "@/lib/format";
import type { Wallet } from "@/lib/types";
import { GoalBar } from "./panels";

const ICONS: Record<string, typeof PiggyBank> = {
  Savings: PiggyBank,
  Emergency: HeartPulse,
  "Rent & Housing": House,
  Investment: TrendingUp,
  Travel: Plane,
  Education: GraduationCap,
};

export function WalletIcon({
  wallet,
  className = "size-12",
}: {
  wallet: Wallet;
  className?: string;
}) {
  const Icon = ICONS[wallet.category] ?? WalletMinimal;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg text-white ${className}`}
      style={{ background: wallet.color ?? WALLET_COLORS[0] }}
    >
      <Icon className="size-1/2" />
    </span>
  );
}

export function WalletCard({
  wallet,
  href = routes.wallet(wallet.id),
}: {
  wallet: Wallet;
  /** Null hides the "View wallet" link (e.g. in the admin console). */
  href?: Route | null;
}) {
  const color = wallet.color ?? WALLET_COLORS[0];
  return (
    <div
      className="flex min-w-0 flex-col rounded-[20px] border border-white p-5"
      style={{ background: `linear-gradient(180deg, ${color}26, #ffffff 95%)` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <WalletIcon wallet={wallet} />
          <div className="min-w-0">
            <p className="truncate text-[#171918]">{wallet.name}</p>
            <p className="text-xs text-[#555653]">{wallet.category}</p>
          </div>
        </div>
        <p className="text-xl whitespace-nowrap text-[#171918] sm:text-2xl">
          {formatNaira(wallet.balance)}
        </p>
      </div>
      <div className="mt-8 mb-6">
        {wallet.targetAmount ? (
          <>
            <div className="mb-2 flex justify-between text-xs text-[#555653]">
              <span>Target: {formatNaira(wallet.targetAmount)}</span>
              <span className="font-semibold text-[#171918]">
                {Math.min(
                  100,
                  Math.floor((wallet.balance / wallet.targetAmount) * 100),
                )}
                %
              </span>
            </div>
            <GoalBar balance={wallet.balance} target={wallet.targetAmount} />
          </>
        ) : (
          <p className="py-3 text-xs text-[#7b7b7b]">No savings target set</p>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-dashed border-[#e4e4e4] pt-4 text-sm">
        <span className="text-[#555653]">
          Created:{" "}
          <span className="text-[#171918]">{formatDate(wallet.createdAt)}</span>
        </span>
        {href && (
          <Link
            href={href}
            className="flex items-center gap-1 text-xs font-medium text-[#171918] hover:text-brand-500"
          >
            View wallet <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
}
