"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleSlash,
  Info,
  Play,
  Settings2,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import { EmptyNote, ErrorNote, Skeleton } from "@/features/live/bits";
import type {
  AutomationConfig,
  AutomationRunDto,
  PreviewItem,
} from "@/server/ask/referral-automation";

type Preview = {
  config: AutomationConfig;
  assignmentMode: string;
  canApply: boolean;
  items: PreviewItem[];
  reviews: Record<string, { byName: string; at: string; note: string }>;
};

const keyOf = (i: PreviewItem) => `${i.clientId}:${i.needId}`;
const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/**
 * Referral automation: rules match waiting services to a therapist. The preview shows what would
 * happen and why each exception was left for a person; applying asks the therapists (nothing is
 * booked until they accept) and saves the run.
 */
export function ReferralAutomation() {
  const r = useResource<{ preview: Preview; runs: AutomationRunDto[] }>(
    "/api/care/referral-automation",
  );
  const [draft, setDraft] = useState<Preview | null>(null);
  const [cfg, setCfg] = useState<AutomationConfig | null>(null);
  const [tab, setTab] = useState<"assign" | "exception" | "runs">("assign");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [why, setWhy] = useState<PreviewItem | null>(null);
  const [openRun, setOpenRun] = useState<AutomationRunDto | null>(null);

  if (r.error && !r.data) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!r.data) return <Skeleton className="h-[640px]" />;
  const p = draft ?? r.data.preview;
  const config = cfg ?? p.config;
  const assign = p.items.filter((i) => i.outcome === "assign");
  const exceptions = p.items.filter((i) => i.outcome === "exception");
  const chosen = picked ?? new Set(assign.map(keyOf));
  const changed = JSON.stringify(config) !== JSON.stringify(r.data.preview.config);

  async function call<T>(label: string, body: unknown, done?: (out: T) => void) {
    setBusy(label);
    try {
      const out = await api<T>("/api/care/referral-automation", { body });
      done?.(out);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't work.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Referrals"
        leading={
          <ButtonLink size="sm" variant="ghost" href="/care/referrals">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Referrals
          </ButtonLink>
        }
        title="Referral automation"
        description={`${assign.length} ready by rule · ${exceptions.length} for a person`}
      />

      <section className="grid gap-4 rounded-card border border-border bg-surface p-5 lg:grid-cols-[1fr_auto]">
        <div>
          <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
            <Settings2 className="size-4 text-accent" aria-hidden="true" /> Rules
            <Tag tone="outline">Automation</Tag>
          </h2>
          <p className="mt-0.5 text-caption text-ink-500">
            Low-risk services only: anything with a precaution, a reported risk or unfinished intake
            always goes to a person.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="text-caption font-semibold text-ink-700">
                First visit within (days)
              </span>
              <input
                type="number"
                min={1}
                max={28}
                value={config.withinDays}
                onChange={(e) => setCfg({ ...config, withinDays: Number(e.target.value) || 1 })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-caption font-semibold text-ink-700">Lowest match score</span>
              <input
                type="number"
                min={0}
                max={100}
                value={config.minScore}
                onChange={(e) => setCfg({ ...config, minScore: Number(e.target.value) || 0 })}
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-2 self-end pb-2.5 text-small text-ink-900">
              <input
                type="checkbox"
                checked={config.skipAtRisk}
                onChange={(e) => setCfg({ ...config, skipAtRisk: e.target.checked })}
                className="size-4 accent-(--color-accent-fill)"
              />
              Skip clinicians who are At Risk
            </label>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button
            loading={busy === "preview"}
            onClick={() =>
              call<{ preview: Preview }>("preview", { type: "preview", config }, (o) => {
                setDraft(o.preview);
                setPicked(null);
              })
            }
          >
            Preview these rules
          </Button>
          <Button
            variant="primary"
            disabled={!changed}
            loading={busy === "save"}
            onClick={() =>
              call("save", { type: "save", config }, () => {
                toast("Rules saved");
                setCfg(null);
                setDraft(null);
                r.reload();
              })
            }
          >
            Save rules
          </Button>
        </div>
      </section>

      {!p.canApply && (
        <p className="flex items-start gap-2 rounded-card border border-watch bg-watch-bg px-4 py-3 text-small text-ink-900">
          <Info className="mt-0.5 size-4 flex-none text-watch" aria-hidden="true" />
          The preview works in any mode. Sending requests by rule needs the assignment mode set to
          Rules-Based Auto in Scheduling (it is {p.assignmentMode} now).
        </p>
      )}

      <div role="tablist" aria-label="Automation" className="flex gap-1 border-b border-border">
        {(
          [
            ["assign", `Ready by rule (${assign.length})`],
            ["exception", `Exceptions (${exceptions.length})`],
            ["runs", `Runs (${r.data.runs.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-4 py-2.5 text-small font-semibold transition-colors",
              tab === id
                ? "border-accent-fill text-ink-900"
                : "border-transparent text-ink-500 hover:text-ink-900",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "assign" &&
        (assign.length === 0 ? (
          <EmptyNote title="Nothing the rules can assign right now">
            Check the exceptions tab for why.
          </EmptyNote>
        ) : (
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <ul className="divide-y divide-border">
              {assign.map((i) => {
                const k = keyOf(i);
                const on = chosen.has(k);
                return (
                  <li key={k} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                    <input
                      type="checkbox"
                      aria-label={`Include ${i.patient}`}
                      checked={on}
                      onChange={() => {
                        const next = new Set(chosen);
                        if (on) next.delete(k);
                        else next.add(k);
                        setPicked(next);
                      }}
                      className="size-4 accent-(--color-accent-fill)"
                    />
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/care/${i.clientId}`}
                        className="font-semibold text-ink-900 hover:text-accent"
                      >
                        {i.patient}
                      </Link>
                      <span className="block text-caption text-ink-500">
                        {i.service} · waiting {i.waitingDays} days ·{" "}
                        <span className="font-mono">{i.mrn}</span>
                      </span>
                    </span>
                    <span className="min-w-0 text-small">
                      <span className="flex items-center gap-1.5 font-semibold text-ink-900">
                        <UserCheck className="size-4 text-healthy" aria-hidden="true" />{" "}
                        {i.therapist?.name}
                        <Tag tone="outline">Score {i.therapist?.score}</Tag>
                      </span>
                      <span className="block text-caption text-ink-500">
                        {i.therapist?.startLabel}
                      </span>
                    </span>
                    <span className="hidden max-w-60 text-caption text-ink-500 xl:block">
                      {i.reasons.join(" · ")}
                    </span>
                  </li>
                );
              })}
            </ul>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-sunken px-5 py-3">
              <span className="text-caption text-ink-700">
                {chosen.size} selected. Each therapist is asked first; nothing is booked until they
                accept. Every service is checked again when you send.
              </span>
              <Button
                variant="primary"
                disabled={!p.canApply || chosen.size === 0 || draft !== null}
                loading={busy === "apply"}
                onClick={() =>
                  call<{ run: AutomationRunDto }>(
                    "apply",
                    { type: "apply", keys: [...chosen] },
                    (o) => {
                      toast(
                        `${o.run.counts.assigned} requests sent${o.run.counts.failed ? `, ${o.run.counts.failed} failed` : ""}`,
                      );
                      setPicked(null);
                      r.reload();
                      setOpenRun(o.run);
                    },
                  )
                }
              >
                <Play className="size-4" aria-hidden="true" /> Send {chosen.size} request
                {chosen.size === 1 ? "" : "s"}
              </Button>
            </footer>
            {draft && (
              <p className="border-t border-border px-5 py-2.5 text-caption text-watch">
                You&apos;re previewing unsaved rules. Save them before sending.
              </p>
            )}
          </section>
        ))}

      {tab === "exception" &&
        (exceptions.length === 0 ? (
          <EmptyNote title="No exceptions">Every waiting service fits the rules.</EmptyNote>
        ) : (
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <ul className="divide-y divide-border">
              {exceptions.map((i) => {
                const rv = p.reviews[keyOf(i)];
                return (
                  <li key={keyOf(i)} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                    <AlertTriangle className="size-4 flex-none text-watch" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/care/${i.clientId}`}
                        className="font-semibold text-ink-900 hover:text-accent"
                      >
                        {i.patient}
                      </Link>
                      <span className="block text-caption text-ink-500">
                        {i.service} · waiting {i.waitingDays} days
                      </span>
                      <span className="block text-caption text-ink-700">{i.reasons[0]}</span>
                    </span>
                    {rv ? (
                      <Tag tone="healthy">Reviewed by {rv.byName}</Tag>
                    ) : (
                      <Tag tone="watch">To review</Tag>
                    )}
                    <Button size="sm" onClick={() => setWhy(i)}>
                      Why unassigned?
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

      {tab === "runs" &&
        (r.data.runs.length === 0 ? (
          <EmptyNote title="No runs yet">
            Send requests from the Ready by rule tab to make the first run.
          </EmptyNote>
        ) : (
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <ul className="divide-y divide-border">
              {r.data.runs.map((run) => (
                <li key={run.id}>
                  <button
                    type="button"
                    onClick={() => setOpenRun(run)}
                    className="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left hover:bg-canvas"
                  >
                    <span className="flex-1 text-small font-semibold text-ink-900">
                      {stamp(run.at)} · {run.byName}
                    </span>
                    <Tag tone="healthy">{run.counts.assigned} sent</Tag>
                    {run.counts.failed > 0 && <Tag tone="over">{run.counts.failed} failed</Tag>}
                    <Tag tone="outline">{run.counts.exceptions} exceptions</Tag>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

      {why && (
        <WhyDialog
          item={why}
          review={p.reviews[keyOf(why)] ?? null}
          busy={busy === "review"}
          onClose={() => setWhy(null)}
          onReview={(note) =>
            call("review", { type: "review", key: keyOf(why), note }, () => {
              toast("Marked as reviewed");
              setWhy(null);
              setDraft(null);
              r.reload();
            })
          }
        />
      )}
      {openRun && (
        <Dialog
          title={`Run of ${stamp(openRun.at)}`}
          description={`By ${openRun.byName} · first visit within ${openRun.config.withinDays} days · score ${openRun.config.minScore}+`}
          onRequestClose={() => setOpenRun(null)}
          size="md"
        >
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
            {openRun.items.map((i) => (
              <li key={keyOf(i)} className="flex items-start gap-3 px-4 py-3 text-small">
                {i.ok === true ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 flex-none text-healthy"
                    aria-hidden="true"
                  />
                ) : i.ok === false ? (
                  <AlertTriangle className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
                ) : (
                  <CircleSlash
                    className="mt-0.5 size-4 flex-none text-ink-400"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink-900">{i.patient}</span> · {i.service}
                  <span className="block text-caption text-ink-500">{i.result}</span>
                </span>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}

function WhyDialog({
  item,
  review,
  busy,
  onClose,
  onReview,
}: {
  item: PreviewItem;
  review: { byName: string; at: string; note: string } | null;
  busy: boolean;
  onClose: () => void;
  onReview: (note: string) => void;
}) {
  const [note, setNote] = useState(review?.note ?? "");
  return (
    <Dialog
      title={`Why ${item.patient} wasn't assigned`}
      description={`${item.service} · waiting ${item.waitingDays} days`}
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <ButtonLink href={`/care/${item.clientId}`}>Open patient to choose</ButtonLink>
          <Button variant="primary" loading={busy} onClick={() => onReview(note)}>
            Mark reviewed
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="rounded-card border border-border bg-surface p-4">
          <p className="label-caps text-ink-500">Rule outcome</p>
          <ul className="mt-2 flex flex-col gap-1.5 text-small text-ink-900">
            {item.reasons.map((r) => (
              <li key={r} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 flex-none text-watch" aria-hidden="true" />{" "}
                {r}
              </li>
            ))}
          </ul>
        </section>
        {item.candidates.length > 0 && (
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <p className="border-b border-border px-4 py-2.5 label-caps text-ink-500">
              Top candidates
            </p>
            <ul className="divide-y divide-border">
              {item.candidates.map((c) => (
                <li key={c.name} className="flex items-center gap-3 px-4 py-2.5 text-small">
                  <span className="flex-1 font-semibold text-ink-900">{c.name}</span>
                  <Tag tone={c.eligible ? "outline" : "over"}>
                    {c.eligible ? `Score ${c.score}` : "Not eligible"}
                  </Tag>
                  <span className="w-56 text-right text-caption text-ink-500">{c.note}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-ink-700">Review note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
            placeholder="e.g. Clinical Lead to choose on Monday"
          />
        </label>
        {review && (
          <p className="text-caption text-ink-500">
            Last reviewed by {review.byName}, {stamp(review.at)}.
          </p>
        )}
      </div>
    </Dialog>
  );
}
