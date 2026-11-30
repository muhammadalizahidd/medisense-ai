import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph, type IconRef } from "./icon";
import { cardSurface } from "./styles";

export type FeatureAction = {
  label: string;
  icon: IconRef;
  onClick: () => void;
  alert?: boolean;
  count?: number;
};

/** The one thing worth opening: a tile and title, with up to two quick actions under it. */
export function AppFeatureCard({
  leading,
  title,
  subtitle,
  onClick,
  actions,
  className,
}: {
  leading: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  actions?: FeatureAction[];
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("overflow-hidden", cardSurface, className)}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full cursor-pointer items-center gap-3 p-4 text-left hover:bg-sunken"
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="block type-app-row text-ink-900">{title}</span>
          <span className="block text-body text-ink-700">{subtitle}</span>
        </span>
        <Glyph icon="next" size={18} weight="bold" className="text-ink-400" />
      </button>
      {actions && actions.length > 0 && (
        <div className="mx-4 grid auto-cols-fr grid-flow-col divide-x divide-border border-t border-border">
          {actions.map(({ label, icon, onClick: run, alert, count }) => (
            <button
              key={label}
              type="button"
              onClick={run}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-center gap-2 text-small font-semibold",
                alert ? "text-over" : "text-ink-900",
              )}
            >
              <Glyph icon={icon} size={18} className={alert ? undefined : "text-accent"} />
              {label}
              {count ? (
                <span className="rounded-full bg-over-bg px-1.5 text-caption text-over">
                  {count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
