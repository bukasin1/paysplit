'use client';

import { routes } from '@/lib/routes';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, LinkIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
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
} from '@/components/auth-form';
import { Button, ButtonLink, Field, FormError, Loading } from '@/components/ui';
import { api } from '@/lib/api';

const schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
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
      <AuthModal>
        <AuthHeader
          icon={<LinkIcon className="size-12 text-warning" />}
          title="This link is incomplete"
          body="Open the reset link from your email again, or request a new one."
        />
        <AuthActions className="mt-3">
          <ButtonLink href={routes.forgotPassword} className={tallButton}>
            Request a new link
          </ButtonLink>
        </AuthActions>
      </AuthModal>
    );
  }

  if (reset.isSuccess) {
    return (
      <AuthModal>
        <AuthHeader
          icon={<CheckCircle2 className="size-12 text-success" />}
          title="Password updated"
          body="For your security, we've signed you out of every device. Log in with your new password."
        />
        <AuthActions className="mt-3">
          <ButtonLink href={routes.login} className={tallButton}>
            Log in
          </ButtonLink>
        </AuthActions>
      </AuthModal>
    );
  }

  return (
    <AuthModal>
      <form onSubmit={form.handleSubmit((v) => reset.mutate(v))} noValidate>
        <AuthHeader title="Choose a new password" body="Use at least 8 characters you haven't used here before" />
        <AuthBody>
          <Field label="New Password" error={errors.password?.message}>
            {(id) => (
              <PasswordInput id={id} autoComplete="new-password" className={tallField} {...form.register('password')} />
            )}
          </Field>
          <Field label="Confirm New Password" error={errors.confirmPassword?.message}>
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="new-password"
                className={tallField}
                {...form.register('confirmPassword')}
              />
            )}
          </Field>
          <FormError error={reset.error} />
        </AuthBody>
        <AuthActions>
          <Button type="submit" className={tallButton} loading={reset.isPending}>
            Reset password
          </Button>
          <AuthFooter>
            {reset.isError ? (
              <>
                Link expired? <AuthLink href={routes.forgotPassword}>Request a new one</AuthLink>
              </>
            ) : (
              <AuthLink href={routes.login}>Back to log in</AuthLink>
            )}
          </AuthFooter>
        </AuthActions>
      </form>
    </AuthModal>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <AuthModal>
          <Loading />
        </AuthModal>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
