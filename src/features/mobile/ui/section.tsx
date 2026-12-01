import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph } from "./icon";

/** A group on a screen: a heading, then its content. Without children it is the heading alone. */
export function AppSection({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("flex flex-col gap-2", className)}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            {title && <h3 className="type-app-title text-ink-900">{title}</h3>}
            {subtitle && <p className="text-body text-ink-500">{subtitle}</p>}
          </div>
          {action && <div className="flex-none self-center">{action}</div>}
        </div>
      )}
      {children && <div className="flex flex-col gap-3">{children}</div>}
    </section>
  );
}

/** "7 items ›": how many, and a way in. */
export function CountPill({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  const pill =
    "inline-flex h-8 items-center gap-1 rounded-full bg-accent-tint px-3 text-small font-semibold text-accent";
  if (!onClick) return <span className={pill}>{children}</span>;
  return (
    <button type="button" onClick={onClick} className={cn(pill, "cursor-pointer active:scale-95")}>
      {children}
      <Glyph icon="next" size={14} weight="bold" />
    </button>
  );
}

/** The link beside a heading that leads to the whole list. */
export function SeeAll({ onClick, label = "See all" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // The margin keeps the 44px target without making the heading row taller.
      className="-my-3 flex min-h-11 cursor-pointer items-center gap-1 text-small font-semibold text-accent"
    >
      {label}
      <Glyph icon="next" size={16} />
    </button>
  );
}
