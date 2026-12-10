"use client";

import {
  ArrowRight,
  CalendarCheck,
  CalendarX2,
  CheckCircle2,
  PenLine,
  RefreshCw,
  Stethoscope,
  UserPlus,
  UserX,
  type LucideIcon,
  ListChecks,
  CirclePlus,
  ArrowUpRight,
  HelpCircle,
  FileText,
  Footprints,
  MessageSquareText,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AiMark } from "@/components/ai/marks";
import { PenNib } from "@/components/ai/provenance";
import { AiOnly } from "@/components/ai/ai-switch";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError } from "@/lib/live/client";
import {
  AREAS,
  PLACES,
  placeLabel,
  type DailyReport,
  type Place,
  type PlaceRow,
  type ReportFinding,
  type TherapyRow,
} from "@/lib/ops-audit/daily";
import {
  AreaChip,
  AreaTile,
  Card,
  ChangeBadge,
  CoverageBadge,
  DueText,
  IconTile,
  PLACE_LOOK,
  PlaceChip,
  PriorityBadge,
  areaName,
  withParam,
} from "./bits";
import { FindingDialog } from "./finding-dialog";
import { VisitsDialog } from "./visits-dialog";

const sevRank = { high: 0, medium: 1, low: 2 } as const;

export function SummaryView({
  report: r,
  owners,
  keep,
  onReload,
}: {
  report: DailyReport;
  owners: { teams: string[]; people: string[] };
  keep: (href: string) => string;
  onReload: () => void;
}) {
  const [open, setOpen] = useState<ReportFinding | null>(null);
  const [visits, setVisits] = useState<{ place?: Place; therapy?: string } | null>(null);
  const v = r.activity.visits;
  const first = [...r.findings]
    .sort(
      (a, b) =>
        sevRank[a.severity] - sevRank[b.severity] ||
        Number(b.change === "worse") - Number(a.change === "worse") ||
        Number(b.change === "new") - Number(a.change === "new"),
    )
    .slice(0, 6);

  const tiles: { label: string; value: string; hint: string; icon: LucideIcon; tone: string }[] = [
    {
      label: "Visits done",
      value: `${v.completed}`,
      hint: `of ${v.planned} planned`,
      icon: CalendarCheck,
      tone: "bg-healthy-bg text-healthy",
    },
    {
      label: "Cancelled",
      value: `${v.cancelled + v.lateCancelled}`,
      hint: v.lateCancelled ? `${v.lateCancelled} at late notice` : "none at late notice",
      icon: CalendarX2,
      tone: "bg-over-bg text-over",
    },
    {
      label: "Did not attend",
      value: `${v.missed}`,
      hint: "patient didn't come",
      icon: UserX,
      tone: "bg-watch-bg text-watch",
    },
    {
      label: "New referrals",
      value: `${r.activity.referrals.received}`,
      hint: `${r.activity.referrals.accepted} accepted`,
      icon: UserPlus,
      tone: "bg-kind-teal/12 text-kind-teal",
    },
    {
      label: "Notes signed",
      value: `${r.activity.notesSigned}`,
      hint: `${r.activity.tasks.created} tasks made · ${r.activity.tasks.completed} done`,
      icon: PenLine,
      tone: "bg-accent-tint text-accent",
    },
  ];

  return (
    <>
      <Narrative report={r} onReload={onReload} />

      <section aria-label="Yesterday at a glance">
        <h2 className="mb-3 flex items-center gap-2 text-section font-semibold text-ink-900">
          Yesterday at a glance
          <span className="text-caption font-medium text-ink-500">{r.dayLabel} · whole day</span>
        </h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {tiles.map((t) => (
            <li
              key={t.label}
              className="flex items-start gap-3 rounded-card border border-border bg-surface p-4 transition-shadow duration-(--duration-fast) hover:shadow-lift"
            >
              <IconTile icon={t.icon} tone={t.tone} />
              <div className="min-w-0">
                <p className="text-caption font-semibold text-ink-500">{t.label}</p>
                <p className="mt-0.5 type-display text-h2 leading-none text-ink-900 tabular-nums">
                  {t.value}
                </p>
                <p className="mt-1.5 truncate text-caption text-ink-500">{t.hint}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <PlacesSection report={r} onOpen={(place) => setVisits({ place })} />

      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <TherapiesCard
          rows={r.activity.therapies}
          total={v.planned}
          canList={Boolean(r.activity.visitList)}
          onOpen={(therapy) => setVisits({ therapy })}
        />
        <ChangesCard report={r} keep={keep} />
      </div>

      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card
          title="Do these first"
          hint="The most urgent open items. Open one to give it an owner or make a task."
          icon={ListChecks}
          tone="bg-over-bg text-over"
          flush
          action={
            <Link
              href={keep("/care/daily-audit/actions")}
              className="inline-flex items-center gap-1 text-small font-semibold text-accent"
            >
              Full to-do list <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        >
          {first.length === 0 ? (
            <p className="flex items-center gap-2 px-5 py-8 text-small text-healthy">
              <CheckCircle2 className="size-5" aria-hidden="true" /> Nothing to follow up. Every
              check passed.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {first.map((f) => (
                <li key={f.key}>
                  <button
                    type="button"
                    onClick={() => setOpen(f)}
                    className="group grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-left transition-colors duration-(--duration-fast) hover:bg-accent-tint"
                  >
                    <PriorityBadge severity={f.severity} />
                    <span className="min-w-0">
                      <span className="block truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                        {f.subject}
                      </span>
                      <span className="mt-0.5 flex items-center gap-3">
                        <AreaChip id={f.area} />
                        <span className="truncate text-caption text-ink-500">{f.checkName}</span>
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <ChangeBadge change={f.change} />
                      <DueText iso={f.action?.due ?? f.due} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card
          title="Areas at a glance"
          hint="Green means every rule ran and nothing was found."
          icon={Stethoscope}
          flush
          action={
            <Link
              href={keep("/care/daily-audit/areas")}
              className="inline-flex items-center gap-1 text-small font-semibold text-accent"
            >
              All areas <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        >
          <ul className="divide-y divide-border">
            {r.areas.map((a) => (
              <li key={a.id}>
                <Link
                  href={withParam(keep("/care/daily-audit/actions"), "area", a.id)}
                  className="group flex items-center gap-3 px-5 py-2.5 hover:bg-accent-tint hover:no-underline"
                >
                  <AreaTile id={a.id} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                    {areaName(a.id)}
                  </span>
                  {a.coverage !== "checked" && <CoverageBadge coverage={a.coverage} />}
                  <span
                    className={cn(
                      "flex h-6 min-w-8 items-center justify-center rounded-full px-2 text-caption font-semibold tabular-nums",
                      a.urgent
                        ? "bg-over-bg text-over"
                        : a.open
                          ? "bg-watch-bg text-watch"
                          : "bg-healthy-bg text-healthy",
                    )}
                  >
                    {a.open || "✓"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {visits && r.activity.visitList && (
        <VisitsDialog
          visits={r.activity.visitList}
          dayLabel={r.dayLabel}
          place={visits.place}
          therapy={visits.therapy}
          onClose={() => setVisits(null)}
        />
      )}

      {open && (
        <FindingDialog
          reportId={r.id}
          day={r.day}
          finding={open}
          owners={owners}
          onClose={() => setOpen(null)}
          onChanged={onReload}
        />
      )}
    </>
  );
}

/**
 * AI's short reading of the day, or the plain version written from the figures. The page keeps a
 * one-line teaser; the full reading opens in a centred dialog so the figures below stay in view.
 */
function Narrative({ report: r, onReload }: { report: DailyReport; onReload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const n = r.narrative;
  const ai = n.status === "ready";
  const canRetry = n.status !== "ready" && n.status !== "off" && r.id !== "preview";
  const source =
    n.status === "failed"
      ? "Written from the figures · the AI summary couldn't be made"
      : n.status === "checked-out"
        ? "Written from the figures · the AI draft didn't match them"
        : "Written from the figures";

  async function retry() {
    setBusy(true);
    try {
      await api("/api/care/daily-audit", { body: { action: "retry-summary", reportId: r.id } });
      toast("Summary written again");
      onReload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The summary couldn't be written.", {
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section
        className={cn(
          "flex flex-col gap-4 rounded-card px-5 py-4 md:flex-row md:items-center md:px-6",
          ai ? "surface-draft" : "border border-border bg-surface",
        )}
      >
        <span
          className={cn(
            "flex size-12 flex-none items-center justify-center rounded-card",
            ai ? "bg-accent-tint text-accent" : "bg-healthy-bg text-healthy",
          )}
        >
          {ai ? <PenNib className="size-6" /> : <FileText className="size-6" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-ink-500">
            {ai ? "AI review of the day · suggestions only, people decide" : source}
          </p>
          <p className="mt-0.5 truncate text-section font-semibold text-ink-900">{n.headline}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-kind-blue/12 px-2.5 text-caption font-semibold text-kind-blue">
              <ListChecks className="size-3.5" aria-hidden="true" />
              {n.points.length} key {n.points.length === 1 ? "point" : "points"}
            </span>
            {n.actions.length > 0 && (
              <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-kind-orange/12 px-2.5 text-caption font-semibold text-kind-orange">
                <Footprints className="size-3.5" aria-hidden="true" />
                {n.actions.length} next {n.actions.length === 1 ? "step" : "steps"}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-none flex-wrap gap-2">
          {canRetry && (
            <Button loading={busy} onClick={retry}>
              <RefreshCw className="size-4" aria-hidden="true" /> Try AI again
            </Button>
          )}
          <Button variant="primary" onClick={() => setOpen(true)}>
            {ai ? (
              <PenNib className="size-4" />
            ) : (
              <FileText className="size-4" aria-hidden="true" />
            )}
            {ai ? "Review with AI" : "Read the summary"}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </section>

      {open && (
        <Dialog
          title={ai ? "AI review of the day" : "Summary of the day"}
          description={`${r.dayLabel} · from the checked figures in this report`}
          size="md"
          onRequestClose={() => setOpen(false)}
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <AiOnly>
                <Link
                  href={`/assistant?q=${encodeURIComponent(
                    `Explain the daily operations report for ${r.dayLabel}`,
                  )}`}
                  className="inline-flex items-center gap-1.5 text-small font-semibold text-accent"
                >
                  <MessageSquareText className="size-4" aria-hidden="true" /> Ask Medisense about
                  this
                </Link>
              </AiOnly>
              <div className="ml-auto flex gap-2">
                {canRetry && (
                  <Button loading={busy} onClick={retry}>
                    <RefreshCw className="size-4" aria-hidden="true" /> Try AI again
                  </Button>
                )}
                <Button variant="primary" onClick={() => setOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          }
        >
          <div className="flex flex-col gap-5">
            <div className={cn("rounded-card p-5", ai ? "surface-draft" : "bg-sunken")}>
              {ai ? (
                <AiMark source="From the checked figures">
                  AI summary · suggestions only, people decide
                </AiMark>
              ) : (
                <p className="text-caption font-semibold text-ink-700">{source}</p>
              )}
              <p className="mt-3 type-display text-h2 leading-snug text-ink-900">{n.headline}</p>
            </div>

            <section>
              <p className="flex items-center gap-2 label-caps text-ink-500">
                <ListChecks className="size-3.5 text-kind-blue" aria-hidden="true" /> What stood out
              </p>
              <ul className="mt-2.5 flex flex-col gap-2">
                {n.points.map((p) => (
                  <li
                    key={p}
                    className="flex gap-3 rounded-control border border-border bg-surface px-3.5 py-2.5 text-body text-ink-700"
                  >
                    <span
                      className="mt-2 size-1.5 flex-none rounded-full bg-kind-blue"
                      aria-hidden="true"
                    />
                    {p}
                  </li>
                ))}
              </ul>
            </section>

            {n.actions.length > 0 && (
              <section>
                <p className="flex items-center gap-2 label-caps text-ink-500">
                  <Footprints className="size-3.5 text-kind-orange" aria-hidden="true" /> Suggested
                  next steps
                </p>
                <ol className="mt-2.5 flex flex-col gap-2">
                  {n.actions.map((a, i) => (
                    <li
                      key={a.text}
                      className="flex items-start gap-3 rounded-control border border-border bg-surface px-3.5 py-3"
                    >
                      <span className="flex size-7 flex-none items-center justify-center rounded-full bg-accent-fill text-caption font-semibold text-on-accent">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-small text-ink-900">
                        {a.text}
                        <span className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-kind-teal/12 px-2.5 text-caption font-semibold text-kind-teal">
                            <Users className="size-3.5" aria-hidden="true" /> {a.team}
                          </span>
                          {a.keys.length > 0 && (
                            <span className="inline-flex h-6 items-center rounded-full border border-border-strong px-2.5 text-caption font-semibold text-ink-700">
                              {a.keys.length} linked {a.keys.length === 1 ? "item" : "items"}
                            </span>
                          )}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <p className="flex items-start gap-2 rounded-control bg-sunken px-3.5 py-2.5 text-caption text-ink-500">
              <ShieldCheck className="mt-0.5 size-3.5 flex-none text-healthy" aria-hidden="true" />
              Every number here was checked against the report&apos;s figures. Nothing is changed or
              assigned until a person does it.
            </p>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Where yesterday's visits happened (home, school, telehealth…), with the therapies at each. */
function PlacesSection({
  report: r,
  onOpen,
}: {
  report: DailyReport;
  onOpen: (place?: Place) => void;
}) {
  const canList = Boolean(r.activity.visitList);
  const rows = r.activity.places ?? [];
  const shown: PlaceRow[] = [
    ...(["Home", "School", "Telehealth"] as Place[]).map(
      (p) =>
        rows.find((x) => x.place === p) ?? { place: p, planned: 0, completed: 0, therapies: [] },
    ),
    ...rows.filter((x) => !["Home", "School", "Telehealth"].includes(x.place)),
  ];
  if (!r.activity.places)
    return (
      <p className="rounded-card border border-dashed border-border-strong px-4 py-3 text-small text-ink-500">
        This report was made before visits were counted by place. Make a fresh report to see home,
        school and telehealth visits.
      </p>
    );
  return (
    <section aria-label="Where visits happened">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
          Where visits happened
          <span className="text-caption font-medium text-ink-500">
            {r.activity.visits.planned} visits · by place and therapy
          </span>
        </h2>
        {canList && (
          <button
            type="button"
            onClick={() => onOpen()}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border border-accent-fill bg-accent-tint px-3.5 text-small font-semibold text-accent transition-colors duration-(--duration-fast) hover:bg-accent-fill hover:text-on-accent active:scale-[0.98]"
          >
            <CalendarCheck className="size-4" aria-hidden="true" /> See every visit
          </button>
        )}
      </div>
      <ul
        className={cn(
          "grid grid-cols-1 gap-3 md:grid-cols-3",
          shown.length > 3 && "xl:grid-cols-4",
        )}
      >
        {shown.map((p) => {
          const look = PLACE_LOOK[p.place];
          return (
            <li
              key={p.place}
              className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 transition-shadow duration-(--duration-fast) hover:shadow-lift"
            >
              <div className="flex items-start gap-3">
                <IconTile icon={look.icon} tone={look.tone} />
                <div className="min-w-0 flex-1">
                  <p className="text-caption font-semibold text-ink-500">
                    {p.place === "Telehealth" ? "Telehealth visits" : `${placeLabel[p.place]}s`}
                  </p>
                  <p className="mt-0.5 type-display text-h2 leading-none text-ink-900 tabular-nums">
                    {p.planned}
                  </p>
                  <p className="mt-1.5 text-caption text-ink-500">
                    {p.planned ? `${p.completed} done` : "None yesterday"}
                  </p>
                </div>
              </div>
              {p.therapies.length > 0 && (
                <ul className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                  {p.therapies.map((t) => (
                    <li
                      key={t.therapy}
                      className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border-strong px-2.5 text-caption font-semibold text-ink-700"
                    >
                      {t.therapy}
                      <span className="text-ink-500 tabular-nums">{t.count}</span>
                    </li>
                  ))}
                </ul>
              )}
              {canList && p.planned > 0 && (
                <button
                  type="button"
                  onClick={() => onOpen(p.place)}
                  className="mt-auto inline-flex cursor-pointer items-center gap-1 self-start text-small font-semibold text-accent hover:underline"
                >
                  See these {p.planned} visits <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Each therapy's visits yesterday: where they happened and how many went ahead. */
function TherapiesCard({
  rows,
  total,
  canList,
  onOpen,
}: {
  rows: TherapyRow[];
  total: number;
  canList: boolean;
  onOpen: (therapy: string) => void;
}) {
  return (
    <Card
      title="Therapies and visits"
      hint={`Yesterday's ${total} planned visits, by therapy and where they happened.`}
      icon={CalendarCheck}
      tone="bg-healthy-bg text-healthy"
      flush
      action={
        canList ? (
          <span className="text-caption text-ink-500">Tap a therapy to see its visits</span>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-small text-ink-500">No visits were planned for this day.</p>
      ) : (
        <table className="w-full text-small">
          <thead className="bg-sunken">
            <tr className="text-left">
              {["Therapy", "Where", "Planned", "Done", "Cancelled", "Did not attend"].map(
                (h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={cn("px-4 py-2.5 label-caps text-ink-500", i > 1 && "text-right")}
                  >
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((t) => (
              <tr key={t.therapy} className="hover:bg-canvas">
                <th scope="row" className="px-4 py-3 text-left font-semibold text-ink-900">
                  {canList ? (
                    <button
                      type="button"
                      onClick={() => onOpen(t.therapy)}
                      className="group inline-flex cursor-pointer items-center gap-1 text-left hover:text-accent"
                    >
                      {t.therapy}
                      <ArrowUpRight
                        className="size-3.5 text-ink-400 group-hover:text-accent"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    t.therapy
                  )}
                </th>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap gap-1.5">
                    {t.places ? (
                      PLACES.filter((p) => t.places?.[p]).map((p) => (
                        <PlaceChip key={p} place={p} count={t.places?.[p]} />
                      ))
                    ) : (
                      <span className="text-caption text-ink-500">Not counted</span>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-ink-900 tabular-nums">{t.planned}</td>
                <td className="px-4 py-3 text-right font-semibold text-healthy tabular-nums">
                  {t.completed}
                </td>
                <td className="px-4 py-3 text-right text-ink-700 tabular-nums">{t.cancelled}</td>
                <td className="px-4 py-3 text-right text-ink-700 tabular-nums">{t.missed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** What moved since the last report, as four big numbers. */
function ChangesCard({ report: r, keep }: { report: DailyReport; keep: (h: string) => string }) {
  const unverified = r.findings.filter((f) => f.change === "unverified").length;
  const items: { label: string; value: number; icon: LucideIcon; tone: string; change: string }[] =
    [
      {
        label: "New today",
        value: r.counts.fresh,
        icon: CirclePlus,
        tone: "bg-kind-blue/12 text-kind-blue",
        change: "new",
      },
      {
        label: "Got worse",
        value: r.counts.worse,
        icon: ArrowUpRight,
        tone: "bg-over-bg text-over",
        change: "worse",
      },
      {
        label: "Fixed",
        value: r.counts.fixed,
        icon: CheckCircle2,
        tone: "bg-healthy-bg text-healthy",
        change: "resolved",
      },
      {
        label: "Couldn't recheck",
        value: unverified,
        icon: HelpCircle,
        tone: "bg-watch-bg text-watch",
        change: "unverified",
      },
    ];
  return (
    <Card
      title="Since the last report"
      hint={
        r.comparison
          ? `Compared with ${r.comparison.dayLabel}`
          : "This is the first report, so everything counts as new."
      }
      icon={RefreshCw}
      tone="bg-kind-blue/12 text-kind-blue"
    >
      <ul className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <li key={i.label}>
            <Link
              href={withParam(keep("/care/daily-audit/actions"), "change", i.change)}
              className="group flex h-full flex-col gap-2 rounded-control border border-border p-3.5 transition-[border-color,box-shadow] duration-(--duration-fast) hover:border-accent-fill hover:no-underline hover:shadow-lift"
            >
              <IconTile icon={i.icon} tone={i.tone} size="sm" />
              <span className="type-display text-h2 leading-none text-ink-900 tabular-nums">
                {i.value}
              </span>
              <span className="text-caption font-semibold text-ink-700 group-hover:text-accent">
                {i.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-control bg-sunken px-3 py-2.5 text-caption text-ink-700">
        <span className="font-semibold text-ink-900">{r.counts.open} open</span> in total across{" "}
        {r.areas.filter((a) => a.open > 0).length} of {AREAS.length} areas.{" "}
        {r.status !== "complete" && "Some checks didn't run, so their items can't count as fixed."}
      </p>
    </Card>
  );
}
