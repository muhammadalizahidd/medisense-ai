"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { pageLook, type PageTone } from "@/lib/page-look";

/** A soft tile in each colour, for the icon beside a heading. */
export const toneTile: Record<PageTone, string> = {
  blue: "bg-kind-blue/12 text-kind-blue",
  teal: "bg-kind-teal/12 text-kind-teal",
  violet: "bg-kind-violet/12 text-kind-violet",
  orange: "bg-kind-orange/12 text-kind-orange",
  green: "bg-healthy-bg text-healthy",
};

/** The page's own icon on its section's colour. */
export function PageIcon() {
  const look = pageLook(usePathname());
  if (!look) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-10 flex-none items-center justify-center rounded-control",
        toneTile[look.tone],
      )}
    >
      <look.icon className="size-5.5" />
    </span>
  );
}

/** A page's heading with its icon. */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PageIcon />
      <h1 className={className ?? "text-h1-compact font-bold text-ink-900"}>{children}</h1>
    </div>
  );
}
