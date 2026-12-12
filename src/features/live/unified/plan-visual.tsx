import { CheckCircle2, ListChecks } from "lucide-react";
import { cn } from "@/lib/cn";
import { planDay } from "./plan-bits";

/** The planned sessions as a line of dots, with the review at the end. */
export function SessionLine({
  dates,
  booked,
  review,
}: {
  dates: string[];
  booked: number;
  review: string;
}) {
  return (
    <ol aria-label="Planned sessions" className="flex flex-wrap gap-2">
      {dates.map((d, i) => {
        const done = i < booked;
        return (
          <li
            key={d}
            className={cn(
              "flex min-w-24 flex-col rounded-control border px-3 py-2",
              done ? "border-accent bg-accent-tint" : "border-border bg-surface",
            )}
          >
            <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-500">
              {done ? (
                <CheckCircle2 className="size-3.5 text-accent" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-border-strong"
                />
              )}
              Session {i + 1}
            </span>
            <span className="text-small font-semibold text-ink-900 tabular-nums">{planDay(d)}</span>
            <span className="text-caption text-ink-500">{done ? "Booked" : "Planned"}</span>
          </li>
        );
      })}
      {review && (
        <li className="flex min-w-24 flex-col rounded-control border border-dashed border-border-strong px-3 py-2">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-500">
            <ListChecks className="size-3.5" aria-hidden="true" /> Review
          </span>
          <span className="text-small font-semibold text-ink-900 tabular-nums">
            {planDay(review)}
          </span>
          <span className="text-caption text-ink-500">Progress check</span>
        </li>
      )}
    </ol>
  );
}
