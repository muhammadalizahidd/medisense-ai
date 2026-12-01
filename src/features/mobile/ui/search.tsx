"use client";

import { Glyph } from "./icon";
import { cardSurface } from "./styles";
import { cn } from "@/lib/cn";

/** The rounded search field above a long list. */
export function AppSearchField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Said to screen readers and shown as the placeholder, for example "Search patients". */
  label: string;
}) {
  return (
    <div
      className={cn(
        "flex h-12 items-center gap-2 rounded-full! pr-1 pl-4 focus-within:outline-2 focus-within:outline-accent",
        cardSurface,
      )}
    >
      <Glyph icon="search" size={20} className="text-ink-500" />
      <input
        type="text"
        inputMode="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={label}
        className="min-w-0 flex-1 bg-transparent text-app-body text-ink-900 outline-none placeholder:text-ink-500"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          data-tip="Clear search"
          onClick={() => onChange("")}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink-500"
        >
          <Glyph icon="close" size={18} />
        </button>
      )}
    </div>
  );
}
