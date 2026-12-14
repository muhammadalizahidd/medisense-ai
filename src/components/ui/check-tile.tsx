import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  fine: "bg-sunken text-ink-700",
  todo: "bg-watch-bg text-watch",
  precaution: "bg-over-bg text-over",
};

/** One thing to check before a visit. A link or button when it can be fixed from here. */
export function CheckTile({
  tone,
  icon: Icon,
  children,
  href,
  onClick,
}: {
  tone: keyof typeof tones;
  icon: LucideIcon;
  children: ReactNode;
  href?: string;
  onClick?: () => void;
}) {
  const look = cn(
    "flex min-h-11 items-start gap-2 rounded-control px-3 py-2 text-left text-small font-medium",
    tones[tone],
  );
  const body = (
    <>
      <Icon className="mt-0.5 size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cn(look, "hover:shadow-lift")}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(look, "cursor-pointer")}>
        {body}
      </button>
    );
  }
  return <div className={look}>{body}</div>;
}
