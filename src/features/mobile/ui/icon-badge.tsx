import { cn } from "@/lib/cn";
import { Glyph, type IconRef } from "./icon";

export type BadgeTone =
  "blue" | "orange" | "teal" | "violet" | "green" | "amber" | "red" | "indigo" | "ink" | "accent";

/** One colour per kind of thing, the same in every app. */
export const kindTone = {
  visit: "blue",
  document: "blue",
  referral: "orange",
  plan: "green",
  money: "violet",
  message: "accent",
  task: "teal",
  alert: "red",
  ai: "accent",
} satisfies Record<string, BadgeTone>;

const badgeTones: Record<BadgeTone, string> = {
  blue: "[--tile:var(--color-kind-blue)]",
  orange: "[--tile:var(--color-kind-orange)]",
  teal: "[--tile:var(--color-kind-teal)]",
  violet: "[--tile:var(--color-kind-violet)]",
  green: "[--tile:var(--color-healthy)]",
  amber: "[--tile:var(--color-watch)]",
  red: "[--tile:var(--color-over)]",
  indigo: "[--tile:var(--color-available)]",
  ink: "[--tile:var(--color-ink-500)]",
  accent: "[--tile:var(--color-accent)]",
};

/** A soft, rounded-square tile with an icon: each kind of thing keeps its own colour. */
export function IconBadge({
  icon,
  tone = "blue",
  size = 40,
  className,
}: {
  icon: IconRef;
  tone?: BadgeTone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "flex flex-none items-center justify-center rounded-control icon-soft",
        badgeTones[tone],
        className,
      )}
    >
      <Glyph icon={icon} size={Math.round(size / 2)} />
    </span>
  );
}
