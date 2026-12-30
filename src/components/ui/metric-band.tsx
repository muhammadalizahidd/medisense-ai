import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StageCard } from "./stage-card";
import { cn } from "@/lib/cn";

export type Metric = {
  label: ReactNode;
  value: ReactNode;
  caption?: ReactNode;
  tone?: "over" | "watch" | "monitor";
  flagged?: boolean;
  /** Chosen from the label when not given. */
  icon?: LucideIcon;
  /** Makes the figure a filter for the list below it. */
  onSelect?: () => void;
  selected?: boolean;
};

const columns = {
  5: "grid-cols-2 lg:grid-cols-5",
  6: "grid-cols-2 md:grid-cols-3 xl:grid-cols-6",
  8: "grid-cols-2 lg:grid-cols-4",
};

/** A page's headline figures as the admin screens' count cards. A flagged figure is amber. */
export function MetricBand({ metrics, label }: { metrics: Metric[]; label: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "grid gap-3",
        columns[metrics.length as keyof typeof columns] ?? "grid-cols-2 lg:grid-cols-4",
      )}
    >
      {metrics.map((m, i) => (
        <StageCard
          key={i}
          icon={m.icon}
          label={m.label}
          value={m.value}
          sub={m.caption}
          tone={m.tone === "over" ? "over" : m.tone || m.flagged ? "watch" : "neutral"}
          active={m.selected}
          onClick={m.onSelect}
        />
      ))}
    </section>
  );
}
