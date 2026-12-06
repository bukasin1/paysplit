'use client';

import type { Route } from 'next';
import { routes } from '@/lib/routes';
import { clsx } from 'clsx';
import { Eye, EyeOff, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { customerHome, isAdmin, useMe } from '@/lib/session';
import { LogoMark } from './logo';
import { Input } from './ui';

/** Figma's auth inputs and buttons are 60px tall with 16px text. */
export const tallField = 'h-15 text-base shadow-xs';
export const tallButton = 'h-15 w-full text-base';

/** The white card each auth step sits in (Figma "Modal": 540px wide, 20px radius). */
export function AuthModal({
  wide,
  closeHref = routes.home,
  children,
}: {
  wide?: boolean;
  closeHref?: Route;
  children: React.ReactNode;
}) {
  return (
    <section
      className={clsx(
        'relative w-full rounded-[20px] bg-white shadow-[0_8px_8px_-4px_rgb(16_24_40/0.03),0_20px_24px_-4px_rgb(16_24_40/0.08)]',
        wide ? 'max-w-[803px]' : 'max-w-[540px]',
      )}
    >
      <Link
        href={closeHref}
        aria-label="Close"
        className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-lg text-[#667084] hover:bg-gray-100"
      >
        <X className="size-6" strokeWidth={1.75} />
      </Link>
      {children}
    </section>
  );
}

export function AuthHeader({ title, body, icon }: { title: string; body?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <header className="flex flex-col items-center gap-4 px-6 pt-6 pb-5 text-center">
      {icon ?? <LogoMark className="size-12 text-black" />}
      <div className="space-y-1">
        <h1 className="text-2xl leading-7 font-medium text-black">{title}</h1>
        {body && <p className="text-sm text-[#475466]">{body}</p>}
      </div>
    </header>
  );
}

export function AuthBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={clsx('space-y-4 px-6', className)} {...props} />;
}

/** The divider and the button row at the bottom of every auth modal. */
export function AuthActions({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={clsx('mt-8 space-y-3 border-t border-[#e4e6eb] p-6', className)} {...props} />;
}

export function AuthFooter(props: React.ComponentProps<'p'>) {
  return <p className="text-center text-base text-[#6c6c6c]" {...props} />;
}

export function AuthLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={clsx('font-medium text-brand-500 underline underline-offset-2 hover:text-brand-600', className)}
      {...props}
    />
  );
}

export function PasswordInput({ className, ...props }: React.ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input type={visible ? 'text' : 'password'} className={clsx('pr-12', className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-gray-500 hover:text-gray-700"
      >
        {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

/** Sends someone who is already signed in to where they left off instead of showing the sign-in form. */
export function useRedirectIfSignedIn() {
  const { data: me } = useMe();
  const router = useRouter();
  useEffect(() => {
    if (me) router.replace(isAdmin(me) ? routes.admin.overview : customerHome(me));
  }, [me, router]);
}

/** Plain heading for the admin sign-in page, which has its own Figma layout. */
export function AuthHeading({ title, body }: { title: string; body?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
      {body && <p className="mt-2 text-sm text-gray-500">{body}</p>}
    </div>
  );
}
