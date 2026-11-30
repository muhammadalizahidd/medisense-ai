import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { IconRef } from "./icon";
import { IconBadge } from "./icon-badge";

/** What a screen shows when there is nothing yet: never a blank screen. */
export function AppEmpty({
  icon,
  title,
  children,
  action,
  compact,
  className,
}: {
  icon: IconRef;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-card border border-dashed border-border-strong bg-surface text-center",
        compact ? "px-4 py-4" : "px-6 py-8",
        className,
      )}
    >
      <IconBadge icon={icon} tone="accent" size={compact ? 40 : 48} className="mb-3" />
      <p className="type-app-row text-ink-900">{title}</p>
      {children && <p className="mt-1 max-w-68 text-body text-ink-700">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
