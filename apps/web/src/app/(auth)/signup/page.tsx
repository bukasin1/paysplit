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
import type { Me } from '@/lib/types';

const schema = z
  .object({
    firstName: z.string().trim().min(1, 'Enter your first name').max(60),
    lastName: z.string().trim().min(1, 'Enter your last name').max(60),
    email: z.email('Enter a valid email'),
    password: z.string().min(8, 'Use at least 8 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export default function SignupPage() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema) });
  const signUp = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api<Me>('/auth/sign-up', { body }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me);
      router.replace('/verify-email');
    },
  });
  const { errors } = form.formState;

  return (
    <>
      <AuthHeading title="Create your account" body="It takes about two minutes to start splitting your salary." />
      <form onSubmit={form.handleSubmit((v) => signUp.mutate(v))} className="space-y-5" noValidate>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" error={errors.firstName?.message}>
            {(id) => <Input id={id} autoComplete="given-name" {...form.register('firstName')} />}
          </Field>
          <Field label="Last name" error={errors.lastName?.message}>
            {(id) => <Input id={id} autoComplete="family-name" {...form.register('lastName')} />}
          </Field>
        </div>
        <Field label="Email address" error={errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />}
        </Field>
        <Field label="Password" error={errors.password?.message} hint="At least 8 characters.">
          {(id) => <PasswordInput id={id} autoComplete="new-password" {...form.register('password')} />}
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword?.message}>
          {(id) => <PasswordInput id={id} autoComplete="new-password" {...form.register('confirmPassword')} />}
        </Field>
        <FormError error={signUp.error} />
        <Button type="submit" className="w-full" loading={signUp.isPending}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-gray-500">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-brand-500 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
