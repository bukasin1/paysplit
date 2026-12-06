"use client";

/** Settings sections shared by the customer and admin settings pages (Figma "Profile & Setting"). */

import { clsx } from "clsx";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import { COUNTRIES } from "@/lib/countries";
import { PasswordInput } from "./auth-form";
import { toast } from "./toast";
import { Button, Field, FormError, Input, Modal } from "./ui";

/** Grey tray with a title row and a white inner card. */
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-3xl border border-[#e4e4e4] bg-[#f9f9f9] p-2">
      <div className="flex min-h-10 items-center justify-between gap-3 px-2 pt-1 sm:px-3">
        <h2 className="text-lg text-[#171918]">{title}</h2>
        {action}
      </div>
      <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-4">
        {children}
      </div>
    </section>
  );
}

export function useSaved() {
  const client = useQueryClient();
  return () => {
    client.invalidateQueries({ queryKey: ["profile"] });
    client.invalidateQueries({ queryKey: ["me"] });
    toast("Changes saved");
  };
}

export function SaveButton({
  dirty,
  valid,
  loading,
  onClick,
}: {
  dirty: boolean;
  valid: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  if (!dirty && !loading) return null;
  return (
    <Button size="sm" loading={loading} disabled={!valid} onClick={onClick}>
      Save changes
    </Button>
  );
}

export function PersonalDetails({
  user,
  country,
}: {
  user: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
  };
  /** Shows the country's dialling code in front of the phone number. */
  country?: string | null;
}) {
  const saved = useSaved();
  const dial = COUNTRIES.find((c) => c.code === country)?.dial;
  const local = (p?: string | null) =>
    p && dial && p.startsWith(dial) ? p.slice(dial.length) : (p ?? "");
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [phone, setPhone] = useState(local(user.phone));
  const fullPhone = phone ? `${dial ?? ""}${phone.replace(/\s/g, "")}` : "";
  const phoneError =
    phone && !/^\+?\d{7,15}$/.test(fullPhone)
      ? "Enter a valid phone number"
      : undefined;
  const dirty =
    firstName.trim() !== user.firstName ||
    lastName.trim() !== user.lastName ||
    fullPhone !== (user.phone ?? "");
  const save = useMutation({
    mutationFn: () =>
      api("/auth/account", {
        method: "PATCH",
        body: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          ...(fullPhone ? { phone: fullPhone } : {}),
        },
      }),
    onSuccess: saved,
  });
  return (
    <Section
      title="Personal details"
      action={
        <SaveButton
          dirty={dirty}
          valid={!!firstName.trim() && !!lastName.trim() && !phoneError}
          loading={save.isPending}
          onClick={() => save.mutate()}
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First name"
          error={firstName.trim() ? undefined : "Enter your first name"}
        >
          {(id) => (
            <Input
              id={id}
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Last name"
          error={lastName.trim() ? undefined : "Enter your last name"}
        >
          {(id) => (
            <Input
              id={id}
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Email address"
          hint="Contact support to change your email."
        >
          {(id) => <Input id={id} value={user.email} disabled />}
        </Field>
        <Field label="Phone number" error={phoneError}>
          {(id) => (
            <div className="flex">
              {dial && (
                <span className="flex h-11 items-center rounded-l-xl border border-r-0 border-gray-300 bg-gray-50 px-3 text-sm text-gray-700">
                  {dial}
                </span>
              )}
              <Input
                id={id}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className={clsx(dial && "rounded-l-none")}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          )}
        </Field>
      </div>
      {save.error && (
        <div className="mt-4">
          <FormError error={save.error} />
        </div>
      )}
    </Section>
  );
}

export function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={clsx(
        "relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-60",
        checked ? "bg-brand-500" : "bg-[#e4e4e4]",
      )}
    >
      <span
        className={clsx(
          "absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]",
          checked ? "left-[18px]" : "left-0.5",
        )}
      />
    </button>
  );
}

/** `inline` shows the password form in place (admin Figma) instead of behind a button (customer Figma). */
export function Security({ inline }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  return (
    <Section title="Security">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[#171918]">Password</p>
          <p className="mt-1 text-sm text-[#555653]">
            Changing it signs you out on your other devices.
          </p>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-10 rounded-xl border border-brand-500 px-4 text-sm text-brand-500 hover:bg-brand-50"
          >
            Change password
          </button>
        )}
      </div>
      {inline ? (
        <div className="mt-4">
          <ChangePassword key={round} onDone={() => setRound((r) => r + 1)} />
        </div>
      ) : (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Change password"
          description="Use at least 8 characters."
        >
          <ChangePassword
            onDone={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </Modal>
      )}
    </Section>
  );
}

function ChangePassword({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const change = useMutation({
    mutationFn: () =>
      api("/auth/password/change", {
        body: { currentPassword, password, confirmPassword },
      }),
    onSuccess: () => {
      toast("Password changed. Your other devices were signed out.");
      onDone();
    },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        change.mutate();
      }}
    >
      <Field label="Current password">
        {(id) => (
          <PasswordInput
            id={id}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="New password"
        error={
          password && password.length < 8
            ? "Use at least 8 characters"
            : undefined
        }
      >
        {(id) => (
          <PasswordInput
            id={id}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Confirm new password"
        error={
          confirmPassword && confirmPassword !== password
            ? "Passwords do not match"
            : undefined
        }
      >
        {(id) => (
          <PasswordInput
            id={id}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        )}
      </Field>
      <FormError error={change.error} />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          loading={change.isPending}
          disabled={
            !currentPassword ||
            password.length < 8 ||
            password !== confirmPassword
          }
        >
          Change password
        </Button>
      </div>
    </form>
  );
}
