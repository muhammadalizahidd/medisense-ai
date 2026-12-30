import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Figure = {
  icon: LucideIcon;
  tile: string;
  label: string;
  value: number;
  sub: ReactNode;
  href: string;
};

/** The row of six figures on the Dashboard and the Calendar. Each opens the list behind it. */
export function FigureStrip({ label, figures }: { label: string; figures: Figure[] }) {
  return (
    <section
      aria-label={label}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border md:grid-cols-3 xl:grid-cols-6"
    >
      {figures.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          className="flex items-center gap-2.5 bg-surface px-3 py-4 hover:bg-sunken hover:no-underline 2xl:gap-3.5 2xl:px-4.5"
        >
          <span
            className={cn(
              "inline-flex size-10 flex-none items-center justify-center rounded-control 2xl:size-12",
              c.tile,
            )}
          >
            <c.icon className="size-5.5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-body font-medium text-ink-500">{c.label}</span>
            <b className="block text-kpi font-bold text-ink-900">
              {c.value.toLocaleString("en-AU")}
            </b>
            <span className="block text-caption leading-snug 2xl:text-small">{c.sub}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}
