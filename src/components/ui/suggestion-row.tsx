import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Something offered to the person, who ticks it to use it. Nothing is applied until then. */
export function SuggestionRow({
  checked,
  onToggle,
  title,
  detail,
  disabled = false,
}: {
  checked: boolean;
  onToggle: () => void;
  title: ReactNode;
  detail?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-control border px-3.5 py-2.5 text-left disabled:cursor-default",
        checked ? "border-accent-fill bg-accent-tint" : "border-dashed border-border-strong",
        !checked && !disabled && "hover:bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4.5 flex-none items-center justify-center rounded-sm border",
          checked ? "border-accent-fill bg-accent-fill text-on-accent" : "border-border-strong",
        )}
      >
        {checked && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span className="block text-body font-semibold text-ink-900">{title}</span>
        {detail && <span className="block text-small text-ink-500">{detail}</span>}
      </span>
    </button>
  );
}
