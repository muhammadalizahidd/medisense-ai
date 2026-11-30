import { cn } from "@/lib/cn";

/** A white calendar leaf: weekday, day and month. The small one drops the weekday. */
export function DateTile({ iso, size = "lg" }: { iso: string; size?: "lg" | "sm" }) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const small = size === "sm";
  return (
    <span
      data-date-tile={size}
      className={cn(
        "flex flex-none flex-col items-center justify-center rounded-control border border-border bg-surface leading-tight text-ink-900",
        small ? "size-12" : "w-19 py-2",
      )}
    >
      {!small && <span className="text-caption font-semibold text-ink-500">{part("weekday")}</span>}
      <span className={cn("font-bold", small ? "text-app-title leading-none" : "text-app-figure")}>
        {part("day")}
      </span>
      <span className="text-caption leading-tight font-bold text-accent">{part("month")}</span>
    </span>
  );
}
