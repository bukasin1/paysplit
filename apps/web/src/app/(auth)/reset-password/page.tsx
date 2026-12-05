'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading, PasswordInput } from '@/components/auth-form';
import { Button, ButtonLink, Field, FormError, Loading } from '@/components/ui';
import { api } from '@/lib/api';

const schema = z
  .object({ password: z.string().min(8, 'Use at least 8 characters').max(128), confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';
  const form = useForm({ resolver: zodResolver(schema) });
  const reset = useMutation({
    mutationFn: ({ password }: z.infer<typeof schema>) => api('/auth/password/reset', { body: { token, password } }),
  });
  const { errors } = form.formState;

  if (!token) {
    return (
      <>
        <AuthHeading title="Link is incomplete" body="Open the reset link from your email again, or request a new one." />
        <ButtonLink href="/forgot-password" className="w-full">
          Request a new link
        </ButtonLink>
      </>
    );
  }

  if (reset.isSuccess) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto mb-4 size-10 text-success" />
        <AuthHeading title="Password updated" body="For your security, we've signed you out of every device." />
        <ButtonLink href="/login" className="w-full">
          Log in
        </ButtonLink>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Choose a new password" />
      <form onSubmit={form.handleSubmit((v) => reset.mutate(v))} className="space-y-5" noValidate>
        <Field label="New password" error={errors.password?.message}>
          {(id) => <PasswordInput id={id} autoComplete="new-password" {...form.register('password')} />}
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword?.message}>
          {(id) => <PasswordInput id={id} autoComplete="new-password" {...form.register('confirmPassword')} />}
        </Field>
        <FormError error={reset.error} />
        <Button type="submit" className="w-full" loading={reset.isPending}>
          Reset password
        </Button>
        {reset.isError && (
          <p className="text-center text-sm">
            <Link href="/forgot-password" className="text-brand-500 hover:underline">
              Request a new link
            </Link>
          </p>
        )}
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
