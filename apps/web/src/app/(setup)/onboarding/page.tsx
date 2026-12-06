'use client';

import { routes } from '@/lib/routes';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { tallButton, tallField } from '@/components/auth-form';
import { SetupGate } from '@/components/guards';
import { KycShell, KycTitle } from '@/components/kyc-shell';
import { Button, ErrorState, Field, FormError, Input, Loading, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import type { Me, Profile } from '@/lib/types';

const schema = z.object({
  country: z.string().length(2, 'Choose your country'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, '').replace(/^0/, ''))
    .pipe(z.string().regex(/^\d{6,14}$/, 'Enter a valid phone number')),
});

const dialCode = (country: string) => COUNTRIES.find((c) => c.code === country)?.dial ?? '+';

export default function OnboardingPage() {
  return <SetupGate step={routes.onboarding}>{(me) => <ProfileBasics me={me} />}</SetupGate>;
}

/** Figma "Profile Basics": country (which picks the KYC region) and phone. Income comes later, in the setup checklist. */
function ProfileBasics({ me }: { me: Me }) {
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<Profile>('/me/profile'),
    enabled: me.onboarded,
  });
  if (me.onboarded && profile.isPending) return <Loading />;
  if (profile.error) return <ErrorState error={profile.error} retry={() => profile.refetch()} />;
  return <ProfileForm profile={profile.data} />;
}

function ProfileForm({ profile }: { profile?: Profile }) {
  const router = useRouter();
  const client = useQueryClient();
  const country = profile?.country ?? 'NG';
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      country,
      phone: profile?.phone?.replace(dialCode(country), '') ?? '',
    },
  });
  const save = useMutation({
    mutationFn: (v: z.output<typeof schema>) =>
      api('/me/onboarding', {
        method: 'PUT',
        body: {
          country: v.country,
          phone: `${dialCode(v.country)}${v.phone}`,
          employerName: profile?.employerName ?? undefined,
          monthlySalary: profile?.monthlySalary ?? undefined,
          expectedPayDay: profile?.expectedPayDay ?? undefined,
        },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['me'] });
      await client.invalidateQueries({ queryKey: ['profile'] });
      await client.invalidateQueries({ queryKey: ['kyc'] });
      router.replace(routes.verifyIdentity);
    },
  });
  const { errors } = form.formState;
  const selected = useWatch({ control: form.control, name: 'country' });

  return (
    <KycShell step={0}>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="flex h-full flex-col">
        <KycTitle
          title="Profile Basics"
          body="Select your country of residence. It decides how we verify your identity."
        />
        <div className="space-y-4">
          <Field label="Country" error={errors.country?.message}>
            {(id) => (
              <Select id={id} className={tallField} {...form.register('country')}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Mobile Phone Number"
            error={errors.phone?.message}
            hint="We'll use this number for verification and messages about your account."
          >
            {(id) => (
              <div className="flex rounded-xl shadow-xs">
                <span className="flex h-15 items-center rounded-l-xl border border-r-0 border-[#cfd4dc] px-3.5 text-base text-[#344053]">
                  {dialCode(selected)}
                </span>
                <Input
                  id={id}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="803 456 7890"
                  className="h-15 rounded-l-none text-base"
                  {...form.register('phone')}
                />
              </div>
            )}
          </Field>
          <FormError error={save.error} />
        </div>
        <Button type="submit" className={`${tallButton} mt-10 lg:mt-auto`} loading={save.isPending}>
          Continue
        </Button>
      </form>
    </KycShell>
  );
}
