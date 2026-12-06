'use client';

import { routes } from '@/lib/routes';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading, PasswordInput } from '@/components/auth-form';
import { Logo } from '@/components/logo';
import { Button, Field, FormError, Input } from '@/components/ui';
import { api } from '@/lib/api';
import type { Me } from '@/lib/types';

const schema = z.object({ email: z.email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

export default function AdminLoginPage() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema) });
  const signIn = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api<Me>('/auth/admin/sign-in', { body }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me);
      router.replace(routes.admin.overview);
    },
  });
  const { errors } = form.formState;

  return (
    <div className="hero-glow flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">
        <div className="mb-8 flex items-center gap-2">
          <Logo />
          <span className="rounded-md bg-gray-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">ADMIN</span>
        </div>
        <AuthHeading title="Admin sign in" body="Operations console for PaySplit staff." />
        <form onSubmit={form.handleSubmit((v) => signIn.mutate(v))} className="space-y-5" noValidate>
          <Field label="Work email" error={errors.email?.message}>
            {(id) => <Input id={id} type="email" autoComplete="email" {...form.register('email')} />}
          </Field>
          <Field label="Password" error={errors.password?.message}>
            {(id) => <PasswordInput id={id} autoComplete="current-password" {...form.register('password')} />}
          </Field>
          <FormError error={signIn.error} />
          <Button type="submit" className="w-full" loading={signIn.isPending}>
            Sign in
          </Button>
        </form>
        <p className="mt-6 flex items-center gap-2 text-xs text-gray-500">
          <ShieldCheck className="size-4" /> Every admin action is recorded in the audit log.
        </p>
      </div>
    </div>
  );
}
