import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { cardSurface } from "./styles";

/** Labels and their values, one fact to a row. */
export function AppFacts({ rows, className }: { rows: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-border", cardSurface, className)}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2">
          <dt className="text-body text-ink-500">{label}</dt>
          <dd className="min-w-0 text-right text-body font-medium break-words text-ink-900">
            {value || "Not recorded"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
