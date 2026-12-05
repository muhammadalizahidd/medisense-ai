import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { IconRef } from "./icon";
import { IconBadge, type BadgeTone } from "./icon-badge";
import { cardSurface } from "./styles";

export type KpiCard = {
  label: string;
  value: ReactNode;
  icon: IconRef;
  tone: BadgeTone;
  /** One short line under the figure, such as its state in words. */
  footer: ReactNode;
  /** A small trend or bar at the foot of the card, as the dashboard's cards carry. */
  visual?: ReactNode;
  onClick?: () => void;
};

/**
 * Key figures as the dashboard shows them, two to a row. Keep the count even so the grid never
 * ends on a lone card.
 */
export function AppKpiCards({
  cards,
  label,
  className,
}: {
  cards: KpiCard[];
  label: string;
  className?: string;
}) {
  return (
    <ul aria-label={label} className={cn("grid grid-cols-2 gap-3", className)}>
      {cards.map((c) => {
        const body = (
          <>
            <span className="flex items-center justify-between gap-2">
              <span className="text-app-figure font-extrabold text-ink-900 tabular-nums">
                {c.value}
              </span>
              <IconBadge icon={c.icon} tone={c.tone} size={36} />
            </span>
            <span className="mt-2 line-clamp-1 text-small font-semibold text-ink-900">
              {c.label}
            </span>
            <span className="mt-0.5 line-clamp-1 text-caption text-ink-500">{c.footer}</span>
            {c.visual && <span className="mt-auto block w-full pt-3">{c.visual}</span>}
          </>
        );
        const tile = cn("flex h-full w-full flex-col items-stretch p-4 text-left", cardSurface);
        return (
          <li key={c.label} className="min-w-0">
            {c.onClick ? (
              <button
                type="button"
                onClick={c.onClick}
                className={cn(tile, "cursor-pointer active:scale-[0.98]")}
              >
                {body}
              </button>
            ) : (
              <div className={tile}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
