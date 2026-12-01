"use client";

import { AlertCircle, ArrowRight, KeyRound, Loader2, Mail, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { api, sessionChanged } from "@/lib/live/client";
import type { SessionUser } from "@/lib/live/types";
import { inputClass } from "@/components/ui/sheet";

/**
 * Patient sign-in with a one-time code sent by email: enter the email, then the 6-digit code.
 * "welcome" matches the website's sign-in card; "plain" is for the apps.
 */
export function EmailCodeForm({
  variant,
  initialEmail = "",
  onSignedIn,
  onBack,
}: {
  variant: "welcome" | "plain";
  initialEmail?: string;
  onSignedIn: (user: SessionUser) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  // When the code stops working (the server enforces it too) and how many seconds are left.
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const welcome = variant === "welcome";
  const expired = step === "code" && deadline !== null && left <= 0;

  useEffect(() => {
    if (deadline === null) return undefined;
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      return setError("Enter the email address on your account.");
    setBusy(true);
    try {
      const r = await api<{ message: string; demoCode?: string; expiresIn?: number }>(
        "/api/auth/otp/request",
        { body: { email } },
      );
      setNote(r.message);
      setDeadline(Date.now() + (r.expiresIn ?? 60) * 1000);
      setDemoCode(r.demoCode ?? null);
      setCode("");
      setStep("code");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send a code. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (expired) return setError("This code has expired. Send a new one.");
    if (code.replace(/\D/g, "").length !== 6)
      return setError("Enter the 6-digit code from the email.");
    setBusy(true);
    try {
      const r = await api<{ user: SessionUser }>("/api/auth/otp/verify", { body: { email, code } });
      sessionChanged();
      onSignedIn(r.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That code didn't work.");
      setBusy(false);
    }
  }

  const errorNote = error && (
    <p
      role="alert"
      className={welcome ? "si-error" : "flex items-center gap-2 text-small font-medium text-over"}
    >
      <AlertCircle className={welcome ? undefined : "size-4"} aria-hidden="true" />
      {error}
    </p>
  );
  const links = (
    <div className={welcome ? "si-links" : "flex justify-between text-small"}>
      <button
        type="button"
        className={welcome ? "si-link" : "cursor-pointer font-semibold text-accent"}
        onClick={onBack}
      >
        Sign in another way
      </button>
      {step === "code" && (
        <button
          type="button"
          className={welcome ? cn("si-link", "si-end") : "cursor-pointer font-semibold text-accent"}
          disabled={busy}
          onClick={() => void send()}
        >
          Send a new code
        </button>
      )}
    </div>
  );
  const submitLabel = busy
    ? step === "email"
      ? "Sending…"
      : "Signing in…"
    : step === "email"
      ? "Email me a code"
      : "Sign in";

  if (step === "email") {
    return (
      <form onSubmit={send} className={welcome ? "si-form" : "flex flex-col gap-4"} noValidate>
        <div className={welcome ? "si-field" : "flex flex-col gap-1"}>
          <label
            htmlFor="otp-email"
            className={welcome ? "si-label" : "text-caption font-semibold text-ink-700"}
          >
            <Mail className={welcome ? undefined : "mr-1 inline size-3.5"} aria-hidden="true" />
            Email address
          </label>
          <div className={welcome ? "si-input" : undefined}>
            <input
              id="otp-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={welcome ? undefined : inputClass}
            />
          </div>
          <p className={welcome ? "si-hint" : "text-caption text-ink-500"}>
            We&apos;ll email you a 6-digit code. No password needed.
          </p>
        </div>
        {errorNote}
        {links}
        {welcome ? (
          <button type="submit" disabled={busy} className="si-submit">
            {busy && (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            )}
            {submitLabel}
            {!busy && <ArrowRight aria-hidden="true" />}
          </button>
        ) : (
          <Button type="submit" variant="primary" disabled={busy} className="h-11 text-body">
            {submitLabel}
          </Button>
        )}
      </form>
    );
  }

  return (
    <form onSubmit={verify} className={welcome ? "si-form" : "flex flex-col gap-4"} noValidate>
      <p
        role="status"
        className={
          welcome
            ? "si-notice"
            : "rounded-control bg-accent-tint px-3 py-2 text-caption text-ink-700"
        }
      >
        <MailCheck className="mr-1 inline size-4" aria-hidden="true" />
        {note}
      </p>
      {demoCode && (
        <p className={welcome ? "si-hint" : "text-caption text-ink-500"}>
          Demo account: your code is{" "}
          <strong className="font-mono tracking-widest">{demoCode}</strong>
        </p>
      )}
      <div className={welcome ? "si-field" : "flex flex-col gap-1"}>
        <label
          htmlFor="otp-code"
          className={welcome ? "si-label" : "text-caption font-semibold text-ink-700"}
        >
          <KeyRound className={welcome ? undefined : "mr-1 inline size-3.5"} aria-hidden="true" />
          6-digit code
        </label>
        <div className={welcome ? "si-input" : undefined}>
          <input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={cn(welcome ? undefined : inputClass, "font-mono tracking-[0.4em]")}
          />
        </div>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={cn(
          welcome ? "si-hint" : "text-caption",
          expired ? "font-semibold text-over" : "text-ink-500",
        )}
      >
        {expired
          ? "This code has expired. Send a new one."
          : `Code expires in 0:${String(left).padStart(2, "0")}`}
      </p>
      {errorNote}
      {links}
      {welcome ? (
        <button type="submit" disabled={busy || expired} className="si-submit">
          {busy && (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          )}
          {submitLabel}
          {!busy && <ArrowRight aria-hidden="true" />}
        </button>
      ) : (
        <Button
          type="submit"
          variant="primary"
          disabled={busy || expired}
          className="h-11 text-body"
        >
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
