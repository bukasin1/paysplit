'use client';

import { routes } from '@/lib/routes';
import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import type { SalaryAccount } from '@/lib/types';
import { toast } from './toast';

export function useSalaryAccount() {
  return useQuery({
    queryKey: ['salary-account'],
    queryFn: async () => {
      try {
        return await api<SalaryAccount>('/salary-account');
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

/** Account number block for the dark hero band. */
export function SalaryAccountDetails({ account }: { account: SalaryAccount | null | undefined }) {
  if (account === undefined) return <div className="h-12 w-56 animate-pulse rounded-xl bg-white/10" />;
  if (!account) {
    return (
      <Link href={routes.salaryAccount} className="text-sm text-brand-300 underline">
        Your salary account isn&apos;t ready yet — set it up
      </Link>
    );
  }
  return (
    <div>
      <p className="text-xs text-gray-400">Salary account · {account.bankName}</p>
      <button
        type="button"
        className="mt-1 flex items-center gap-2 font-mono text-lg tracking-wider text-white"
        onClick={() => {
          navigator.clipboard.writeText(account.accountNumber);
          toast('Account number copied');
        }}
      >
        {account.accountNumber} <Copy className="size-4 text-gray-400" />
      </button>
      <p className="text-xs text-gray-400">{account.accountName}</p>
    </div>
  );
}
