"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { cn } from "@/lib/cn";
import { isAiOnlyRoute } from "@/lib/ai/routes";
import { useSession } from "@/lib/live/client";
import { hubOf, hubTabs } from "@/lib/navigation";
import { pageLook } from "@/lib/page-look";
import { pageAccessFor } from "@/lib/permissions/pages";
import { useAiSwitch } from "@/state/ai-switch";
import { useMenuAlerts } from "./menu-alerts";

/**
 * The pages of one admin section, as tabs under the top bar. Shown on the section's own pages; a
 * single record keeps its way back instead.
 */
export function SectionTabs() {
  const pathname = usePathname();
  const { user } = useSession();
  const enabled = useAiEnabled();
  const canChange = useAiSwitch((s) => s.canChange);
  const alerts = useMenuAlerts();
  const strip = useRef<HTMLElement>(null);
  const hub = hubOf(pathname);
  const tabs =
    hub && user?.role === "admin"
      ? hubTabs(hub, pageAccessFor(user)).filter(
          (t) => enabled || !isAiOnlyRoute(t.href, canChange),
        )
      : [];
  const here = tabs.find((t) => t.href === pathname);
  useEffect(() => {
    strip.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  // Intake and Matching carry their own, larger switch.
  if (!here || tabs.length < 2 || hub === "/care/intake") return null;
  return (
    <nav
      ref={strip}
      aria-label="Pages in this section"
      className="no-scrollbar flex flex-none overflow-x-auto border-b border-border bg-surface px-2 md:px-4 xl:px-8 print:hidden"
    >
      {tabs.map(({ href, label }) => {
        const active = href === here.href;
        const count = alerts[href] ?? 0;
        // A long section needs the room for its names.
        const Icon = tabs.length <= 8 ? pageLook(href)?.icon : null;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 flex-none items-center gap-2 border-b-[3px] px-3 pt-[3px] text-small whitespace-nowrap hover:no-underline",
              active
                ? "border-accent-fill font-semibold text-accent"
                : "border-transparent font-medium text-ink-700 hover:bg-sunken hover:text-ink-900",
            )}
          >
            {Icon && <Icon className="size-4 flex-none" aria-hidden="true" />}
            {label}
            {count > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-over-bg px-1.5 text-caption font-semibold text-over">
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
