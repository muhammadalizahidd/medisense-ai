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

/** The one row of figures on the Dashboard and the Calendar. Each opens the list behind it. */
export function FigureStrip({ label, figures }: { label: string; figures: Figure[] }) {
  return (
    <section
      aria-label={label}
      className="grid [scrollbar-width:thin] auto-cols-[minmax(10rem,1fr)] grid-flow-col gap-px overflow-x-auto overflow-y-hidden rounded-card border border-border bg-border"
    >
      {figures.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          className="flex items-center gap-2.5 bg-surface px-3 py-2.5 hover:bg-sunken hover:no-underline 2xl:gap-3.5 2xl:px-4.5"
        >
          <span
            className={cn(
              "inline-flex size-10 flex-none items-center justify-center rounded-control",
              c.tile,
            )}
          >
            <c.icon className="size-5.5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-small font-medium text-ink-500">{c.label}</span>
            <b className="block text-h2 leading-tight font-bold text-ink-900">
              {c.value.toLocaleString("en-AU")}
            </b>
            <span className="block text-caption leading-snug">{c.sub}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}
