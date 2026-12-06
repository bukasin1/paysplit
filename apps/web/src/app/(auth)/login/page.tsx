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
import { customerHome } from '@/lib/session';
import type { Me } from '@/lib/types';

const schema = z.object({ email: z.email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

export default function LoginPage() {
  useRedirectIfSignedIn();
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
  const isAdminAccount = signIn.error instanceof ApiError && signIn.error.status === 403;

  return (
    <AuthModal>
      <form onSubmit={form.handleSubmit((v) => signIn.mutate(v))} noValidate>
        <AuthHeader title="Welcome back!" body="Please enter your details to log in to your account" />
        <AuthBody>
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
          <Field label="Password" error={errors.password?.message}>
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                placeholder="Enter your password"
                className={tallField}
                {...form.register('password')}
              />
            )}
          </Field>
          <div className="flex justify-end">
            <AuthLink href={routes.forgotPassword} className="text-sm no-underline hover:underline">
              Forgot password
            </AuthLink>
          </div>
          <FormError error={signIn.error} />
          {isAdminAccount && (
            <p className="text-sm">
              <AuthLink href={routes.admin.login}>Go to the admin console</AuthLink>
            </p>
          )}
        </AuthBody>
        <AuthActions>
          <Button type="submit" className={tallButton} loading={signIn.isPending}>
            {signIn.isPending ? 'Logging in…' : 'Confirm'}
          </Button>
          <AuthFooter>
            Don&apos;t have an account? <AuthLink href={routes.signup}>Create One</AuthLink>
          </AuthFooter>
        </AuthActions>
      </form>
    </AuthModal>
  );
}
