import Link from 'next/link';
import { clsx } from 'clsx';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={clsx('size-7', className)}>
      <circle cx="16" cy="16" r="15" fill="#33A7F5" />
      <path d="M9 23 23 9" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 16a8 8 0 0 1 8-8" stroke="#fff" strokeOpacity=".55" strokeWidth="2" fill="none" />
    </svg>
  );
}

export function Logo({ href = '/', dark = false }: { href?: string; dark?: boolean }) {
  return (
    <Link href={href} className={clsx('flex items-center gap-2 font-semibold', dark ? 'text-white' : 'text-gray-900')}>
      <LogoMark />
      PaySplit
    </Link>
  );
}
