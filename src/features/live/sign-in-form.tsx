"use client";

import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { api, sessionChanged } from "@/lib/live/client";
import type { PublicReferralDto, SessionUser } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import { EmailCodeForm } from "./email-code-form";
import { PASSWORD_MIN } from "@/lib/live/password";

type Mode = "sign-in" | "activate" | "email-code";

function IconField({
  id,
  label,
  hint,
  icon,
  children,
  trailing,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  icon: ReactNode;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-caption font-semibold text-ink-700">
        {label}
      </label>
      <div className="flex h-11 items-center gap-2.5 rounded-control border border-border-strong bg-raised px-3 focus-within:border-accent focus-within:shadow-focus">
        <span className="flex-none text-ink-500" aria-hidden="true">
          {icon}
        </span>
        {children}
        {trailing}
      </div>
      {hint && <span className="text-caption text-ink-500">{hint}</span>}
    </div>
  );
}

const inputBare =
  "h-full min-w-0 flex-1 bg-transparent text-small text-ink-900 outline-none placeholder:text-ink-500";

/** Staff sign in with email and password; patients and families with their MRN. */
export function SignInForm({
  onSignedIn,
  onPending,
  initialMode = "sign-in",
  initialEmail = "",
  initialCode = "",
  staffOnly = false,
  pendingUser = null,
  onChoosePassword,
  variant = "plain",
  initialWho = "staff",
  onWhoChange,
}: {
  onSignedIn: (user: SessionUser) => void;
  /** A referral code whose referral isn't accepted yet: show its progress instead. */
  onPending?: (referral: PublicReferralDto, credentials: { email: string; code: string }) => void;
  initialMode?: Mode;
  initialEmail?: string;
  initialCode?: string;
  /** Staff apps (the therapist app): email and password only, no patient MRN option. */
  staffOnly?: boolean;
  /** Signed in with a temporary password from User control: start on choosing a new one. */
  pendingUser?: SessionUser | null;
  /** Told when a temporary password was accepted and the "choose your own" step opens. */
  onChoosePassword?: (user: SessionUser) => void;
  /** "welcome" is the website's sign-in card; the apps use the plain form. */
  variant?: "plain" | "welcome";
  /** Which tab opens first, so a remount (after a quick sign-in pick) keeps the tab. */
  initialWho?: "staff" | "patient";
  /** Told when the Staff/Patient tab changes, so quick sign-in can list matching accounts. */
  onWhoChange?: (who: "staff" | "patient") => void;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  // On the website, the person first says who they are; it sets the options and the wording.
  const [who, setWho] = useState<"staff" | "patient">(initialWho);
  const patient = !staffOnly && who === "patient";
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(initialCode);
  const [show, setShow] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<SessionUser | null>(pendingUser);
  const [forgot, setForgot] = useState(false);
  const activating = mode === "activate";

  const watchCaps = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState("CapsLock"));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!email.includes("@")) {
      setError(
        activating
          ? "Enter the email address the referral uses."
          : "Enter the email address for your account.",
      );
      return;
    }
    if (activating && code.trim().length < 6) {
      setError("Enter the MRN from your referral or your care team, like MRN-12112026-0001.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{
        user?: SessionUser;
        pending?: boolean;
        referral?: PublicReferralDto;
      }>(activating ? "/api/auth/activate" : "/api/auth/login", {
        body: activating ? { email, code } : { email, password },
      });
      if (result.pending && result.referral) {
        onPending?.(result.referral, { email, code });
        setBusy(false);
        return;
      }
      sessionChanged();
      if (result.user?.mustChangePassword) {
        setPending(result.user);
        onChoosePassword?.(result.user);
        setBusy(false);
        return;
      }
      if (result.user) onSignedIn(result.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign in. Try again.");
      setBusy(false);
    }
  }

  const eye = (
    <button
      type="button"
      onClick={() => setShow(!show)}
      aria-label={show ? "Hide password" : "Show password"}
      aria-pressed={show}
      className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-control text-ink-500 hover:bg-canvas hover:text-ink-900"
    >
      {show ? (
        <EyeOff className="size-4" aria-hidden="true" />
      ) : (
        <Eye className="size-4" aria-hidden="true" />
      )}
    </button>
  );

  if (mode === "email-code") {
    return (
      <EmailCodeForm
        variant={variant === "welcome" ? "welcome" : "plain"}
        initialEmail={email}
        onSignedIn={onSignedIn}
        onBack={() => {
          setMode("sign-in");
          setError(null);
        }}
      />
    );
  }

  if (pending) {
    return (
      <ChoosePassword
        user={pending}
        temporary={password}
        onDone={() => onSignedIn({ ...pending, mustChangePassword: false })}
      />
    );
  }

  if (variant === "welcome") {
    return (
      <form onSubmit={submit} className="si-form" noValidate>
        {!staffOnly && (
          <div role="tablist" aria-label="Sign in as" className="si-who">
            {(
              [
                ["staff", "Staff", "Admins and therapists"],
                ["patient", "Patient", "Patients and families"],
              ] as const
            ).map(([id, label, sub]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={who === id}
                onClick={() => {
                  setWho(id);
                  onWhoChange?.(id);
                  setError(null);
                }}
              >
                <span>{label}</span>
                <small>{sub}</small>
              </button>
            ))}
          </div>
        )}
        {activating && (
          <div className="si-field">
            <label htmlFor="code" className="si-label">
              <KeyRound aria-hidden="true" />
              MRN
            </label>
            <div className="si-input">
              <input
                id="code"
                required
                autoComplete="one-time-code"
                autoFocus
                placeholder="MRN-12112026-0001"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={24}
              />
            </div>
            <p className="si-hint">
              Enter the medical record number from your referral or your care team, with the email
              address the referral uses.
            </p>
          </div>
        )}
        <div className="si-field">
          <label htmlFor="email" className="si-label">
            <Mail aria-hidden="true" />
            Email address
          </label>
          <div className="si-input">
            <input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              placeholder={patient ? "you@example.com" : "name@medisense.com.au"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        {!activating && (
          <div className="si-field">
            <label htmlFor="password" className="si-label">
              <Lock aria-hidden="true" />
              Password
            </label>
            <div className="si-input">
              <input
                id="password"
                type={show ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={watchCaps}
                onKeyDown={watchCaps}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                className="si-eye"
              >
                {show ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
              </button>
            </div>
            {capsLock && <p className={cn("si-hint", "si-warning")}>Caps Lock is on.</p>}
          </div>
        )}
        {error && (
          <p role="alert" className="si-error">
            <AlertCircle aria-hidden="true" />
            {error}
          </p>
        )}
        <div className="si-links">
          {/* Patients sign in with their email: a password, or a code sent to it. The MRN is
              no longer a way in. */}
          {patient && (
            <button
              type="button"
              className="si-link"
              onClick={() => {
                setMode("email-code");
                setError(null);
              }}
            >
              Email me a code instead
            </button>
          )}
          {!activating && (
            <button
              type="button"
              className={cn("si-link", "si-end")}
              aria-expanded={forgot}
              onClick={() => setForgot(!forgot)}
            >
              Forgot your password?
            </button>
          )}
        </div>
        {forgot && !activating && (
          <p role="status" className="si-hint">
            {patient
              ? "Sign in with a code sent to your email instead, then set a new password in Account and security."
              : "Ask a Medisense admin for a temporary password."}
          </p>
        )}
        {patient && !activating && (
          <p className="si-hint">
            New to Medisense?{" "}
            <Link href="/register" className="si-link">
              Create an account
            </Link>
          </p>
        )}
        <button type="submit" disabled={busy} className="si-submit">
          {busy && (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          )}
          {busy ? "Signing in…" : activating ? "Continue" : "Sign in"}
          {!busy && <ArrowRight aria-hidden="true" />}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {!staffOnly && (
        <Segmented
          label="How do you want to continue?"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setError(null);
          }}
          options={[
            { id: "sign-in", label: "Sign in" },
            { id: "email-code", label: "Email code" },
          ]}
        />
      )}
      {activating && (
        <p className="rounded-control bg-accent-tint px-3 py-2 text-caption text-ink-700">
          Enter the email address the referral uses and your medical record number (MRN). Before the
          referral is accepted this shows its progress; after that it opens your app.
        </p>
      )}
      <IconField id="email" label="Email" icon={<Mail className="size-4" />}>
        <input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputBare}
        />
      </IconField>
      {activating && (
        <IconField id="code" label="MRN" icon={<KeyRound className="size-4" />}>
          <input
            id="code"
            required
            autoComplete="one-time-code"
            autoFocus
            placeholder="MRN-12112026-0001"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={24}
            className={cn(inputBare, "font-semibold tracking-wide uppercase")}
          />
        </IconField>
      )}
      {!activating && (
        <IconField
          id="password"
          label="Password"
          icon={<Lock className="size-4" />}
          trailing={eye}
          hint={capsLock ? <span className="text-watch">Caps Lock is on.</span> : undefined}
        >
          <input
            id="password"
            type={show ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyUp={watchCaps}
            onKeyDown={watchCaps}
            className={inputBare}
          />
        </IconField>
      )}
      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-control bg-over-bg px-3 py-2.5 text-small text-over"
        >
          <AlertCircle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy} className="h-11 text-body">
        {busy && (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        )}
        {busy ? "Signing in…" : activating ? "Continue" : "Sign in"}
      </Button>
    </form>
  );
}

/**
 * First sign-in with a temporary password from User control (or a reset): the person chooses
 * their own before going anywhere. The temporary one is asked for only if it isn't known here.
 */
function ChoosePassword({
  user,
  temporary,
  onDone,
}: {
  user: SessionUser;
  temporary: string;
  onDone: () => void;
}) {
  const [current, setCurrent] = useState(temporary);
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!current) return setError("Enter the temporary password you were given.");
    if (next.length < PASSWORD_MIN) return setError(`Use at least ${PASSWORD_MIN} characters.`);
    if (next !== again) return setError("The two passwords don't match.");
    if (next === current) return setError("Choose a password different from the temporary one.");
    setBusy(true);
    try {
      await api("/api/me/password", { body: { current, next } });
      sessionChanged();
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your password.");
      setBusy(false);
    }
  }

  const strength =
    next.length >= 12 ? "Strong" : next.length >= PASSWORD_MIN ? "Good" : "Too short";
  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <p className="rounded-control bg-accent-tint px-3 py-2 text-caption text-ink-700">
        Signed in as <strong>{user.email}</strong>. Choose a password only you know; the temporary
        one stops working once you save.
      </p>
      {!temporary && (
        <IconField id="temporary" label="Temporary password" icon={<KeyRound className="size-4" />}>
          <input
            id="temporary"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputBare}
          />
        </IconField>
      )}
      <IconField
        id="new-password"
        label="New password"
        icon={<Lock className="size-4" />}
        hint={
          next
            ? `${strength} · at least ${PASSWORD_MIN} characters`
            : `At least ${PASSWORD_MIN} characters`
        }
        trailing={
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={show ? "Hide passwords" : "Show passwords"}
            aria-pressed={show}
            className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-control text-ink-500 hover:bg-canvas hover:text-ink-900"
          >
            {show ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        }
      >
        <input
          id="new-password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          autoFocus
          value={next}
          onChange={(e) => setNext(e.target.value)}
          className={inputBare}
        />
      </IconField>
      <IconField id="new-password-again" label="Type it again" icon={<Lock className="size-4" />}>
        <input
          id="new-password-again"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          className={inputBare}
        />
      </IconField>
      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-control bg-over-bg px-3 py-2.5 text-small text-over"
        >
          <AlertCircle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy} className="h-11 text-body">
        {busy && (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        )}
        {busy ? "Saving…" : "Save and continue"}
      </Button>
    </form>
  );
}
