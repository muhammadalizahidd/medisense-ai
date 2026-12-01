import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { cardSurface } from "./styles";

/** A card for one self-contained thing. Related items belong in an AppList. */
export function AppCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("p-4", cardSurface, className)}>
      {(title || action) && (
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h3 className="type-app-row text-ink-900">{title}</h3>}
            {subtitle && <p className="text-body text-ink-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
