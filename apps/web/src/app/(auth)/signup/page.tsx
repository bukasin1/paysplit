'use client';

import { routes } from '@/lib/routes';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AuthActions,
  AuthBody,
  AuthFooter,
  AuthHeader,
  AuthLink,
  AuthModal,
  PasswordInput,
  tallButton,
  tallField,
  useRedirectIfSignedIn,
} from '@/components/auth-form';
import { Button, Field, FormError, Input } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';

const schema = z
  .object({
    firstName: z.string().trim().min(1, 'Enter your first name').max(60),
    lastName: z.string().trim().min(1, 'Enter your last name').max(60),
    email: z.email('Enter a valid email'),
    password: z.string().min(8, 'Use at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export default function SignupPage() {
  useRedirectIfSignedIn();
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema) });
  const signUp = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api<Me>('/auth/sign-up', { body }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me);
      router.replace(routes.verifyEmail);
    },
  });
  const { errors } = form.formState;
  const emailTaken = signUp.error instanceof ApiError && signUp.error.status === 409;

  return (
    <AuthModal>
      <form onSubmit={form.handleSubmit((v) => signUp.mutate(v))} noValidate>
        <AuthHeader title="Create an account" body="Enter your details to create your account" />
        <AuthBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First Name" error={errors.firstName?.message}>
              {(id) => (
                <Input
                  id={id}
                  autoComplete="given-name"
                  placeholder="Enter first name"
                  className={tallField}
                  {...form.register('firstName')}
                />
              )}
            </Field>
            <Field label="Last Name" error={errors.lastName?.message}>
              {(id) => (
                <Input
                  id={id}
                  autoComplete="family-name"
                  placeholder="Enter last name"
                  className={tallField}
                  {...form.register('lastName')}
                />
              )}
            </Field>
          </div>
          <Field label="Email" error={errors.email?.message}>
            {(id) => (
              <Input
                id={id}
                type="email"
                autoComplete="email"
                placeholder="Enter your email"
                className={tallField}
                {...form.register('email')}
              />
            )}
          </Field>
          <Field label="Password" error={errors.password?.message} hint="At least 8 characters.">
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="new-password"
                placeholder="Create a password"
                className={tallField}
                {...form.register('password')}
              />
            )}
          </Field>
          <Field label="Confirm Password" error={errors.confirmPassword?.message}>
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className={tallField}
                {...form.register('confirmPassword')}
              />
            )}
          </Field>
          <FormError error={signUp.error} />
          {emailTaken && (
            <p className="text-sm text-[#475466]">
              Is this you? <AuthLink href={routes.login}>Log in instead</AuthLink> or{' '}
              <AuthLink href={routes.forgotPassword}>reset your password</AuthLink>.
            </p>
          )}
        </AuthBody>
        <AuthActions>
          <Button type="submit" className={tallButton} loading={signUp.isPending}>
            {signUp.isPending ? 'Creating your account…' : 'Confirm'}
          </Button>
          <AuthFooter>
            Already have an account? <AuthLink href={routes.login}>Sign in</AuthLink>
          </AuthFooter>
        </AuthActions>
      </form>
    </AuthModal>
  );
}
