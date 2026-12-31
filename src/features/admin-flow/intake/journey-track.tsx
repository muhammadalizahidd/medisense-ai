import { ArrowRight, Check, X } from "lucide-react";
import { JOURNEY, type Journey } from "@/lib/admin-flow/journey";
import { cn } from "@/lib/cn";

/** Received, Checked, Approved, Matched: where this person is, and what happens next. */
export function JourneyTrack({ at, stopped, next }: Journey) {
  return (
    <section
      aria-label="Progress"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-border bg-surface px-5 py-3.5"
    >
      <ol className="flex min-w-0 flex-1 basis-md items-center gap-2">
        {JOURNEY.map((step, i) => {
          const done = i < at;
          const here = i === at;
          const no = here && stopped;
          return (
            <li
              key={step}
              aria-current={here ? "step" : undefined}
              className="flex items-center gap-2 not-last:flex-1"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex size-7 flex-none items-center justify-center rounded-full text-caption font-semibold",
                  no
                    ? "bg-over-bg text-over"
                    : done
                      ? "bg-healthy-bg text-healthy"
                      : here
                        ? "bg-accent-fill text-on-accent"
                        : "bg-sunken text-ink-500",
                )}
              >
                {no ? <X className="size-4" /> : done ? <Check className="size-4" /> : i + 1}
              </span>
              <span
                className={cn(
                  "text-small whitespace-nowrap max-sm:sr-only",
                  here ? "font-semibold text-ink-900" : done ? "text-ink-700" : "text-ink-500",
                )}
              >
                {no ? "Declined" : step}
                {done && <span className="sr-only">, done</span>}
              </span>
              {i < JOURNEY.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn("h-0.5 min-w-3 flex-1", done ? "bg-healthy-dot" : "bg-border")}
                />
              )}
            </li>
          );
        })}
      </ol>
      <p className="flex items-center gap-2 text-small font-semibold text-ink-900">
        {at < JOURNEY.length && !stopped && (
          <ArrowRight className="size-4 flex-none text-accent" aria-hidden="true" />
        )}
        {next}
      </p>
    </section>
  );
}
