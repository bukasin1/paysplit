'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { toKobo } from '@paysplit/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { SetupGate } from '@/components/guards';
import { SETUP_STEPS, Stepper } from '@/components/stepper';
import { Button, Card, Field, FormError, Input, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import { ordinal } from '@/lib/format';

const schema = z.object({
  country: z.string().length(2),
  phone: z
    .string()
    .trim()
    .regex(/^\+?\d{7,15}$/, 'Enter a valid phone number'),
  employerName: z.string().trim().min(1, 'Enter your employer').max(120),
  monthlySalary: z.string().refine((v) => toKobo(v) > 0, 'Enter your monthly salary in naira'),
  expectedPayDay: z.coerce.number().int().min(1).max(31),
});

export default function OnboardingPage() {
  return <SetupGate step="/onboarding">{() => <OnboardingForm />}</SetupGate>;
}

function OnboardingForm() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { country: 'NG', expectedPayDay: 25 },
  });
  const save = useMutation({
    mutationFn: (v: z.output<typeof schema>) =>
      api('/me/onboarding', { method: 'PUT', body: { ...v, monthlySalary: toKobo(v.monthlySalary) } }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['me'] });
      router.replace('/verify-identity');
    },
  });
  const { errors } = form.formState;

  return (
    <>
      <Stepper steps={SETUP_STEPS} current={0} />
      <h1 className="text-2xl font-semibold text-gray-900">Tell us about your income</h1>
      <p className="mt-1 mb-6 text-sm text-gray-500">We use this to size your split rules and know when to expect salary.</p>
      <Card className="p-6">
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-5" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Country" error={errors.country?.message}>
              {(id) => (
                <Select id={id} {...form.register('country')}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Phone number" error={errors.phone?.message}>
              {(id) => <Input id={id} type="tel" autoComplete="tel" placeholder="+2348012345678" {...form.register('phone')} />}
            </Field>
          </div>
          <Field label="Employer name" error={errors.employerName?.message}>
            {(id) => <Input id={id} autoComplete="organization" placeholder="Acme Ltd" {...form.register('employerName')} />}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Monthly salary (₦)" error={errors.monthlySalary?.message}>
              {(id) => <Input id={id} inputMode="decimal" placeholder="600,000" {...form.register('monthlySalary')} />}
            </Field>
            <Field label="Usual pay day" error={errors.expectedPayDay?.message}>
              {(id) => (
                <Select id={id} {...form.register('expectedPayDay')}>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {ordinal(d)} of the month
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <FormError error={save.error} />
          <Button type="submit" className="w-full" loading={save.isPending}>
            Continue
          </Button>
        </form>
      </Card>
    </>
  );
}
