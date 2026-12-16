"use client";

import { Bookmark, Check, X } from "lucide-react";
import { useState } from "react";
import { AiIcon, RuleMark } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import type { TaskRow } from "@/lib/live/coord";
import { ops } from "../ops-bits";

const card = "rounded-card border border-border bg-surface p-5";

export type Tip = { title: string; note: string; label: string; run: () => void };
export type ViewRow = {
  id: string;
  label: string;
  count: number;
  apply: () => void;
  remove?: () => void;
};

export function FollowUpRail({
  tips,
  suggested,
  onDecided,
  views,
  onSaveView,
  naming,
  setNaming,
}: {
  tips: Tip[];
  /** Tasks AI proposed that nobody has decided on. */
  suggested: TaskRow[];
  onDecided: () => void;
  views: ViewRow[];
  onSaveView: (label: string) => void;
  naming: string | null;
  setNaming: (v: string | null) => void;
}) {
  const [busy, setBusy] = useState("");
  async function decide(r: TaskRow, decision: "accept" | "reject") {
    setBusy(r.id);
    const ok = await ops(
      `/api/care/coordination/${r.id}`,
      { type: "suggestion", decision, title: decision === "accept" ? r.title : "" },
      decision === "accept" ? "Now an open follow-up" : "Dismissed",
    );
    setBusy("");
    if (ok) onDecided();
  }
  return (
    <aside aria-label="Suggestions and saved views" className="flex flex-col gap-4">
      <section className={card}>
        <h2 className="flex flex-wrap items-baseline gap-2 text-section font-semibold text-ink-900">
          Suggestions
          <span className="text-small font-normal text-ink-500">you decide</span>
        </h2>
        <ul className="mt-2 divide-y divide-border">
          {tips.map((t) => (
            <li key={t.title} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <RuleMark />
                <p className="mt-1 text-small font-semibold text-ink-900">{t.title}</p>
                <p className="text-caption text-ink-500">{t.note}</p>
              </div>
              <Button size="sm" onClick={t.run}>
                {t.label}
              </Button>
            </li>
          ))}
          {tips.length === 0 && suggested.length === 0 && (
            <li className="py-3 text-small text-ink-500">Nothing to suggest right now.</li>
          )}
        </ul>
        {suggested.length > 0 && (
          <ul data-ai-only className="mt-2 flex flex-col gap-2">
            {suggested.slice(0, 3).map((r) => (
              <li key={r.id} className="rounded-control p-3 surface-draft">
                <p className="flex items-center gap-1.5 text-caption font-semibold text-ink-700">
                  <AiIcon className="size-3.5" /> AI suggestion
                </p>
                <p className="mt-1 text-small font-semibold text-ink-900">{r.title}</p>
                <p className="text-caption text-ink-500">{r.participant}</p>
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy === r.id}
                    onClick={() => decide(r, "accept")}
                  >
                    <Check className="size-4" aria-hidden="true" /> Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === r.id}
                    onClick={() => decide(r, "reject")}
                  >
                    Dismiss
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
          <Bookmark className="size-4" aria-hidden="true" /> Saved views
        </h2>
        <ul className="mt-3">
          {views.map((v) => (
            <li key={v.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={v.apply}
                className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left text-small text-ink-900 hover:text-accent"
              >
                {v.label}
                <span className="font-semibold tabular-nums">{v.count}</span>
              </button>
              {v.remove && (
                <button
                  type="button"
                  aria-label={`Delete view ${v.label}`}
                  onClick={v.remove}
                  className="cursor-pointer text-ink-500 hover:text-over"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {naming === null ? (
          <button
            type="button"
            onClick={() => setNaming("")}
            className="mt-2 cursor-pointer text-small font-semibold text-accent hover:underline"
          >
            + Save current filters
          </button>
        ) : (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (naming.trim()) onSaveView(naming.trim());
            }}
          >
            <input
              autoFocus
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              aria-label="View name"
              placeholder="Name this view"
              className="h-9 min-w-0 flex-1 rounded-control border border-border-strong bg-surface px-3 text-small"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!naming.trim()}>
              Save
            </Button>
          </form>
        )}
      </section>

      <section className={card}>
        <h2 className="text-section font-semibold text-ink-900">Rules</h2>
        <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-small text-ink-700">
          <li>Every follow-up has an owner and a due date</li>
          <li>Overdue follow-ups also show on Today</li>
          <li>Reassigning notifies the new owner</li>
          <li>Done keeps the history</li>
          <li>No finance information</li>
        </ul>
      </section>
    </aside>
  );
}
