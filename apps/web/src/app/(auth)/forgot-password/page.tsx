'use client';

import { routes } from '@/lib/routes';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AuthActions,
  AuthBody,
  AuthFooter,
  AuthHeader,
  AuthLink,
  AuthModal,
  tallButton,
  tallField,
} from '@/components/auth-form';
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
      <AuthModal>
        <AuthHeader
          icon={<MailCheck className="size-12 text-brand-500" />}
          title="Check your inbox"
          body={
            <>
              If an account exists for <span className="font-medium text-gray-900">{form.getValues('email')}</span>,
              we&apos;ve sent a link to reset your password. It may take a minute to arrive.
            </>
          }
        />
        <AuthActions className="mt-3">
          <Button
            variant="outline"
            className={tallButton}
            loading={request.isPending}
            onClick={() => request.mutate(form.getValues())}
          >
            Send it again
          </Button>
          <AuthFooter>
            Remembered it? <AuthLink href={routes.login}>Back to log in</AuthLink>
          </AuthFooter>
        </AuthActions>
      </AuthModal>
    );
  }

  return (
    <AuthModal>
      <form onSubmit={form.handleSubmit((v) => request.mutate(v))} noValidate>
        <AuthHeader title="Forgot your password?" body="Enter your email and we'll send you a link to reset it" />
        <AuthBody>
          <Field label="Email" error={form.formState.errors.email?.message}>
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
          <FormError error={request.error} />
        </AuthBody>
        <AuthActions>
          <Button type="submit" className={tallButton} loading={request.isPending}>
            Send reset link
          </Button>
          <AuthFooter>
            Remembered it? <AuthLink href={routes.login}>Back to log in</AuthLink>
          </AuthFooter>
        </AuthActions>
      </form>
    </AuthModal>
  );
}
