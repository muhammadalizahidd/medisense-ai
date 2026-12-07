import { HeartPulse, MapPin, Stethoscope } from "lucide-react";
import { cn } from "@/lib/cn";
import type { VisitMix } from "@/lib/live/visit-mix";

const icons = { Setting: MapPin, Therapy: Stethoscope, "Visit type": HeartPulse } as const;
/** Plain headings: the stored group names stay as they are for the reports that read them. */
const headings: Record<string, string> = {
  Setting: "Where the visits happened",
  Therapy: "Which therapy",
  "Visit type": "What the visit was for",
};
const plainItem = (label: string) => (label === "Not recorded" ? "Not given" : label);

/** The settings, therapies and visit types in a visit report, each with its count. */
export function VisitMixView({ mix, compact = false }: { mix: VisitMix; compact?: boolean }) {
  if (!mix.length) return null;
  return (
    <div className={cn("flex flex-col", compact ? "gap-2.5" : "gap-3")}>
      {mix.map((g) => {
        const Icon = icons[g.label as keyof typeof icons] ?? MapPin;
        const total = g.items.reduce((s, i) => s + i.count, 0);
        return (
          <div key={g.label}>
            <p className="flex items-center gap-1.5 label-caps text-ink-500">
              <Icon className="size-3.5" aria-hidden="true" /> {headings[g.label] ?? g.label}
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {g.items.map((i) => (
                <li
                  key={i.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-2.5 py-0.5 text-caption text-ink-700"
                  title={`${Math.round((i.count / Math.max(1, total)) * 100)}% of visits`}
                >
                  {plainItem(i.label)}
                  <span className="font-semibold text-ink-900 tabular-nums">{i.count}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
