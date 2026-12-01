import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph, type IconRef } from "./icon";

/** The accent card for the next thing that matters: the next visit, or today's briefing. */
export function AppHeroCard({
  label,
  icon,
  chip,
  watermark,
  footer,
  children,
  className,
}: {
  label: string;
  icon: IconRef;
  chip?: ReactNode;
  watermark?: IconRef;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={label}
      data-app-hero
      className={cn(
        "relative overflow-hidden rounded-card bg-accent-fill p-5 text-on-accent shadow-lift",
        className,
      )}
    >
      {watermark && (
        <Glyph
          icon={watermark}
          size={112}
          className={cn(
            "pointer-events-none absolute right-2 opacity-10",
            footer ? "bottom-12" : "-bottom-6",
          )}
        />
      )}
      <div className="relative flex items-center gap-2">
        <Glyph icon={icon} size={24} />
        <h3 className="min-w-0 flex-1 type-app-row">{label}</h3>
        {chip && (
          <span className="flex h-8 flex-none items-center gap-2 rounded-full bg-on-accent/15 px-3 text-small font-semibold">
            {chip}
          </span>
        )}
      </div>
      <div className="relative mt-3">{children}</div>
      {footer && (
        <div className="relative mt-4 flex items-center gap-2 border-t border-on-accent/25 pt-4">
          {footer}
        </div>
      )}
    </section>
  );
}

/** The round button on a hero card. */
export function HeroIconButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: IconRef;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-on-accent/15 active:scale-[0.98]"
    >
      <Glyph icon={icon} size={22} />
    </button>
  );
}

/** The white pill on a hero card: its main action. */
export function HeroPillButton({
  icon,
  onClick,
  children,
}: {
  icon?: IconRef;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 flex-none cursor-pointer items-center justify-center gap-2 rounded-full bg-surface px-4 text-small font-semibold text-accent active:scale-[0.98]"
    >
      {icon && <Glyph icon={icon} size={18} weight="bold" />}
      {children}
    </button>
  );
}
