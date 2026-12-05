import Link from 'next/link';
import { formatNaira } from '@/lib/format';
import type { Wallet } from '@/lib/types';

export function WalletCard({ wallet }: { wallet: Wallet }) {
  const color = wallet.color ?? '#33A7F5';
  const progress = wallet.targetAmount ? Math.min(100, (wallet.balance / wallet.targetAmount) * 100) : null;
  return (
    <Link
      href={`/wallets/${wallet.id}`}
      className="block rounded-2xl border border-gray-200 bg-white p-5 transition-shadow hover:shadow-md"
      style={{ borderTop: `4px solid ${color}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{wallet.name}</p>
          <p className="text-xs text-gray-500">{wallet.category}</p>
        </div>
        <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />
      </div>
      <p className="mt-5 text-2xl font-semibold text-gray-900">{formatNaira(wallet.balance)}</p>
      {progress !== null ? (
        <>
          <div className="mt-3 h-1.5 rounded-full bg-gray-100">
            <div className="h-1.5 rounded-full" style={{ width: `${progress}%`, background: color }} />
          </div>
          <p className="mt-1.5 text-xs text-gray-500">
            {Math.floor(progress)}% of {formatNaira(wallet.targetAmount!)} goal
          </p>
        </>
      ) : (
        <p className="mt-3 text-xs text-gray-400">No target set</p>
      )}
    </Link>
  );
}
