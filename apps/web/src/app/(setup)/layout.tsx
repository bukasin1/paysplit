'use client';

import { LogOut } from 'lucide-react';
import { Logo } from '@/components/logo';
import { useSignOut } from '@/lib/session';

/** Setup steps use the app's top bar; the navigation tabs unlock once identity is verified. */
export default function SetupLayout({ children }: LayoutProps<'/'>) {
  const signOut = useSignOut();
  return (
    <div className="min-h-screen bg-[#fafdff]">
      <header className="border-b border-[#e4e4e4] bg-white">
        <div className="flex h-16 items-center justify-between px-4 sm:px-9">
          <Logo href="/" />
          <button
            type="button"
            onClick={() => signOut.mutate()}
            className="flex h-10 items-center gap-2 rounded-xl border border-[#e4e4e4] px-3 text-sm text-[#171918] hover:bg-gray-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-3 py-5 sm:px-5">{children}</main>
    </div>
  );
}
