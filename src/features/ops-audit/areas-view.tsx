"use client";

import { ArrowRight, CheckCircle2, CircleSlash, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { AREAS, type DailyReport } from "@/lib/ops-audit/daily";
import { AREA_LOOK, AreaTile, CoverageBadge, withParam } from "./bits";

type Show = "all" | "attention" | "checked" | "gaps";

/** The ten areas as cards: what each looks at, whether it was fully checked, and what it found. */
export function AreasView({
  report: r,
  keep,
}: {
  report: DailyReport;
  keep: (h: string) => string;
}) {
  const [show, setShow] = useState<Show>("all");
  const areas = r.areas.filter((a) =>
    show === "attention"
      ? a.open > 0
      : show === "checked"
        ? a.coverage === "checked"
        : show === "gaps"
          ? a.coverage !== "checked"
          : true,
  );
  const n = (s: Show) =>
    r.areas.filter((a) =>
      s === "attention"
        ? a.open > 0
        : s === "checked"
          ? a.coverage === "checked"
          : s === "gaps"
            ? a.coverage !== "checked"
            : true,
    ).length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Show>
          label="Show areas"
          value={show}
          onChange={setShow}
          options={[
            { id: "all", label: `All ${n("all")}` },
            { id: "attention", label: `Need attention ${n("attention")}` },
            { id: "checked", label: `Fully checked ${n("checked")}` },
            { id: "gaps", label: `Partly or not checked ${n("gaps")}` },
          ]}
        />
        <p className="text-caption text-ink-500">
          An area that wasn&apos;t fully checked never shows as all clear.
        </p>
      </div>
      <ul className="grid items-stretch gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {areas.map((a) => {
          const def = AREAS.find((d) => d.id === a.id)!;
          return (
            <li
              key={a.id}
              className="flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-shadow duration-(--duration-fast) hover:shadow-lift"
            >
              <span className={cn("h-1", AREA_LOOK[a.id].bar)} aria-hidden="true" />
              <div className="flex flex-1 flex-col gap-4 p-5">
                <div className="flex items-start gap-3">
                  <AreaTile id={a.id} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-section font-semibold text-ink-900">{def.name}</h3>
                    <p className="mt-0.5 text-caption text-ink-500">{def.what}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CoverageBadge coverage={a.coverage} />
                  <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border-strong px-2.5 text-caption font-semibold text-ink-700">
                    <UsersRound className="size-3.5" aria-hidden="true" /> {def.team}
                  </span>
                </div>
                <dl className="grid grid-cols-4 gap-2">
                  {[
                    {
                      k: "To do",
                      v: a.open,
                      tone: a.open ? "text-ink-900" : "text-healthy",
                      tip: "Items still waiting for someone to act",
                    },
                    {
                      k: "New today",
                      v: a.fresh,
                      tone: a.fresh ? "text-kind-blue" : "text-ink-500",
                      tip: "Found for the first time in this report",
                    },
                    {
                      k: "Urgent",
                      v: a.urgent,
                      tone: a.urgent ? "text-over" : "text-ink-500",
                      tip: "Should be done today",
                    },
                    {
                      k: "Fixed",
                      v: a.fixed,
                      tone: a.fixed ? "text-healthy" : "text-ink-500",
                      tip: "Cleared since the last report",
                    },
                  ].map((x) => (
                    <div
                      key={x.k}
                      title={x.tip}
                      className="rounded-control bg-sunken px-2.5 py-2 text-center"
                    >
                      <dd className={cn("type-display text-h2 leading-none tabular-nums", x.tone)}>
                        {x.v}
                      </dd>
                      <dt className="mt-1 text-caption text-ink-500">{x.k}</dt>
                    </div>
                  ))}
                </dl>
                <div className="flex-1">
                  <p className="label-caps text-ink-500">What we look for</p>
                  {a.checks.length === 0 ? (
                    <p className="mt-1.5 text-caption text-ink-700">{a.note}</p>
                  ) : (
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {a.checks.map((c) => (
                        <li key={c.id} className="flex items-center gap-2 text-small">
                          {c.ran ? (
                            <CheckCircle2
                              className="size-4 flex-none text-healthy"
                              aria-label="Ran"
                            />
                          ) : (
                            <CircleSlash
                              className="size-4 flex-none text-over"
                              aria-label="Didn't run"
                            />
                          )}
                          <span className="min-w-0 flex-1 truncate text-ink-700">{c.name}</span>
                          <span className="text-caption font-semibold text-ink-900 tabular-nums">
                            {c.ran ? c.count : "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {a.checks.length > 0 && <p className="text-caption text-ink-500">{a.note}</p>}
              </div>
              <Link
                href={withParam(keep("/care/daily-audit/actions"), "area", a.id)}
                className={cn(
                  "group flex items-center justify-between border-t border-border px-5 py-3 text-small font-semibold hover:no-underline",
                  a.open ? "text-accent hover:bg-accent-tint" : "pointer-events-none text-ink-400",
                )}
                aria-disabled={!a.open}
              >
                {a.open ? `See ${a.open} to follow up` : "Nothing to follow up"}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
