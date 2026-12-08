"use client";

import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  SlidersHorizontal,
  CheckCircle2,
  ClipboardCheck,
  History,
  Play,
  ShieldCheck,
  SquarePlus,
  UserRound,
  ChartColumnBig,
} from "lucide-react";
import Link from "next/link";
import { AuditRulesDialog } from "./audit-rules-dialog";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page";
import { SearchField } from "@/components/ui/search-field";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import { EmptyNote, ErrorNote, Skeleton } from "@/features/live/bits";
import type { AuditRunDto, Finding } from "@/server/ask/audit-job";

type Overview = {
  run: AuditRunDto | null;
  history: {
    id: string;
    startedAt: string;
    status: AuditRunDto["status"];
    trigger: string;
    total: number;
  }[];
};

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

const sevTone: Record<Finding["severity"], TagTone> = {
  high: "over",
  medium: "watch",
  low: "neutral",
};
const sevLabel: Record<Finding["severity"], string> = {
  high: "Urgent",
  medium: "Soon",
  low: "When you can",
};
const sevOrder: Record<Finding["severity"], number> = { high: 0, medium: 1, low: 2 };
const PAGE = 20;

type Sev = "all" | Finding["severity"];

const runTone: Record<AuditRunDto["status"], TagTone> = {
  complete: "healthy",
  partial: "watch",
  failed: "over",
};
const runLabel: Record<AuditRunDto["status"], string> = {
  complete: "Every check ran",
  partial: "Some checks missed",
  failed: "Couldn't check",
};

/**
 * The daily operations audit (spec §7): rule checks over live records, compared with the last run
 * so each finding is New or Recurring and fixed ones show as Resolved. Coverage says which checks
 * ran; a check that failed makes the run Partial instead of silently counting zero.
 */
export function OperationsAudit() {
  const params = useSearchParams();
  const router = useRouter();
  const runParam = params.get("run");
  const r = useResource<Overview>(`/api/care/audits${runParam ? `?run=${runParam}` : ""}`);
  const [busy, setBusy] = useState(false);
  const [showRunning, setShowRunning] = useState(false);
  const [check, setCheck] = useState("all");
  const [sev, setSev] = useState<Sev>("all");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("all");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const run = r.data?.run ?? null;
  const q = query.trim().toLowerCase();
  const inView: (Finding & { state?: string })[] = run?.findings ?? [];
  const rows = inView
    .filter(
      (f) =>
        (check === "all" || f.check === check) &&
        (sev === "all" || f.severity === sev) &&
        (owner === "all" || (f.owner ?? "") === owner) &&
        (!q || `${f.subject} ${f.detail} ${f.owner ?? ""}`.toLowerCase().includes(q)),
    )
    .sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  const paged = usePaged(rows, PAGE);

  if (r.error && !r.data) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!r.data) return <Skeleton className="h-[640px]" />;
  const { history } = r.data;

  /** Any filter change starts again on the first page. */
  const refilter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      paged.reset();
    };

  async function runNow() {
    setBusy(true);
    setShowRunning(true);
    try {
      const out = await api<{ run: AuditRunDto }>("/api/care/audits", { body: {} });
      toast(`Checked: ${out.run.counts.total} things need attention, ${out.run.counts.new} new`);
      paged.reset();
      router.push("/care/audits");
      r.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The check couldn't run. Try again in a minute.", {
        tone: "error",
      });
    } finally {
      setBusy(false);
      setShowRunning(false);
    }
  }

  const running = showRunning && (
    <RunningDialog
      checks={run?.checks.map((c) => c.title) ?? []}
      onHide={() => setShowRunning(false)}
    />
  );

  const rulesDialog = rulesOpen && (
    <AuditRulesDialog
      onClose={() => setRulesOpen(false)}
      onRunNow={() => {
        setRulesOpen(false);
        void runNow();
      }}
    />
  );

  const actions = (
    <div className="flex gap-2">
      <Link
        href="/care/system-stats"
        className="inline-flex h-10 items-center gap-2 rounded-control border border-kind-orange/40 bg-kind-orange/12 px-3.5 text-small font-semibold text-kind-orange hover:bg-kind-orange/20 hover:no-underline active:scale-[0.98]"
      >
        <ChartColumnBig className="size-4" aria-hidden="true" /> System stats audit
      </Link>
      <Button onClick={() => setRulesOpen(true)}>
        <SlidersHorizontal className="size-4" aria-hidden="true" /> What we check
      </Button>
      <Button onClick={() => setHistoryOpen(true)} disabled={!history.length}>
        <History className="size-4" aria-hidden="true" /> Past checks
      </Button>
      <Button variant="primary" loading={busy} onClick={runNow}>
        <Play className="size-4" aria-hidden="true" /> {busy ? "Checking…" : "Check now"}
      </Button>
    </div>
  );

  if (!run)
    return (
      <>
        <PageHeader eyebrow="Operations and audits" title="Live check" actions={actions} />
        <EmptyNote
          title="Nothing checked yet"
          action={
            <Button variant="primary" loading={busy} onClick={runNow}>
              Check now
            </Button>
          }
        >
          It checks by itself every morning at 6 am. Check now to see what needs attention today.
        </EmptyNote>
        {running}
        {rulesDialog}
      </>
    );

  const chosen = run.checks.find((c) => c.id === check);
  const infoFor = (id: string) => run.checks.find((c) => c.id === id);
  const shortName = (id: string) => infoFor(id)?.name ?? id;
  const chosenCov = run.coverage.find((c) => c.check === check);
  const inCheck = (id: string) => inView.filter((f) => f.check === id).length;
  const owners = [
    ...inView
      .reduce(
        (m, f) => m.set(f.owner ?? "", (m.get(f.owner ?? "") ?? 0) + 1),
        new Map<string, number>(),
      )
      .entries(),
  ]
    .filter(([o]) => o)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const bySev = (v: Sev) =>
    inView.filter(
      (f) => (check === "all" || f.check === check) && (v === "all" || f.severity === v),
    ).length;

  return (
    <>
      <PageHeader
        eyebrow="Operations and audits"
        title="Live check"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Tag tone={runTone[run.status]}>{runLabel[run.status]}</Tag>
            <span>
              {stamp(run.startedAt)} ·{" "}
              {run.trigger === "schedule" ? "checked automatically" : `checked by ${run.byName}`}
            </span>
          </span>
        }
        actions={actions}
      />

      {run.status !== "complete" && (
        <p className="flex items-start gap-2 rounded-card border border-over bg-over-bg px-4 py-3 text-small text-ink-900">
          <AlertTriangle className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
          {run.coverage.filter((c) => !c.ran).length} of {run.coverage.length} checks didn&apos;t
          run this time, so their earlier items stay open instead of counting as fixed.
        </p>
      )}

      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
              What we look for
              <Tag tone="outline">Rule</Tag>
            </h2>
            <p className="text-caption text-ink-500">
              Every morning at 6 am, and whenever you press Check now, these {run.coverage.length}{" "}
              checks look through Medisense for work that has slipped. Tap one to see its list.
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-caption text-ink-500">
            <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
            Open an item to fix it in its record
          </span>
        </div>
        <ul className="mt-4 grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {[
            {
              check: "all",
              title: "Everything",
              ran: run.coverage.every((c) => c.ran),
              count: inView.length,
            },
            ...run.coverage.map((c) => ({ ...c, count: c.ran ? inCheck(c.check) : 0 })),
          ].map((c) => {
            const on = check === c.check;
            return (
              <li key={c.check}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => refilter(setCheck)(on && c.check !== "all" ? "all" : c.check)}
                  className={cn(
                    "flex h-full w-full cursor-pointer flex-col justify-between gap-2 rounded-control border px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] duration-(--duration-fast) hover:shadow-lift",
                    on
                      ? "border-accent-fill bg-accent-tint ring-1 ring-accent-fill"
                      : "border-border bg-surface hover:border-accent-fill",
                  )}
                >
                  <span className="flex flex-col gap-1">
                    <span className="flex items-start gap-1.5 text-small font-semibold text-ink-900">
                      {c.ran ? (
                        <CheckCircle2
                          className="mt-0.5 size-3.5 flex-none text-healthy"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 size-3.5 flex-none text-over"
                          aria-hidden="true"
                        />
                      )}
                      <span className="line-clamp-2">
                        {c.check === "all" ? "Everything" : shortName(c.check)}
                      </span>
                    </span>
                    <span className="line-clamp-2 min-h-8 text-caption text-ink-500">
                      {c.check === "all"
                        ? "Everything the latest check found."
                        : (infoFor(c.check)?.hint ?? c.title)}
                    </span>
                  </span>
                  <span className="text-h2 leading-none font-semibold text-ink-900 tabular-nums">
                    {c.ran ? c.count : "—"}
                  </span>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
                    <span
                      className="block h-full rounded-full bg-accent-fill"
                      style={{
                        width: `${c.ran ? Math.max(2, (c.count / Math.max(1, inView.length)) * 100) : 0}%`,
                      }}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div>
        <section className="min-w-0 overflow-hidden rounded-card border border-border bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-section font-semibold text-ink-900">Needs attention</h2>
              <p className="text-caption text-ink-500">
                Most urgent first. Open an item to fix it in its record.
              </p>
            </div>
            <SearchField
              label="Search"
              placeholder="Search patient, therapist, detail"
              value={query}
              onChange={(e) => refilter(setQuery)(e.target.value)}
              className="w-72"
            />
          </header>

          <div className="flex flex-col gap-3 border-b border-border bg-sunken px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented<Sev>
                label="Priority"
                value={sev}
                onChange={refilter(setSev)}
                options={[
                  { id: "all", label: `All ${bySev("all")}` },
                  { id: "high", label: `Urgent ${bySev("high")}` },
                  { id: "medium", label: `Soon ${bySev("medium")}` },
                  { id: "low", label: `When you can ${bySev("low")}` },
                ]}
              />
              <span className="flex items-center gap-2 text-small text-ink-700">
                Owner
                <Select
                  aria-label="Owner"
                  value={owner}
                  onChange={(e) => refilter(setOwner)(e.target.value)}
                  className="w-56"
                >
                  <option value="all">Everyone</option>
                  {owners.map(([o, n]) => (
                    <option key={o} value={o}>
                      {o} ({n})
                    </option>
                  ))}
                </Select>
              </span>
              {(check !== "all" || sev !== "all" || q || owner !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setCheck("all");
                    setSev("all");
                    setOwner("all");
                    setQuery("");
                    paged.reset();
                  }}
                  className="cursor-pointer text-small font-semibold text-accent hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {chosen && (
            <div className="flex items-start gap-3 border-b border-border px-5 py-3">
              <span className="mt-0.5 flex size-7 flex-none items-center justify-center rounded-tag border border-border-strong text-ink-700">
                <SquarePlus className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-small font-semibold text-ink-900">{chosen.title}</p>
                <p className="text-caption text-ink-500">Rule · {chosen.standard}</p>
                {chosen.policyTitle && (
                  <Link
                    href="/care/policies"
                    className="mt-1 inline-flex items-center gap-1.5 rounded-tag bg-accent-tint px-2 py-0.5 text-caption font-semibold text-accent hover:no-underline"
                  >
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    From policy: {chosen.policyTitle}
                  </Link>
                )}
              </div>
              {chosenCov && !chosenCov.ran && <Tag tone="over">Didn&apos;t run</Tag>}
            </div>
          )}

          {chosenCov && !chosenCov.ran ? (
            <p className="px-5 py-6 text-small text-over">
              This check didn&apos;t run: {chosenCov.error}
            </p>
          ) : rows.length === 0 ? (
            <div className="p-5">
              <EmptyNote title="Nothing here">
                {check === "all" && sev === "all" && !q
                  ? "All clear. Every check passed."
                  : "Try another filter."}
              </EmptyNote>
            </div>
          ) : (
            <>
              <div
                role="row"
                className="hidden grid-cols-[6.5rem_minmax(0,1fr)_11rem_10rem_6.5rem_1.5rem] items-center gap-3 border-b border-border bg-sunken px-5 py-2 md:grid"
              >
                {["Priority", "What needs doing", "Who", "Found by", "Seen", ""].map((h) => (
                  <span key={h} role="columnheader" className="label-caps text-ink-500">
                    {h}
                  </span>
                ))}
              </div>
              <ul className="divide-y divide-border">
                {paged.rows.map((f) => (
                  <li key={f.key}>
                    <Link
                      href={f.href}
                      className="group grid grid-cols-[minmax(0,1fr)_1.5rem] items-center gap-x-3 gap-y-1.5 px-5 py-3 transition-colors duration-(--duration-fast) hover:bg-accent-tint hover:no-underline md:grid-cols-[6.5rem_minmax(0,1fr)_11rem_10rem_6.5rem_1.5rem]"
                    >
                      <span className="col-span-2 md:col-span-1">
                        <Tag tone={sevTone[f.severity]}>{sevLabel[f.severity]}</Tag>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                          {f.subject}
                        </span>
                        <span className="block truncate text-caption text-ink-500">{f.detail}</span>
                      </span>
                      <span className="hidden min-w-0 items-center gap-1.5 text-caption font-medium text-ink-900 md:flex">
                        {/* A named person gets their photo from NamePhotos; teams and roles get an icon. */}
                        {(!f.owner || /team$|^Clinical Lead$/i.test(f.owner)) && (
                          <UserRound
                            className="size-3.5 flex-none text-ink-500"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{f.owner ?? "Not set"}</span>
                      </span>
                      <span className="hidden truncate text-caption text-ink-700 md:block">
                        {shortName(f.check)}
                      </span>
                      <span className="hidden md:block">
                        {f.state && (
                          <Tag tone="outline">{f.state === "new" ? "New" : "Seen before"}</Tag>
                        )}
                      </span>
                      <ArrowRight
                        className="size-4 flex-none text-ink-400 transition-transform duration-(--duration-fast) group-hover:translate-x-0.5 group-hover:text-accent"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border bg-sunken px-4 py-3">
                <TablePager {...paged.pager} noun="items" sizes={[20, 50, 100]} />
              </div>
            </>
          )}
        </section>
      </div>

      {running}
      {rulesDialog}

      {historyOpen && (
        <Modal
          title="Past checks"
          description="The last 30 checks, newest first."
          onClose={() => setHistoryOpen(false)}
        >
          <ul className="divide-y divide-border">
            {history.map((h) => (
              <li key={h.id}>
                <Link
                  href={`/care/audits?run=${h.id}`}
                  onClick={() => setHistoryOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-5 py-3 hover:bg-canvas hover:no-underline",
                    h.id === run.id && "bg-accent-tint",
                  )}
                >
                  <span className="flex-1 text-small font-semibold text-ink-900">
                    {stamp(h.startedAt)}
                  </span>
                  <span className="text-caption text-ink-500">
                    {h.trigger === "schedule" ? "Automatic" : "Checked by hand"}
                  </span>
                  <span className="w-20 text-right text-caption text-ink-700 tabular-nums">
                    {h.total} items
                  </span>
                  <Tag tone={runTone[h.status]}>{runLabel[h.status]}</Tag>
                </Link>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

/**
 * Shown while an audit runs: the checks take a few seconds over live records. Hiding it doesn't
 * stop the run; the toast still reports when it finishes.
 */
function RunningDialog({ checks, onHide }: { checks: string[]; onHide: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Dialog
      title="Checking now"
      description="Looking through today's records, one check at a time."
      onRequestClose={onHide}
      size="sm"
    >
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 px-6 py-8">
        <span className="relative grid size-20 place-items-center">
          <span
            className="absolute inset-0 animate-spin rounded-full border-4 border-accent-tint border-t-accent-fill motion-reduce:animate-none"
            aria-hidden="true"
          />
          <ClipboardCheck className="size-7 text-accent" aria-hidden="true" />
        </span>
        <div className="text-center">
          <p className="text-section font-semibold text-ink-900">Please wait</p>
          <p className="mt-1 text-small text-ink-700">
            This usually takes a few seconds. Keep this page open.
          </p>
          <p className="mt-1 text-caption text-ink-500 tabular-nums">{seconds}s</p>
        </div>
        {checks.length > 0 && (
          <ul className="grid w-full grid-cols-1 gap-x-4 rounded-card border border-border bg-surface px-1 py-1 sm:grid-cols-2">
            {checks.map((c) => (
              <li key={c} className="flex items-center gap-3 px-4 py-2.5 text-small text-ink-700">
                <span
                  className="size-2 flex-none animate-pulse rounded-full bg-accent-fill motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{c}</span>
                <span className="text-caption text-ink-500">Checking</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
