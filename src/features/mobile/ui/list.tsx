import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph, type IconRef } from "./icon";
import { IconBadge, type BadgeTone } from "./icon-badge";
import { cardSurface } from "./styles";

/** One card holding a list of rows. */
export function AppList({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <ul aria-label={label} className={cn("overflow-hidden", cardSurface, className)}>
      {children}
    </ul>
  );
}

const clamps = { 1: "line-clamp-1 break-all", 2: "line-clamp-2", 3: "line-clamp-3" };

/** A row of a list: a tile or photo, two lines, and where it leads. The whole row is the button. */
export function AppRow({
  icon,
  tone = "blue",
  leading,
  title,
  subtitle,
  titleLines = 1,
  subtitleLines = 1,
  meta,
  status,
  trailing,
  onClick,
  disabled,
}: {
  icon?: IconRef;
  tone?: BadgeTone;
  /** A photo or date tile in place of the icon. */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  titleLines?: 1 | 2;
  subtitleLines?: 1 | 2 | 3;
  meta?: ReactNode;
  /** The row's one primary status tag. */
  status?: ReactNode;
  /** Takes the place of the chevron. */
  trailing?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const lead = leading ?? (icon ? <IconBadge icon={icon} tone={tone} size={40} /> : null);
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className={cn("type-app-row text-ink-900", clamps[titleLines])}>{title}</span>
        {subtitle && (
          <span className={cn("text-body text-ink-500", clamps[subtitleLines])}>{subtitle}</span>
        )}
      </span>
      {meta && <span className="flex-none text-small text-ink-700 tabular-nums">{meta}</span>}
      {status}
      {trailing ??
        (onClick ? <Glyph icon="next" size={18} weight="bold" className="text-ink-400" /> : null)}
    </>
  );
  const row = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left";
  return (
    <li
      // The hairline starts under the title, past the tile.
      className={cn(
        "relative not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:h-px not-first:before:bg-border",
        lead ? "not-first:before:left-17" : "not-first:before:left-4",
      )}
    >
      {onClick ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          className={cn(
            row,
            "cursor-pointer hover:bg-sunken active:bg-sunken disabled:cursor-default",
          )}
        >
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}
