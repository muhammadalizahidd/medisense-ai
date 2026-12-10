"use client";

import { MedisenseMark } from "@/components/ui/brand";
import { CalendarDays, ChartNoAxesCombined, MapPin, UsersRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { jakarta } from "@/app/fonts";
import { sessionChanged } from "@/lib/live/client";
import { homeFor } from "@/lib/live/routes";
import type { DemoAccount, SessionUser } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import {
  SignInBackdrop,
  SignInBackWave,
  SignInCorner,
  SignInFrontWave,
  SignInLogo,
  SignInMap,
  SignInPhoto,
  SignInPlus,
} from "./sign-in-art";
import { SignInForm } from "./sign-in-form";
import "./sign-in.css";

const features = [
  { icon: CalendarDays, title: "Manage Visits", text: "Bookings, schedules and care plans" },
  { icon: UsersRound, title: "Collaborate", text: "Care teams and multi-disciplinary support" },
  {
    icon: ChartNoAxesCombined,
    title: "Track Progress",
    text: "Goals, notes and measurable outcomes",
  },
];

/** Staff-only destinations: the therapist app and the staff portals never offer the MRN option. */
const STAFF_AREAS = ["/mobile/therapist", "/mobile/staff", "/therapist", "/care", "/admin"];

/**
 * One sign-in for everyone: admins and therapists with their work email, patients with the
 * MRN (medical record number) their care team gave them.
 */
/**
 * Opens the workspace with a full page load. A soft navigation can reuse pages the router kept
 * from before signing in (or from the last account), which sent people back to this screen with
 * the button stuck on "Signing in…" after a few sign-ins and sign-outs.
 */
function enter(href: string) {
  window.location.replace(href);
}

export function SignInScreen({
  next,
  offline,
  testAccounts,
  oneClick = false,
  pendingUser = null,
  current = null,
}: {
  next: string | null;
  offline: boolean;
  /** Already signed in with a temporary password: only the "choose your password" step shows. */
  pendingUser?: SessionUser | null;
  testAccounts: DemoAccount[] | null;
  /** Local development: a demo account signs in with one click (no password in the browser). */
  oneClick?: boolean;
  /** Already signed in (a patient who opened the website): a way back to where they belong. */
  current?: { name: string; home: string } | null;
}) {
  const [prefill, setPrefill] = useState<{ email: string; key: number } | null>(null);
  // Set once a temporary password is accepted, so the heading matches the "choose" step.
  const [choosing, setChoosing] = useState<SessionUser | null>(pendingUser);
  const [quick, setQuick] = useState(false);
  const [who, setWho] = useState<"staff" | "patient">("staff");
  const staffArea = Boolean(
    next &&
    STAFF_AREAS.some((p) => next === p || next.startsWith(`${p}/`) || next.startsWith(`${p}?`)),
  );

  useEffect(() => {
    if (!quick) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuick(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quick]);

  async function pick(account: DemoAccount) {
    setPrefill((p) => ({ email: account.id, key: (p?.key ?? 0) + 1 }));
    if (!oneClick) return setQuick(false);
    const res = await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: account.id }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      user?: { role: Parameters<typeof homeFor>[0]; staffRoles?: string[] };
    };
    if (res.ok && body.user) {
      sessionChanged();
      enter(next ?? homeFor(body.user.role, body.user.staffRoles));
    }
  }

  return (
    <main data-signin className={cn(jakarta.variable, "si-page")}>
      <div className="si-stage">
        <SignInBackdrop className="si-backdrop" />
        <SignInLogo className="si-logo" />
        <section aria-label="About Medisense" className="si-intro">
          <p className="si-tag">Allied Health Platform</p>
          <h2 className="si-headline">
            <span>Allied health care</span>
            <span>
              that puts <em>people first.</em>
            </span>
          </h2>
          <p className="si-lead">
            A connected platform for clinicians, patients and care teams to manage care, visits and
            outcomes.
          </p>
          <ul className="si-features">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="si-tile">
                  <Icon strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <SignInPlus className="si-plus" />
        <SignInBackWave className="si-backWave" />
        <SignInPhoto className="si-photo" />
        <SignInFrontWave className="si-frontWave" />
        <SignInMap className="si-map" />
        <p className="si-place">
          <MapPin aria-hidden="true" />
          <span>
            Proudly supporting allied health
            <br />
            across Australia
          </span>
        </p>

        <section aria-label="Sign in" className="si-card">
          <SignInCorner className="si-corner" />
          <h1 className="si-title">{choosing ? "Choose your password" : "Welcome to Medisense"}</h1>
          <p className="si-subtitle">
            {choosing
              ? `Welcome, ${choosing.name.split(" ")[0]}. Replace your temporary password to continue.`
              : "Sign in to access your workspace"}
          </p>
          <span aria-hidden="true" className="si-rule" />
          <div className="si-body">
            {current && !choosing && (
              <p role="status" className="si-notice">
                Signed in as {current.name}.{" "}
                <a href={current.home} className="font-bold underline underline-offset-2">
                  {current.home.startsWith("/patient/") ||
                  current.home.startsWith("/mobile/patient")
                    ? "Open your patient portal"
                    : "Continue"}
                </a>{" "}
                or sign in with another account below.
              </p>
            )}
            {offline && (
              <p role="status" className="si-notice">
                Sign-in is unavailable because the database can&apos;t be reached. Try again
                shortly.
              </p>
            )}
            <SignInForm
              key={prefill?.key ?? 0}
              variant="welcome"
              initialEmail={prefill?.email}
              staffOnly={staffArea}
              initialWho={who}
              onWhoChange={setWho}
              pendingUser={pendingUser}
              onChoosePassword={setChoosing}
              onSignedIn={(user) => enter(next ?? homeFor(user.role, user.staffRoles))}
            />
          </div>
          {testAccounts && !choosing && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setQuick(true)}
              className="si-quick"
            >
              Quick sign-in
            </button>
          )}
          {quick && testAccounts && !choosing && (
            <div role="dialog" aria-label="Quick sign-in" className="si-panel">
              <div className="si-panelHead">
                <h2 className="si-title">Quick sign-in</h2>
                <button
                  type="button"
                  autoFocus
                  aria-label="Close quick sign-in"
                  onClick={() => setQuick(false)}
                  className="si-close"
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <p className="si-hint">
                {oneClick
                  ? "Medisense portal accounts, set up for quick access. Choose one to sign in straight away."
                  : "Medisense portal accounts, set up for quick access. Choose one to fill in its email, then enter the password your Medisense admin gave you."}
              </p>
              <ul className="si-accounts">
                {testAccounts
                  .filter((a) => (a.role === "Patient") === (!staffArea && who === "patient"))
                  .map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        aria-pressed={prefill?.email === a.id}
                        onClick={() => void pick(a)}
                        className="si-account"
                      >
                        <strong>{a.name}</strong>
                        <small>{a.role}</small>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <MedisenseMark className="h-10" />
      <span>
        <span className={cn("block type-display text-h2 leading-6", light && "text-surface")}>
          Medisense
        </span>
        <span className={cn("block text-caption", light ? "text-surface/75" : "text-ink-500")}>
          Allied health, at home
        </span>
      </span>
    </div>
  );
}
