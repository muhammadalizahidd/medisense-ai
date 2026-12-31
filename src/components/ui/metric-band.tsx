import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StageCard } from "./stage-card";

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

/** A page's headline figures as the admin screens' count cards. A flagged figure is amber. */
export function MetricBand({ metrics, label }: { metrics: Metric[]; label: string }) {
  return (
    <section aria-label={label} className="kpi-row">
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
