'use client';

import { Logo } from '@/components/logo';
import { useSignOut } from '@/lib/session';

export default function SetupLayout({ children }: LayoutProps<'/'>) {
  const signOut = useSignOut();
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Logo href="/" />
          <button type="button" onClick={() => signOut.mutate()} className="text-sm text-gray-500 hover:text-gray-800">
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-6 py-10">{children}</main>
    </div>
  );
}
