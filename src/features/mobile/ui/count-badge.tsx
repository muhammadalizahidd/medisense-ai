import { cn } from "@/lib/cn";

/** The red unread count that sits on a tab icon or the bell. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        "absolute flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-over-dot px-1 text-caption leading-none font-bold text-surface",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
      <span className="sr-only"> unread</span>
    </span>
  );
}
