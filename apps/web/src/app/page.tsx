import { routes } from '@/lib/routes';
import { ArrowRight, BellRing, Landmark, PiggyBank, ShieldCheck, Split, Users } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/logo';

const features = [
  {
    icon: Landmark,
    title: 'A dedicated salary account',
    body: 'Give your employer one account number. Every naira that lands there is split the moment it is confirmed.',
  },
  {
    icon: Split,
    title: 'Rules you control',
    body: 'Fixed amounts or percentages, in the order you choose. Pause, edit or reorder any rule at any time.',
  },
  {
    icon: PiggyBank,
    title: 'Savings wallets',
    body: 'Rent, emergencies, travel — ring-fence money for every goal and watch progress toward each target.',
  },
  {
    icon: Users,
    title: 'Send to the people you support',
    body: 'Pay family and bills straight to any Nigerian bank account, verified by name before the first transfer.',
  },
  {
    icon: ShieldCheck,
    title: 'Ledger-grade records',
    body: 'Every kobo is tracked with double-entry bookkeeping. No split ever runs twice for the same salary.',
  },
  {
    icon: BellRing,
    title: 'Always in the loop',
    body: 'In-app and email alerts when salary arrives, a split runs, or a transfer needs attention.',
  },
];

const steps = [
  ['Create your account', 'Sign up and verify your identity with your BVN or NIN and a quick selfie.'],
  ['Get your salary account', 'We open a dedicated account number in your name for your employer to pay into.'],
  ['Set your rules', 'Add wallets and recipients, then decide what goes where — by amount or percentage.'],
  ['Get paid, stay organised', 'Each pay day PaySplit routes your salary automatically and keeps a receipt for everything.'],
];

export default function LandingPage() {
  return (
    <main className="bg-[#05080c] text-white">
      <section className="hero-glow relative overflow-hidden">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <Logo dark />
          <nav className="hidden items-center gap-8 text-sm text-gray-300 md:flex">
            <a href="#about" className="hover:text-white">
              About PaySplit
            </a>
            <a href="#how" className="hover:text-white">
              How it works
            </a>
            <a href="#contact" className="hover:text-white">
              Contact
            </a>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <Link href={routes.login} className="px-3 py-2 text-gray-200 hover:text-white">
              Login
            </Link>
            <Link href={routes.signup} className="rounded-xl bg-brand-500 px-4 py-2.5 font-medium hover:bg-brand-600">
              Get Started
            </Link>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-6 pt-16 pb-28 md:pt-24 md:pb-40">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-brand-300">
            Salary routing for Nigerian earners
          </p>
          <h1 className="max-w-3xl text-5xl leading-[1.05] font-light tracking-tight md:text-7xl">
            We automate
            <br />
            <span className="text-brand-400">salary partitions</span>
            <br />
            that ignite
            <br />
            financial clarity.
          </h1>
          <p className="mt-8 max-w-xl text-lg text-gray-300">
            PaySplit receives your salary into a dedicated account and splits it into savings and the people you
            support — automatically, every pay day.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              href={routes.signup}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-6 font-medium hover:bg-brand-600"
            >
              Get Started <ArrowRight className="size-4" />
            </Link>
            <a
              href="#how"
              className="inline-flex h-12 items-center rounded-xl border border-white/20 px-6 font-medium hover:bg-white/5"
            >
              See how it works
            </a>
          </div>
        </div>
      </section>

      <section id="about" className="bg-white text-gray-900">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-sm font-medium text-brand-500">About PaySplit</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold md:text-4xl">
            One salary, every responsibility handled before you can overspend.
          </h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-gray-200 p-6">
                <div className="mb-4 inline-flex rounded-xl bg-brand-50 p-2.5 text-brand-500">
                  <Icon className="size-5" />
                </div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-gray-600">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="bg-gray-50 text-gray-900">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-brand-500">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold md:text-4xl">Set it once. It runs every pay day.</h2>
            <ol className="mt-10 space-y-6">
              {steps.map(([title, body], i) => (
                <li key={title} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-semibold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-gray-600">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-3xl bg-[#0b1620] p-8 text-white shadow-xl">
            <p className="text-sm text-gray-400">Example: ₦600,000 salary</p>
            {[
              ['Savings wallet', '₦200,000', 'w-1/3', 'bg-brand-500'],
              ['Mum — GTBank', '₦100,000', 'w-1/6', 'bg-success'],
              ['10% investments', '₦60,000', 'w-[10%]', 'bg-warning'],
              ['Brother — Opay', '₦50,000', 'w-[8.3%]', 'bg-danger'],
              ['Left in salary account', '₦190,000', 'w-[31.7%]', 'bg-gray-500'],
            ].map(([label, amount, width, color]) => (
              <div key={label} className="mt-6">
                <div className="flex justify-between text-sm">
                  <span>{label}</span>
                  <span className="font-medium">{amount}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-white/10">
                  <div className={`h-2 rounded-full ${width} ${color}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer id="contact" className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-gray-400">
          <Logo dark />
          <p>Questions? hello@paysplit.app</p>
          <p>© {2026} PaySplit. Sandbox demo — no real money moves.</p>
        </div>
      </footer>
    </main>
  );
}
