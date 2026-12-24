"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { api, sessionChanged, useToday } from "@/lib/live/client";
import { PASSWORD_MIN } from "@/lib/live/password";
import { blankRegister, registerErrors, type RegisterInput } from "@/lib/live/register";
import type { SessionUser } from "@/lib/live/types";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { DateField, TextField, Tick } from "./form-bits";

/** Create an account on the website or in the patient app. Care starts with a request after it. */
export function RegisterForm({ onDone }: { onDone: (user: SessionUser) => void }) {
  const today = useToday() ?? "";
  const [v, setV] = useState<RegisterInput>(blankRegister);
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<RegisterInput>) => setV((x) => ({ ...x, ...patch }));
  const errors = registerErrors(v, today);
  const mismatch = v.password !== again ? "The two passwords don't match" : undefined;
  const err = (k: keyof RegisterInput) => (tried ? errors[k] : undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    setError(null);
    if (Object.keys(errors).length || mismatch) return;
    setBusy(true);
    try {
      const { user } = await api<{ user: SessionUser }>("/api/auth/register", { body: v });
      sessionChanged();
      onDone(user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create your account. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="@container flex flex-col gap-4" noValidate>
      <div className="grid gap-4 @lg:grid-cols-2">
        <TextField
          label="First name"
          required
          autoComplete="given-name"
          value={v.firstName}
          onChange={(firstName) => set({ firstName })}
          error={err("firstName")}
        />
        <TextField
          label="Last name"
          required
          autoComplete="family-name"
          value={v.lastName}
          onChange={(lastName) => set({ lastName })}
          error={err("lastName")}
        />
        <TextField
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={v.email}
          onChange={(email) => set({ email })}
          error={err("email")}
        />
        <TextField
          label="Mobile"
          type="tel"
          required
          autoComplete="tel"
          placeholder="04xx xxx xxx"
          value={v.mobile}
          onChange={(mobile) => set({ mobile })}
          error={err("mobile")}
        />
        <div className="@lg:col-span-2">
          <DateField
            label="Date of birth"
            required
            value={v.dateOfBirth}
            onChange={(dateOfBirth) => set({ dateOfBirth })}
            error={err("dateOfBirth")}
          />
        </div>
        <Field
          label="Password"
          hint={`At least ${PASSWORD_MIN} characters`}
          error={err("password")}
        >
          <input
            type="password"
            autoComplete="new-password"
            value={v.password}
            aria-invalid={Boolean(err("password"))}
            onChange={(e) => set({ password: e.target.value })}
            className={cn(inputClass, err("password") && "border-over")}
          />
        </Field>
        <Field label="Password again" error={tried ? mismatch : undefined}>
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            aria-invalid={Boolean(tried && mismatch)}
            onChange={(e) => setAgain(e.target.value)}
            className={cn(inputClass, tried && mismatch && "border-over")}
          />
        </Field>
      </div>
      <Tick checked={v.consent} onChange={(consent) => set({ consent })} error={err("consent")}>
        I agree that Medisense can keep these details to set up my account and answer my requests.
      </Tick>
      {error && (
        <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" loading={busy} className="min-h-12">
        Create account
      </Button>
      <p className="text-caption text-ink-500">
        An account doesn&apos;t book anything. Once you&apos;re in, ask for therapy for yourself or
        a family member.
      </p>
    </form>
  );
}
