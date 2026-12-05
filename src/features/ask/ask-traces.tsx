"use client";

import { useState } from "react";
import { Tag, type TagTone } from "@/components/ui/tag";
import type { ToolStatus } from "@/lib/ask/contracts";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import type { TraceRowDto } from "@/server/ask/trace";

type Traces = {
  rows: TraceRowDto[];
  outcomes: Record<string, number>;
  tools: Record<string, number>;
};

const tone: Record<ToolStatus, TagTone> = {
  ok: "healthy",
  empty: "neutral",
  partial: "watch",
  forbidden: "over",
  invalid: "watch",
  unavailable: "over",
};
const label: Record<ToolStatus, string> = {
  ok: "OK",
  empty: "Real zero",
  partial: "Partial",
  forbidden: "Denied",
  invalid: "Invalid input",
  unavailable: "Unavailable",
};

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));

/**
 * Every Ask Medisense tool call (chat and MCP): which tool, for which role, the outcome and the
 * access decision, with its trace ID. Filters are kept as words; no patient text is stored.
 */
export function AskTraces() {
  const r = useResource<Traces>("/api/care/ask-traces");
  const [only, setOnly] = useState<ToolStatus | "all">("all");
  if (r.error && !r.data) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!r.data) return <Skeleton className="h-80" />;
  const rows = r.data.rows.filter((x) => only === "all" || x.outcome === only);
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="text-section font-semibold text-ink-900">Ask Medisense tool calls</h2>
          <p className="text-caption text-ink-500">
            The latest {r.data.rows.length} calls from chat and connected tools, with their trace
            IDs.
          </p>
        </div>
        <div role="group" aria-label="Outcome" className="flex flex-wrap gap-1">
          {(["all", "ok", "empty", "partial", "forbidden", "invalid", "unavailable"] as const).map(
            (o) => (
              <button
                key={o}
                type="button"
                aria-pressed={only === o}
                onClick={() => setOnly(o)}
                className={cn(
                  "h-8 cursor-pointer rounded-full border px-3 text-caption font-semibold transition-colors",
                  only === o
                    ? "border-accent-fill bg-accent-tint text-accent"
                    : "border-border text-ink-700 hover:border-accent-fill",
                )}
              >
                {o === "all" ? "All" : label[o]}{" "}
                {o === "all" ? r.data!.rows.length : (r.data!.outcomes[o] ?? 0)}
              </button>
            ),
          )}
        </div>
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-small text-ink-500">No calls with this outcome.</p>
      ) : (
        <div className="max-h-[28rem] overflow-auto">
          <table className="w-full text-left text-small">
            <thead className="sticky top-0 bg-sunken">
              <tr>
                {["When", "Tool", "From", "Role", "Outcome", "Time", "Trace"].map((h) => (
                  <th key={h} className="px-4 py-2.5 label-caps text-ink-500">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr
                  key={t.traceId}
                  className="border-t border-border align-top"
                  title={[t.message, ...t.filters].join(" · ")}
                >
                  <td className="px-4 py-2 whitespace-nowrap text-ink-700">{stamp(t.at)}</td>
                  <td className="px-4 py-2 font-mono text-caption text-ink-900">{t.tool}</td>
                  <td className="px-4 py-2 text-ink-700">
                    {t.route === "mcp" ? "Connected tool" : "Chat"}
                  </td>
                  <td className="px-4 py-2 text-caption text-ink-700">{t.role}</td>
                  <td className="px-4 py-2">
                    <Tag tone={tone[t.outcome]}>{label[t.outcome]}</Tag>
                    <span className="mt-0.5 block max-w-64 truncate text-caption text-ink-500">
                      {t.message}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right text-ink-700 tabular-nums">
                    {t.elapsedMs} ms
                  </td>
                  <td className="px-4 py-2 font-mono text-caption text-ink-500">{t.traceId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
