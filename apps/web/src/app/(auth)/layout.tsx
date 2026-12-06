import Image from 'next/image';

/** Figma shows every auth step as a modal over the dimmed, blurred landing page. */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="relative min-h-screen bg-[#05080c]">
      <div aria-hidden className="fixed inset-0">
        <Image src="/auth-backdrop.jpg" alt="" fill priority sizes="100vw" className="object-cover object-top" />
        <div className="absolute inset-0 bg-black/40 backdrop-blur-md" />
      </div>
      <main className="relative flex min-h-screen items-center justify-center px-4 py-10">{children}</main>
    </div>
  );
}
