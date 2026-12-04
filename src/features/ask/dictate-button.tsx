"use client";

import { Mic, MicOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { useDictation } from "@/features/case-notes/use-dictation";

/**
 * Speaks into a text box: each phrase heard is added after what is already there, never instead
 * of it. Hidden where the browser has no speech recognition.
 */
export function DictateButton({
  value,
  onChange,
  size = "md",
}: {
  value: string;
  onChange: (value: string) => void;
  size?: "sm" | "md";
}) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const d = useDictation((phrase) => {
    const next = latest.current.trim() ? `${latest.current.trimEnd()} ${phrase}` : phrase;
    latest.current = next;
    onChange(next);
  });
  useEffect(() => {
    if (d.error) toast(d.error, { tone: "error" });
  }, [d.error]);
  if (!d.supported) return null;
  const Icon = d.listening ? MicOff : Mic;
  return (
    <span className={cn("flex flex-none items-center gap-2", size === "sm" && "flex-row-reverse")}>
      <button
        type="button"
        onClick={d.listening ? d.stop : d.start}
        aria-pressed={d.listening}
        className={cn(
          "flex flex-none cursor-pointer items-center gap-1.5 rounded-control border font-semibold transition-colors duration-140 active:scale-[0.98]",
          size === "sm" ? "h-7 px-2.5 text-caption" : "h-10 px-3.5 text-small",
          d.listening
            ? "border-over bg-over-bg text-over"
            : "border-border-strong bg-surface text-ink-700 hover:border-accent-fill hover:text-accent",
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
        {d.listening ? "Stop" : "Dictate"}
      </button>
      {size === "sm" && d.listening && (
        <span role="status" className="max-w-64 truncate text-caption text-ink-500 italic">
          {d.interim ? `${d.interim}…` : "Listening…"}
        </span>
      )}
    </span>
  );
}
