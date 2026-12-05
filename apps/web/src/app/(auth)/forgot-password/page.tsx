'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthHeading } from '@/components/auth-form';
import { Button, Field, FormError, Input } from '@/components/ui';
import { api } from '@/lib/api';

const schema = z.object({ email: z.email('Enter a valid email') });

export default function ForgotPasswordPage() {
  const form = useForm({ resolver: zodResolver(schema) });
  const request = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api('/auth/password/forgot', { body }),
  });

  if (request.isSuccess) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto mb-4 size-10 text-brand-500" />
        <AuthHeading
          title="Check your inbox"
          body={`If an account exists for ${form.getValues('email')}, we've sent a link to reset your password.`}
        />
        <Link href="/login" className="text-sm font-medium text-brand-500 hover:underline">
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Forgot your password?" body="Enter your email and we'll send you a reset link." />
      <form onSubmit={form.handleSubmit((v) => request.mutate(v))} className="space-y-5" noValidate>
        <Field label="Email address" error={form.formState.errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="email" {...form.register('email')} />}
        </Field>
        <FormError error={request.error} />
        <Button type="submit" className="w-full" loading={request.isPending}>
          Send reset link
        </Button>
      </form>
      <p className="mt-8 text-center text-sm">
        <Link href="/login" className="text-brand-500 hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}
