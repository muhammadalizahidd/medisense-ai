import { cn } from "@/lib/cn";
import type { IconRef } from "./icon";
import { IconBadge, type BadgeTone } from "./icon-badge";

export type QuickAction = {
  label: string;
  icon: IconRef;
  tone: BadgeTone;
  onClick: () => void;
  disabled?: boolean;
  /** Hidden when the organisation switches AI off. */
  ai?: boolean;
};

const columns: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
};

/** A row of up to four equal actions: a tile over a short label. */
export function AppQuickActions({
  actions,
  className,
}: {
  actions: QuickAction[];
  className?: string;
}) {
  return (
    <ul className={cn("grid gap-3", columns[actions.length] ?? "grid-cols-4", className)}>
      {actions.map((a) => (
        <li key={a.label} data-ai-only={a.ai || undefined} className="min-w-0">
          <button
            type="button"
            disabled={a.disabled}
            onClick={a.onClick}
            className="flex w-full cursor-pointer flex-col items-center gap-2 text-center active:scale-[0.98] disabled:cursor-default disabled:opacity-50"
          >
            <IconBadge icon={a.icon} tone={a.tone} size={56} />
            <span className="text-small leading-tight font-semibold text-ink-900">{a.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
