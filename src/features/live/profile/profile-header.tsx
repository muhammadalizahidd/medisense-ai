"use client";

import { ArrowLeft, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { TabDef } from "@/components/ui/tabs";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("");

/** Who this is, and the few things done for them from anywhere on the page. */
export function ProfileHeader({
  name,
  photo,
  meta,
  back,
  tags,
  actions,
  more,
  call,
}: {
  name: string;
  photo: string | null;
  meta: string;
  back: string;
  tags: ReactNode;
  actions: ReactNode;
  /** Less used actions, folded behind "More". */
  more: ReactNode;
  /** The phone number, first among the actions. */
  call?: ReactNode;
}) {
  return (
    <section
      aria-label={name}
      className="mb-3.5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card border border-border bg-surface p-5"
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo from our own API
        <img src={photo} alt="" className="size-15.5 flex-none rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-15.5 flex-none items-center justify-center rounded-full bg-avatar text-section font-bold text-on-avatar"
        >
          {initials(name)}
        </span>
      )}
      <div className="min-w-0 flex-1 basis-60">
        <Link
          href={back}
          className="inline-flex items-center gap-1 text-caption text-ink-500 hover:text-ink-900"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Patients
        </Link>
        <h1 className="text-h2 font-bold text-ink-900">{name}</h1>
        <p className="text-small text-ink-500">{meta}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{tags}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {call}
        {more && (
          <details className="relative">
            <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3.5 text-small font-semibold text-ink-900 hover:bg-sunken [&::-webkit-details-marker]:hidden">
              <MoreHorizontal className="size-4" aria-hidden="true" />
              More
            </summary>
            <div className="absolute right-0 z-20 mt-1.5 flex w-56 flex-col items-stretch gap-1 rounded-card border border-border bg-raised p-2 shadow-overlay [&_a]:justify-start [&_button]:justify-start">
              {more}
            </div>
          </details>
        )}
        {actions}
      </div>
    </section>
  );
}

/** The page's tabs, in a card of their own with the open one tinted. */
export function ProfileTabs<T extends string>({
  tabs,
  value,
  onChange,
  aside,
}: {
  tabs: readonly TabDef<T>[];
  value: T;
  onChange: (id: T) => void;
  /** A quiet note at the far end of the bar. */
  aside?: ReactNode;
}) {
  function onKey(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length]!;
    onChange(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }
  return (
    <div
      role="tablist"
      aria-label="Patient"
      className="no-scrollbar mb-3.5 flex gap-1 overflow-x-auto rounded-card border border-border bg-surface p-1.5"
    >
      {tabs.map((t, i) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "flex h-10 flex-none cursor-pointer items-center gap-2 rounded-control px-4 text-small font-semibold whitespace-nowrap",
              on ? "bg-accent-tint text-accent" : "text-ink-700 hover:bg-sunken",
            )}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span
                className={cn(
                  "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-caption",
                  t.alert ? "bg-over-bg text-over" : "bg-sunken text-ink-700",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
      {aside && (
        <span className="ml-auto hidden flex-none items-center gap-1.5 self-center pr-3 text-caption font-semibold text-ink-500 lg:flex">
          {aside}
        </span>
      )}
    </div>
  );
}
