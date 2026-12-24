"use client";

import { CircleCheck, Eye, EyeOff } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { AppCard } from "@/features/mobile/ui";
import { api, useResource } from "@/lib/live/client";
import { slotLabel } from "@/lib/live/time";
import type { AppointmentDto, ClientHomeDto } from "@/lib/live/types";
import { Stars } from "./bits";
import { PASSWORD_MIN } from "@/lib/live/password";

/** The patient rates a completed visit and can add a comment. It can be done once per visit. */
export function RateVisitPanel({
  visit,
  onClose,
  onDone,
}: {
  visit: AppointmentDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/visits/${visit.id}/feedback`, { body: { rating, comment } });
      setSent(true);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your feedback.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <p
          role="status"
          className="rounded-control bg-healthy-bg px-3 py-2 text-small text-healthy"
        >
          Thank you. {visit.therapistName.split(" ")[0]} and the care team can see your feedback.
        </p>
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-small text-ink-700">
        {visit.discipline} with {visit.therapistName}, {slotLabel(visit.start)}
      </p>
      {visit.note && (
        <p className="rounded-control bg-canvas px-3 py-2 text-small">{visit.note.forPatient}</p>
      )}
      <div className="flex flex-col items-center gap-1">
        <Stars value={rating} onChange={setRating} size="lg" />
        <span className="text-caption text-ink-500">
          {rating ? `${rating} out of 5` : "Tap a star"}
        </span>
      </div>
      <Field label="Anything you'd like to add?" hint="Optional.">
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
          maxLength={600}
          className={`${inputClass} h-auto py-2`}
        />
      </Field>
      {error && (
        <p role="alert" className="text-small text-over">
          {error}
        </p>
      )}
      <Button variant="primary" disabled={!rating || busy} onClick={send}>
        {busy ? "Sending…" : "Send feedback"}
      </Button>
    </div>
  );
}

/** The patient keeps their phone number and emergency contact current. */
export function PatientDetailsCard({
  home,
  onSaved,
}: {
  home: ClientHomeDto;
  onSaved: () => void;
}) {
  const [phone, setPhone] = useState(home.phone ?? "");
  const [name, setName] = useState(home.emergencyContact?.name ?? "");
  const [relationship, setRelationship] = useState(home.emergencyContact?.relationship ?? "");
  const [contactPhone, setContactPhone] = useState(home.emergencyContact?.phone ?? "");
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });
  const anyContact = name || relationship || contactPhone;

  async function save(event: FormEvent) {
    event.preventDefault();
    setState({ busy: true, error: null, done: false });
    try {
      await api("/api/care/me", {
        method: "PUT",
        body: {
          phone: phone.trim() || null,
          emergencyContact: anyContact ? { name, relationship, phone: contactPhone } : null,
        },
      });
      setState({ busy: false, error: null, done: true });
      onSaved();
    } catch (e) {
      setState({
        busy: false,
        error: e instanceof Error ? e.message : "Couldn't save your details.",
        done: false,
      });
    }
  }

  return (
    <AppCard title="Your details">
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field label="Your phone">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </Field>
        <p className="text-caption font-semibold text-ink-700">Emergency contact</p>
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Relationship" hint="For example mother, partner or carer.">
          <input
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Their phone">
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className={inputClass}
          />
        </Field>
        {state.error && (
          <p role="alert" className="text-small text-over">
            {state.error}
          </p>
        )}
        {state.done && (
          <p role="status" className="text-small text-healthy">
            Saved. Your care team can see these details.
          </p>
        )}
        <Button type="submit" variant="primary" disabled={state.busy}>
          {state.busy ? "Saving…" : "Save details"}
        </Button>
      </form>
    </AppCard>
  );
}

/** Whether the signed-in patient has a password yet, and the email they sign in with. */
export function usePatientSignIn() {
  return useResource<{ email: string; hasPassword: boolean }>("/api/me/sign-in");
}

/**
 * Set, change or reset a password so the patient can sign in with email and password instead of a
 * code every time. A fresh code emailed to them confirms it's really them. Used on the phone app's
 * Me page and the web portal's Account and security page.
 */
export function PasswordForm({
  onSaved,
  onDone,
}: {
  onSaved?: () => void;
  /** Closes whatever holds the form (the portal's modal) from the success screen. */
  onDone?: () => void;
}) {
  const { data, reload } = usePatientSignIn();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState("");
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState<{ note: string; demo: string | null } | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });
  // The sign-in check is cached for a moment, so a fresh save counts before it shows.
  const [saved, setSaved] = useState(false);
  const hasPassword = Boolean(data?.hasPassword) || saved;
  // Knowing the current password is proof enough, and works before email is connected.
  const byPassword = hasPassword && !forgot;

  const typed = (set: (value: string) => void) => (value: string) => {
    set(value);
    setState((st) => (st.error || st.done ? { ...st, error: null, done: false } : st));
  };

  async function sendCode() {
    if (!data?.email) return;
    setState({ busy: true, error: null, done: false });
    try {
      const r = await api<{ demoCode?: string }>("/api/auth/otp/request", {
        body: { email: data.email },
      });
      setSent({
        note: `We sent a 6-digit code to ${data.email}. It works for 1 minute.`,
        demo: r.demoCode ?? null,
      });
      setState({ busy: false, error: null, done: false });
    } catch (e) {
      setState({
        busy: false,
        error: e instanceof Error ? e.message : "Couldn't send a code. Try again.",
        done: false,
      });
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN)
      return setState({
        busy: false,
        error: `Use at least ${PASSWORD_MIN} characters for the password.`,
        done: false,
      });
    if (password !== again)
      return setState({ busy: false, error: "The two passwords don't match.", done: false });
    if (byPassword && !current)
      return setState({ busy: false, error: "Enter your current password.", done: false });
    if (!byPassword && !/^\d{6}$/.test(code))
      return setState({
        busy: false,
        error: "Enter the 6-digit code from the email.",
        done: false,
      });
    setState({ busy: true, error: null, done: false });
    try {
      if (byPassword) await api("/api/me/password", { body: { current, next: password } });
      else await api("/api/me/sign-in", { body: { password, code } });
      setCurrent("");
      setPassword("");
      setAgain("");
      setCode("");
      setSent(null);
      setSaved(true);
      setState({ busy: false, error: null, done: true });
      toast("Password saved", { tone: "success" });
      reload();
      onSaved?.();
    } catch (e) {
      setState({
        busy: false,
        error: e instanceof Error ? e.message : "Couldn't save your password.",
        done: false,
      });
    }
  }

  // After saving, the whole panel becomes a clear confirmation instead of a line under the form.
  if (state.done)
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-healthy-bg text-healthy ring-8 ring-healthy-bg/50">
          <CircleCheck className="size-8" strokeWidth={2} aria-hidden="true" />
        </span>
        <p className="text-h2 font-bold text-ink-900">Password saved</p>
        <p className="max-w-sm text-small text-ink-700">
          Next time, sign in with <strong>{data?.email ?? "your email"}</strong> and your new
          password. A code sent to your email still works if you forget it.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {onDone && (
            <Button variant="primary" onClick={onDone}>
              Done
            </Button>
          )}
          <Button onClick={() => setState({ busy: false, error: null, done: false })}>
            Change it again
          </Button>
        </div>
      </div>
    );

  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <p className="text-small text-ink-700">
        {hasPassword
          ? `You sign in with ${data?.email ?? "your email"} and your password, or with a code sent to your email. Change or reset your password here.`
          : `Right now you sign in with a code sent to ${data?.email ?? "your email"}. Set a password to sign in with your email and password instead.`}
      </p>
      {byPassword && (
        <Field label="Current password">
          <PasswordInput value={current} onChange={typed(setCurrent)} />
        </Field>
      )}
      <Field
        label={hasPassword ? "New password" : "Password"}
        hint={`At least ${PASSWORD_MIN} characters.`}
      >
        <PasswordInput value={password} onChange={typed(setPassword)} />
      </Field>
      <Field label="Password again">
        <PasswordInput value={again} onChange={typed(setAgain)} />
      </Field>
      {hasPassword && (
        <button
          type="button"
          onClick={() => setForgot(!forgot)}
          className="cursor-pointer self-start text-small font-semibold text-accent"
        >
          {forgot ? "Use my current password" : "I don't remember my current password"}
        </button>
      )}
      {!byPassword && (
        <Field
          label="Code from your email"
          hint={sent ? sent.note : "To confirm it's you, we email you a 6-digit code."}
        >
          <span className="flex gap-2">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => typed(setCode)(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={cn(inputClass, "min-w-0 flex-1 font-mono tracking-[0.3em]")}
            />
            <Button type="button" onClick={() => void sendCode()} disabled={state.busy || !data}>
              {sent ? "Send again" : "Email me a code"}
            </Button>
          </span>
        </Field>
      )}
      {sent?.demo && (
        <p className="text-caption text-ink-500">
          Demo account: your code is{" "}
          <strong className="font-mono tracking-widest">{sent.demo}</strong>
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-small text-over">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={state.busy || !data}>
        {state.busy ? "Saving…" : hasPassword ? "Change password" : "Set password"}
      </Button>
    </form>
  );
}

/** The phone app's Me page: the password card. */
export function PatientSignInCard() {
  const { data } = usePatientSignIn();
  return (
    <AppCard title={data?.hasPassword ? "Password" : "Set a password"}>
      <PasswordForm />
    </AppCard>
  );
}

/** A password field with a show/hide button inside it. */
function PasswordInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative flex">
      <input
        type={show ? "text" : "password"}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputClass, "w-full pr-11")}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-r-control text-ink-500 hover:text-ink-900"
      >
        {show ? (
          <EyeOff className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
      </button>
    </span>
  );
}
