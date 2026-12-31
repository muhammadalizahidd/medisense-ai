"use client";

import { ArrowRight, Inbox, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { toneTile } from "@/components/ui/page-title";
import type { FlowState } from "@/lib/admin-flow/types";
import { cn } from "@/lib/cn";
import { useSession } from "@/lib/live/client";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { PATH, stageCount, START, type Space } from "./list";

const SPACES = [
  { id: "intake", icon: Inbox, title: "Intake", does: "Decide who becomes a patient" },
  { id: "matching", icon: UserRoundSearch, title: "Matching", does: "Find them a therapist" },
] as const satisfies readonly { id: Space; icon: typeof Inbox; title: string; does: string }[];

/** The two workspaces, in the order the work happens, each with how many people it is waiting on. */
export function Workspaces({
  state,
  space,
  actions,
}: {
  state: FlowState;
  space: Space;
  actions?: ReactNode;
}) {
  const { user } = useSession();
  const access = user?.role === "admin" ? pageAccessFor(user) : null;
  const shown = SPACES.filter((s) => canOpenPage(PATH[s.id], access));
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <h1 className="sr-only">{SPACES.find((s) => s.id === space)?.title}</h1>
      <nav aria-label="Intake and matching" className="min-w-0 flex-1 basis-xl">
        <ol className="flex items-stretch gap-2 max-sm:flex-col">
          {shown.map((s, i) => {
            const on = s.id === space;
            const waiting = stageCount(state, START[s.id]);
            return (
              <li key={s.id} className="flex min-w-0 flex-1 items-center gap-2">
                {i > 0 && (
                  <ArrowRight
                    className="size-5 flex-none text-ink-400 max-sm:hidden"
                    aria-hidden="true"
                  />
                )}
                <Link
                  href={PATH[s.id]}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex h-full min-w-0 flex-1 items-center gap-3 rounded-card border px-4 py-3 hover:no-underline",
                    on
                      ? "border-accent bg-accent-tint shadow-focus"
                      : "border-border bg-surface hover:border-border-strong hover:shadow-lift",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex size-11 flex-none items-center justify-center rounded-control",
                      on ? "bg-accent-fill text-on-accent" : toneTile.teal,
                    )}
                  >
                    <s.icon className="size-5.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-h2 leading-tight font-bold text-ink-900">
                      {s.title}
                    </span>
                    <span className="block text-small text-ink-700">{s.does}</span>
                  </span>
                  <span className="flex-none text-right">
                    <span
                      className={cn(
                        "block text-h2 leading-tight font-bold tabular-nums",
                        waiting ? "text-accent" : "text-ink-500",
                      )}
                    >
                      {waiting}
                    </span>
                    <span className="block text-caption text-ink-500">waiting</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
