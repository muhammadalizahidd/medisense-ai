"use client";

import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  familyRelationships,
  type AcceptedLogin,
  type LoginAsk,
  type LoginChoice,
} from "@/lib/live/family-rules";

export type PortalAccess = {
  email: string;
  account: LoginChoice | null;
  /** The email the account choice was made about. */
  accountEmail: string;
  relationship: string;
  adultConsent: boolean;
};

/** Which sign-in the new patient gets. The question about an account shows only when one exists. */
export function PortalAccessFields({
  name,
  value,
  ask,
  bare,
  email,
  managed,
  requested,
  onChange,
}: {
  name: string;
  value: PortalAccess;
  ask: LoginAsk | null;
  /** Inside a section that already has the title. */
  bare?: boolean;
  /** Typed earlier on the same form, so it isn't asked for twice. */
  email?: string;
  /** Joins the family of a patient whose account looks after them. */
  managed?: boolean;
  /** Sent from somebody's account, so whose patient this is has already been said. */
  requested?: { origin: "self" | "family"; by: string; email: string; adult: boolean };
  onChange: (patch: Partial<PortalAccess>) => void;
}) {
  if (requested)
    return (
      <div className={bare ? undefined : "border-t border-dashed border-border-strong pt-4"}>
        {!bare && <p className="label-caps text-ink-700">Patient portal</p>}
        {requested.origin === "self" ? (
          <p className="mt-2 text-small text-ink-900">
            {name} already has an account and signs in as they do now, with {requested.email}.
          </p>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-small text-ink-900">
              {requested.by} manages {name}&apos;s care from their own account.
            </p>
            <label className="block text-caption font-semibold text-ink-700">
              {requested.by} is {name}&apos;s
              <Select
                className="mt-1"
                value={value.relationship}
                onChange={(e) => onChange({ relationship: e.target.value })}
              >
                {familyRelationships.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-caption font-semibold text-ink-700">
              {name}&apos;s own sign-in email (optional)
              <input
                type="email"
                value={value.email}
                onChange={(e) => onChange({ email: e.target.value })}
                className={cn(inputClass, "mt-1")}
              />
            </label>
            <p className="text-caption text-ink-500">
              {value.email.trim()
                ? "Accepting creates a temporary password for you to pass on."
                : `Without one, ${requested.by} manages everything and no sign-in is made.`}
            </p>
            {requested.adult && (
              <AdultConsent
                name={name}
                manager={requested.by}
                checked={value.adultConsent}
                onChange={(adultConsent) => onChange({ adultConsent })}
              />
            )}
          </div>
        )}
      </div>
    );
  return (
    <div className={bare ? undefined : "border-t border-dashed border-border-strong pt-4"}>
      {!bare && <p className="label-caps text-ink-700">Patient portal</p>}
      {managed ? (
        <p className="text-small text-ink-700">
          The main patient&apos;s account manages {name}&apos;s care, so no sign-in is made.
        </p>
      ) : email !== undefined ? (
        <p className="text-small text-ink-900">
          {email.trim() ? (
            <>
              {name} signs in with <b>{email.trim()}</b>.
            </>
          ) : (
            "Add their email in the Patient step. They sign in with it."
          )}
        </p>
      ) : (
        <label className="mt-2 block text-caption font-semibold text-ink-700">
          Sign-in email
          <input
            type="email"
            value={value.email}
            onChange={(e) => onChange({ email: e.target.value })}
            className={cn(inputClass, "mt-1")}
          />
        </label>
      )}
      {!ask && !managed && (
        <p className="mt-1.5 text-caption text-ink-500">
          Accepting creates a temporary password for you to pass on.
        </p>
      )}
      {ask && (
        <div role="alert" className="mt-3 rounded-card border border-watch-dot bg-watch-bg p-4">
          <p className="text-small font-semibold text-ink-900">
            {managed
              ? `Who is ${ask.name} to ${name}?`
              : `${ask.email} already belongs to ${ask.name}`}
          </p>
          <p className="mt-1 text-small text-ink-700">
            {managed
              ? "Nothing is saved yet. Say how they are related, then add them."
              : `Nothing is saved yet. Choose who ${name} is to this account, or ${
                  email === undefined
                    ? "type another email above"
                    : "change the email in the Patient step"
                }.`}
          </p>
          {!managed && (
            <div
              role="radiogroup"
              aria-label="Whose email is this"
              className="mt-3 flex flex-wrap gap-2"
            >
              {ask.choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={value.account === c}
                  onClick={() => onChange({ account: c })}
                  className={cn(
                    "inline-flex min-h-10 cursor-pointer items-center rounded-control border px-4 py-2 text-left text-small font-semibold transition-colors",
                    value.account === c
                      ? "border-select bg-select text-on-select"
                      : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                  )}
                >
                  {c === "family"
                    ? `Add ${name} as family of ${ask.name}`
                    : `${name} is ${ask.name}: connect the account`}
                </button>
              ))}
            </div>
          )}
          {value.account === "connect" && (
            <p className="mt-3 text-caption text-ink-700">
              Accounts are made on the website and the email isn&apos;t checked. Confirm with {name}{" "}
              by phone that this one is theirs.
            </p>
          )}
          {value.account === "family" && (
            <div className="mt-3 space-y-3">
              <label className="block text-caption font-semibold text-ink-700">
                {ask.name} is {name}&apos;s
                <Select
                  className="mt-1"
                  value={value.relationship}
                  onChange={(e) => onChange({ relationship: e.target.value })}
                >
                  <option value="">Choose a relationship</option>
                  {familyRelationships.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
              </label>
              {ask.adult && (
                <AdultConsent
                  name={name}
                  manager={ask.name}
                  checked={value.adultConsent}
                  onChange={(adultConsent) => onChange({ adultConsent })}
                />
              )}
              <p className="text-caption text-ink-700">
                {name} gets no sign-in of their own. {ask.name} manages everything from their
                portal.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AdultConsent({
  name,
  manager,
  checked,
  onChange,
}: {
  name: string;
  manager: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-control border border-border-strong bg-surface p-3 text-small text-ink-900">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-accent-fill"
      />
      <span>
        {name} agrees that {manager} can see their visits, documents and payments.
      </span>
    </label>
  );
}

/** Shown once, straight after accepting: what to pass on so the patient can sign in. */
export function LoginDetails({
  login,
  title,
  onClose,
}: {
  login: AcceptedLogin;
  title?: string;
  onClose: () => void;
}) {
  const rows =
    login.kind === "own"
      ? [
          { label: "Sign-in email", value: login.email },
          { label: "Temporary password", value: login.temporaryPassword },
        ]
      : [];
  return (
    <Dialog
      title={title ?? `${login.name} is now a patient`}
      description={
        login.kind === "own"
          ? `Give them these details yourself. The password is shown once and they change it when they first sign in. Then record it as passed on in their record.${login.by ? ` ${login.by} manages their care too.` : ""}`
          : login.kind === "managed"
            ? `Managed by ${login.by}. No sign-in is needed.`
            : login.kind === "connected"
              ? `They sign in as they do now, with ${login.email}.`
              : "The services were added to the record they already have. Their sign-in hasn't changed."
      }
      size="sm"
      onRequestClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          <Check className="size-4" aria-hidden="true" />
          {login.kind === "own" ? "I have the details" : "Done"}
        </Button>
      }
    >
      {rows.length > 0 && (
        <dl className="divide-y divide-border rounded-card border border-border bg-surface">
          {rows.map((x) => (
            <div key={x.label} className="flex items-center gap-3 px-4 py-3">
              <dt className="w-40 text-small text-ink-500">{x.label}</dt>
              <dd className="min-w-0 flex-1 font-mono text-body break-all text-ink-900">
                {x.value}
              </dd>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Copy ${x.label.toLowerCase()}`}
                onClick={() =>
                  void navigator.clipboard
                    .writeText(x.value)
                    .then(() => toast("Copied"))
                    .catch(() => toast("Couldn't copy", { tone: "error" }))
                }
              >
                <Copy className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </dl>
      )}
    </Dialog>
  );
}
