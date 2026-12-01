"use client";

import type { FormEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph } from "./icon";

export function ChatDayDivider({ children }: { children: ReactNode }) {
  return <p className="py-2 text-center text-caption font-semibold text-ink-500">{children}</p>;
}

/** One message. Give `time` to the last bubble of a group only. */
export function ChatBubble({
  mine,
  time,
  children,
}: {
  mine?: boolean;
  time?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-4/5 rounded-card px-4 py-2 text-app-body break-words whitespace-pre-wrap",
          mine
            ? "rounded-br-tag bg-accent-fill text-on-accent"
            : "rounded-bl-tag border border-border/60 bg-surface text-ink-900",
        )}
      >
        {children}
      </div>
      {time && <span className="text-caption text-ink-500">{time}</span>}
    </div>
  );
}

/** The message field and its send button, above the tab bar. */
export function ChatComposer({
  value,
  onChange,
  onSend,
  busy,
  label = "Message",
  leading,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy?: boolean;
  label?: string;
  /** An attach or microphone button. */
  leading?: ReactNode;
}) {
  const ready = value.trim().length > 0 && !busy;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) onSend();
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 px-4 py-3">
      {leading}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={`${label}…`}
        className="h-12 min-w-0 flex-1 rounded-full border border-border-strong bg-surface px-4 text-app-body text-ink-900 placeholder:text-ink-500"
      />
      <button
        type="submit"
        aria-label="Send"
        data-tip="Send"
        disabled={!ready}
        className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-full bg-accent-fill text-on-accent active:scale-[0.98] disabled:cursor-default disabled:bg-sunken disabled:text-ink-500"
      >
        <Glyph icon="send" size={22} weight="fill" />
      </button>
    </form>
  );
}
