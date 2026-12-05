import { Logo } from '@/components/logo';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hero-glow hidden flex-col justify-between p-10 text-white lg:flex">
        <Logo dark />
        <div>
          <h2 className="text-4xl leading-tight font-light">
            Your salary,
            <br />
            <span className="text-brand-400">split with intention.</span>
          </h2>
          <p className="mt-4 max-w-sm text-gray-300">
            Savings and the people you support are taken care of the moment you get paid.
          </p>
        </div>
        <p className="text-xs text-gray-500">Sandbox demo — no real money moves.</p>
      </div>
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <div className="mb-10 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
