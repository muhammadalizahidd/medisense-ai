"use client";

import { CircleCheck, TriangleAlert, UserRoundSearch, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { matchesFor, type Match } from "@/lib/admin-flow/referral-duplicates";
import type { Answers } from "@/lib/admin-flow/referral-fields";
import type { FlowState, LiveMatch } from "@/lib/admin-flow/types";

/** A numbered part of a record panel, with its status or actions on the right. */
export function Step({
  n,
  title,
  aside,
  children,
}: {
  n: number;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border p-5 first:border-t-0">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="inline-flex size-7 flex-none items-center justify-center rounded-full bg-select text-small font-bold text-on-select">
          {n}
        </span>
        <h2 className="flex-1 text-section font-semibold text-ink-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** One answer from a few, as pills; a chosen one is outlined green. */
export function Pills({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: string; label: string }[];
  /** One id, or several when more than one may be chosen. */
  value: string | string[];
  onChange: (id: string) => void;
}) {
  const many = Array.isArray(value);
  return (
    <div role={many ? "group" : "radiogroup"} aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = many ? value.includes(o.id) : value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role={many ? undefined : "radio"}
            aria-checked={many ? undefined : on}
            aria-pressed={many ? on : undefined}
            onClick={() => onChange(o.id)}
            className={cn(
              "h-9 cursor-pointer rounded-full border px-3.5 text-small font-semibold transition-colors duration-(--duration-fast)",
              on
                ? "border-accent-fill bg-accent-tint text-accent"
                : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** What happens next, as small tiles in a row. */
export function After({ items }: { items: { icon: LucideIcon; text: ReactNode }[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(({ icon: Icon, text }, i) => (
        <li key={i} className="flex gap-2.5 rounded-control bg-sunken p-3 text-small text-ink-700">
          <Icon className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Who the person being typed in might already be. Patient records are looked up as you type. */
export function useMatches(s: FlowState, a: Answers, more: { phone?: string } = {}): Match[] {
  const [live, setLive] = useState<LiveMatch[]>([]);
  const phone = a.contactPhone || (more.phone ?? "");
  const { first, last, dob, medicare, contactEmail } = a;
  useEffect(() => {
    let current = true;
    const wait = setTimeout(() => {
      if (!(first && last) && phone.replace(/\D/g, "").length < 9) return setLive([]);
      api<{ matches: LiveMatch[] }>("/api/care/intake/matches", {
        method: "POST",
        body: { first, last, dob, phone, email: contactEmail },
      })
        .then((r) => current && setLive(r.matches))
        // The check runs again on the server when the referral is saved.
        .catch(() => undefined);
    }, 400);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [first, last, dob, phone, contactEmail]);
  return useMemo(
    () =>
      matchesFor(s, {
        id: "",
        first,
        last,
        dob,
        medicare,
        bookingContact: { phone },
        liveMatches: live,
      }),
    [s, first, last, dob, medicare, phone, live],
  );
}

const matchKind = (m: Match) =>
  m.kind === "referral" ? `open referral ${m.id}` : "patient on record";

/** The result of the duplicate check, before the referral is saved. */
export function MatchNote({ matches, ready }: { matches: Match[]; ready: boolean }) {
  const strong = matches.filter((m) => m.strong);
  const weak = matches.filter((m) => !m.strong);
  if (!ready)
    return (
      <p className="flex items-center gap-2 rounded-control bg-sunken px-3.5 py-2.5 text-small text-ink-700">
        <UserRoundSearch className="size-4 flex-none" aria-hidden="true" />
        The duplicate check runs once there is a name.
      </p>
    );
  if (!strong.length && !weak.length)
    return (
      <p
        role="status"
        className="flex items-center gap-2 rounded-control bg-healthy-bg px-3.5 py-2.5 text-small font-semibold text-healthy"
      >
        <CircleCheck className="size-4 flex-none" aria-hidden="true" />
        New person · no match
      </p>
    );
  return (
    <div
      role="status"
      className={cn(
        "flex gap-2.5 rounded-control px-3.5 py-2.5 text-small",
        strong.length ? "bg-over-bg" : "bg-watch-bg",
      )}
    >
      <TriangleAlert
        className={cn("mt-0.5 size-4 flex-none", strong.length ? "text-over" : "text-watch")}
        aria-hidden="true"
      />
      <div className="text-ink-900">
        <p className={cn("font-semibold", strong.length ? "text-over" : "text-watch")}>
          {strong.length ? "Possible duplicate" : "Weak match, probably someone else"}
        </p>
        {(strong.length ? strong : weak).slice(0, 3).map((m) => (
          <p key={`${m.kind}:${m.id}`}>
            {m.name} · {matchKind(m)} · same {m.why.join(", ")}
          </p>
        ))}
        {strong.length > 0 && (
          <p className="text-ink-700">You compare them side by side after saving.</p>
        )}
      </div>
    </div>
  );
}
