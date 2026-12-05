'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading, PasswordInput } from '@/components/auth-form';
import { Button, Field, FormError, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { customerHome } from '@/lib/session';
import type { Me } from '@/lib/types';

const schema = z.object({ email: z.email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

export default function LoginPage() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema) });
  const signIn = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api<Me>('/auth/sign-in', { body }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me);
      router.replace(customerHome(me));
    },
  });
  const { errors } = form.formState;

  return (
    <>
      <AuthHeading title="Welcome back" body="Log in to manage your salary splits." />
      <form onSubmit={form.handleSubmit((v) => signIn.mutate(v))} className="space-y-5" noValidate>
        <Field label="Email address" error={errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(id) => <PasswordInput id={id} autoComplete="current-password" placeholder="••••••••" {...form.register('password')} />}
        </Field>
        <div className="text-right text-sm">
          <Link href="/forgot-password" className="text-brand-500 hover:underline">
            Forgot password?
          </Link>
        </div>
        <FormError error={signIn.error} />
        <Button type="submit" className="w-full" loading={signIn.isPending}>
          Log in
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-gray-500">
        New to PaySplit?{' '}
        <Link href="/signup" className="font-medium text-brand-500 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
