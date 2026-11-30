import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { IconRef } from "./icon";
import { IconBadge, type BadgeTone } from "./icon-badge";
import { cardSurface } from "./styles";

export type StatTile = {
  label: string;
  value: ReactNode;
  icon: IconRef;
  tone: BadgeTone;
  onClick?: () => void;
};

/** A long amount steps down in size so it never wraps or spills out of its tile. */
function valueSize(value: ReactNode) {
  const length = typeof value === "string" || typeof value === "number" ? String(value).length : 0;
  if (length >= 9) return "text-section";
  return length >= 7 ? "text-app-title" : "text-app-figure";
}

/** Up to three figures at a glance, each its own card. */
export function AppStatTiles({ tiles, className }: { tiles: StatTile[]; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-3 gap-3", className)}>
      {tiles.map((t) => {
        const body = (
          <>
            <IconBadge icon={t.icon} tone={t.tone} size={40} />
            <span
              className={cn(
                "mt-1 flex h-8 items-center font-bold whitespace-nowrap text-ink-900 tabular-nums",
                valueSize(t.value),
              )}
            >
              {t.value}
            </span>
            <span className="text-small text-ink-700">{t.label}</span>
          </>
        );
        const tile = cn("flex h-full w-full flex-col items-start px-3 py-4 text-left", cardSurface);
        return (
          <li key={t.label} className="min-w-0">
            {t.onClick ? (
              <button
                type="button"
                onClick={t.onClick}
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
