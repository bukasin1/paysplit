'use client';

import type { Route } from 'next';
import { clsx } from 'clsx';
import { Check, ChevronLeft } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export const KYC_STEPS = ['Profile Basics', 'Identity Verification', 'Biometrics Liveness'];

/** Figma "Complete KYC": step list on a pale-blue panel, the current step in a white card on the right. */
export function KycShell({
  step,
  previousHref,
  children,
}: {
  step: number;
  previousHref?: Route;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="mb-5 space-y-2">
        <h1 className="text-2xl leading-8 text-black">Complete KYC</h1>
        <p className="flex gap-2 text-sm">
          <span className="font-medium text-brand-500">Onboarding</span>
          <span className="text-[#bec2cc]">/</span>
          <span className="text-[#727a90]">{KYC_STEPS[step]}</span>
        </p>
      </div>
      <div className="flex flex-col gap-4 rounded-[32px] border border-[#e4e4e4] bg-white p-3 sm:p-4 lg:min-h-[760px] lg:flex-row">
        <aside className="rounded-[20px] bg-linear-to-b from-[#eaf6ff] to-white px-6 py-6 lg:w-[492px] lg:shrink-0 lg:py-10">
          <Image
            src="/kyc-illustration.png"
            alt=""
            width={144}
            height={144}
            loading="eager"
            className="mx-auto hidden lg:block"
          />
          <ol className="flex justify-between gap-2 text-center lg:mt-12 lg:flex-col lg:gap-6">
            {KYC_STEPS.map((label, i) => (
              <li
                key={label}
                aria-current={i === step ? 'step' : undefined}
                className="flex flex-1 flex-col items-center gap-1.5"
              >
                <span
                  className={clsx(
                    'flex size-6 items-center justify-center rounded-full',
                    i < step && 'bg-black text-white',
                    i === step && 'bg-brand-500 text-white',
                    i > step && 'border-[1.5px] border-[#a3a3a3] text-[#a3a3a3]',
                  )}
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                <span
                  className={clsx(
                    'text-xs sm:text-base lg:text-xl',
                    i === step ? 'font-medium text-brand-500' : i < step ? 'text-black/45' : 'text-black/40',
                  )}
                >
                  {label}
                </span>
              </li>
            ))}
          </ol>
          <p className="mx-auto mt-12 hidden max-w-[380px] text-center text-black lg:block">
            We&apos;ll use your details only for verification and messages about your account.
          </p>
        </aside>
        <section className="flex min-w-0 flex-1 flex-col rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
          <div className="flex h-11 items-center px-5">
            {previousHref && (
              <Link href={previousHref} className="flex items-center gap-1.5 text-[#121212] hover:text-brand-500">
                <ChevronLeft className="size-[18px]" /> Previous
              </Link>
            )}
          </div>
          <div className="flex-1 rounded-[20px] border border-[#e4e4e4] bg-white px-5 py-8 sm:p-10 xl:p-[70px]">
            {children}
          </div>
        </section>
      </div>
    </>
  );
}

export function KycTitle({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <header className="mb-8 space-y-1">
      <h2 className="text-2xl font-medium text-[#171918] sm:text-[28px] sm:leading-[34px]">{title}</h2>
      <p className="text-base text-[#475466] sm:text-lg">{body}</p>
    </header>
  );
}

/** Figma's KYC result modal: gradient badge, title, one line of context and one action. */
export function KycModal({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal
        aria-labelledby="kyc-modal-title"
        className="w-full max-w-[415px] rounded-[20px] bg-white shadow-xl"
      >
        <div className="space-y-5 p-6 text-center">
          <div className="relative flex h-[200px] items-center justify-center overflow-hidden">
            <span
              aria-hidden
              className="absolute size-[340px] rounded-full bg-[repeating-conic-gradient(#f4f4f4_0_12deg,#fff_12deg_24deg)]"
            />
            <span className="relative flex size-[143px] items-center justify-center rounded-full bg-linear-to-b from-black to-[#32a7f4] text-white">
              {icon}
            </span>
          </div>
          <div className="space-y-2">
            <h2 id="kyc-modal-title" className="text-2xl text-[#232323]">
              {title}
            </h2>
            <p className="text-[#6c6c6c]">{body}</p>
          </div>
        </div>
        <div className="border-t border-[#e4e6eb] p-6">{action}</div>
      </div>
    </div>
  );
}
