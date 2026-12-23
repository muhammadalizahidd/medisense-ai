"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/cn";
import { searchFlow, type Opens } from "@/lib/admin-flow/dashboard";
import type { FlowState } from "@/lib/admin-flow/types";

/** Finds a patient, referral or therapist by name and opens it. */
export function HeaderSearch({ state, opens }: { state: FlowState; opens: Opens }) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const found = searchFlow(state, text, opens);
  const show = open && text.trim().length >= 2;
  return (
    <div
      className="relative w-full sm:w-72"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <SearchField
        label="Search patients, referrals and therapists"
        placeholder="Search"
        className="h-11 w-full"
        role="combobox"
        aria-expanded={show}
        aria-controls={id}
        aria-activedescendant={show && found[at] ? `${id}-${at}` : undefined}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const by = e.key === "ArrowDown" ? 1 : -1;
            if (found.length) setAt((i) => (i + by + found.length) % found.length);
          } else if (e.key === "Enter" && found[at]) router.push(found[at].href);
        }}
      />
      {show && (
        <ul
          id={id}
          role="listbox"
          aria-label="Results"
          className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-card border border-border bg-raised p-1.5 shadow-overlay"
        >
          {found.length === 0 && (
            <li className="px-3 py-2.5 text-small text-ink-500">
              Nothing matches “{text.trim()}”.
            </li>
          )}
          {found.map((x, i) => (
            <li key={x.id} id={`${id}-${i}`} role="option" aria-selected={i === at}>
              <Link
                href={x.href}
                tabIndex={-1}
                onMouseEnter={() => setAt(i)}
                className={cn(
                  "block rounded-control px-3 py-2 hover:no-underline",
                  i === at && "bg-accent-tint",
                )}
              >
                <b className="block text-small text-ink-900">{x.label}</b>
                <span className="block text-caption text-ink-500">{x.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
