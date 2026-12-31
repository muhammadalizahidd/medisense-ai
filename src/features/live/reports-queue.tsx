"use client";

import {
  FilePenLine,
  FileSignature,
  Hourglass,
  Info,
  Plus,
  Search,
  Send,
  Zap,
  CircleCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AiMark } from "@/components/ai/marks";
import { PageTitle } from "@/components/ui/page-title";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import {
  purposes,
  reportTemplates,
  reportTypes,
  type EpisodeRow,
  type ReportRow,
} from "@/lib/live/progress";
import { ErrorNote, Skeleton } from "./bits";
import { dayOnly } from "./ops-bits";

type Stage = "write" | "sign" | "send" | "sent" | "waiting";

type Item = {
  key: string;
  stage: Stage;
  type: string;
  patient: string;
  detail: string;
  builtFrom: string;
  due: string;
  dueNote: string;
  late: boolean;
  to: string;
  href: string | null;
  action: string;
  report: ReportRow | null;
};

const stageOf = (r: ReportRow): Stage | null =>
  r.status === "In Review"
    ? "sign"
    : r.status === "Signed"
      ? "send"
      : r.status === "Released"
        ? "sent"
        : r.status === "Requested" || r.status === "Draft" || r.status === "Changes Requested"
          ? "write"
          : null;

const stageTag: Record<Stage, { label: string; tone: TagTone }> = {
  write: { label: "To write", tone: "available" },
  sign: { label: "To sign", tone: "watch" },
  send: { label: "Ready to send", tone: "healthy" },
  sent: { label: "Sent", tone: "healthy" },
  waiting: { label: "Waiting", tone: "neutral" },
};

const pills = [
  { id: "open", label: "Open" },
  { id: "write", label: "To write" },
  { id: "sign", label: "To sign" },
  { id: "send", label: "Ready to send" },
  { id: "waiting", label: "Waiting" },
  { id: "sent", label: "Sent" },
] as const;

type PillId = (typeof pills)[number]["id"];

const BASE = "/therapist/progress";

function itemOf(r: ReportRow): Item | null {
  const stage = stageOf(r);
  if (!stage) return null;
  return {
    key: r.id,
    stage,
    type: r.type,
    patient: r.participant,
    detail: r.discipline,
    builtFrom: r.gaps > 0 ? `${r.gaps} gap${r.gaps === 1 ? "" : "s"} to fill` : "Signed notes",
    due: r.dueAt,
    dueNote: r.overdue ? "overdue" : "",
    late: r.overdue,
    to: r.purpose,
    href: `${BASE}/reports/${r.id}`,
    action:
      stage === "sign"
        ? "Review & sign"
        : stage === "send"
          ? "Send"
          : stage === "sent"
            ? "Open"
            : r.status === "Requested"
              ? "Start draft"
              : "Continue",
    report: r,
  };
}

/** A course of care with no report yet: the report starts by itself when the review is done. */
function waitingOf(e: EpisodeRow): Item {
  return {
    key: `w-${e.id}`,
    stage: "waiting",
    type: "Progress report",
    patient: e.participant,
    detail: e.service,
    builtFrom: e.reviewDue ? "Plan review" : "Next visit",
    due: e.reviewDue ?? "",
    dueNote: "after review",
    late: false,
    to: "Funder, through admin",
    href: null,
    action: "Waiting",
    report: null,
  };
}

function Stat({
  icon: Icon,
  tint,
  figure,
  label,
  sub,
}: {
  icon: LucideIcon;
  tint: string;
  figure: string;
  label: string;
  sub: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-4">
      <span className={cn("flex size-12 flex-none items-center justify-center rounded-card", tint)}>
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-h2 leading-none font-bold">{figure}</p>
        <p className="mt-1 text-body font-semibold text-ink-900">{label}</p>
        <p className="text-small text-ink-500">{sub}</p>
      </div>
    </div>
  );
}

function Row({ item, selected, onPick }: { item: Item; selected: boolean; onPick: () => void }) {
  const tag = stageTag[item.stage];
  const waiting = item.stage === "waiting";
  return (
    <div
      onClick={onPick}
      className={cn(
        "grid cursor-pointer grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_auto] items-center gap-4 border-t border-border px-4 py-3",
        selected && "bg-accent-tint/50 shadow-[inset_3px_0_0_var(--color-accent-fill)]",
      )}
    >
      <div className="min-w-0">
        <p className="text-body font-semibold text-ink-900">{item.type}</p>
        <p className="text-small text-ink-500">{item.detail}</p>
      </div>
      <div className="min-w-0">
        <p className="text-body font-semibold text-ink-900">{item.patient}</p>
      </div>
      <p className="text-small text-ink-700">{item.builtFrom}</p>
      <div>
        <p className={cn("text-body font-semibold", item.late ? "text-over" : "text-ink-900")}>
          {item.due && !waiting ? dayOnly(item.due) : "After review"}
        </p>
        {item.dueNote && !waiting && <p className="text-small text-over">{item.dueNote}</p>}
      </div>
      <div className="min-w-0">
        <Tag tone={tag.tone}>{tag.label}</Tag>
        <p className="mt-1 truncate text-small text-ink-500">→ {item.to}</p>
      </div>
      <div className="flex justify-end">
        {item.href ? (
          <ButtonLink
            href={item.href}
            size="sm"
            variant={item.stage === "sign" ? "primary" : "secondary"}
          >
            {item.action}
          </ButtonLink>
        ) : (
          <span className="inline-flex h-8 items-center rounded-control bg-sunken px-3 text-small font-semibold text-ink-500">
            Waiting
          </span>
        )}
      </div>
    </div>
  );
}

function GroupHead({
  icon: Icon,
  label,
  note,
}: {
  icon: LucideIcon;
  label: string;
  note?: string;
}) {
  return (
    <div className="flex items-center gap-2 border-t border-border bg-sunken px-4 py-2.5 text-body">
      <Icon className="size-4 text-ink-700" aria-hidden="true" />
      <span className="font-semibold text-ink-900">{label}</span>
      {note && <span className="text-ink-500">· {note}</span>}
    </div>
  );
}

/** The therapist's Reports page: what to write, sign and send, and what is waiting on a visit. */
export function ReportsQueue({ onNew }: { onNew: () => void }) {
  const { data, error, loading, reload } = useResource<{
    episodes: EpisodeRow[];
    reports: ReportRow[];
  }>("/api/care/progress", (e) => e.type === "care");
  const clock = useNow();
  const [pill, setPill] = useState<PillId>("open");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [recipient, setRecipient] = useState("");
  const [due, setDue] = useState("");
  const [picked, setPicked] = useState("");

  const all = useMemo(() => {
    if (!data) return [];
    const reports = data.reports.flatMap((r) => itemOf(r) ?? []);
    const withReport = new Set(data.reports.map((r) => r.episodeId));
    const waiting = data.episodes
      .filter((e) => !withReport.has(e.id) && e.reportStatus === "No report")
      .map(waitingOf);
    return [...reports, ...waiting].sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  }, [data]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data || clock === null) return <Skeleton className="h-[760px]" />;

  const count = (s: Stage) => all.filter((i) => i.stage === s).length;
  const needs = (i: Item) => i.stage === "write" || i.stage === "sign" || i.stage === "send";
  const query = q.trim().toLowerCase();
  const weekEnd = clock + 7 * 86_400_000;
  const shown = all.filter(
    (i) =>
      (pill === "open" ? i.stage !== "sent" : i.stage === pill) &&
      (!type || i.type === type) &&
      (!recipient || i.to === recipient) &&
      (!due ||
        (due === "late"
          ? i.late
          : due === "week" && i.due && new Date(i.due).getTime() < weekEnd)) &&
      (!query || `${i.patient} ${i.type}`.toLowerCase().includes(query)),
  );
  const needsYou = shown.filter(needs);
  const waiting = shown.filter((i) => i.stage === "waiting");
  const sent = shown.filter((i) => i.stage === "sent");
  const current = shown.find((i) => i.key === picked && i.report) ?? shown.find((i) => i.report);
  const toSign = all.find((i) => i.stage === "sign");
  const toDraft = all.find((i) => i.stage === "write" && i.report?.status === "Requested");
  const next = (s: Stage) => all.find((i) => i.stage === s);
  const nextDue = (s: Stage) => {
    const n = next(s);
    return n?.due ? `due ${dayOnly(n.due)}` : "nothing open";
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageTitle className="text-title font-bold text-ink-900">Reports</PageTitle>
          <p className="mt-1 text-small text-ink-500">
            Assessment, progress, discharge and school reports · built from your signed notes
          </p>
        </div>
        <Button variant="primary" onClick={onNew}>
          <Plus className="size-4" aria-hidden="true" /> New report
        </Button>
      </header>

      <div className="kpi-row">
        <Stat
          icon={FilePenLine}
          tint="bg-available-bg text-available"
          figure={String(count("write"))}
          label="To write"
          sub={nextDue("write")}
        />
        <Stat
          icon={FileSignature}
          tint="bg-watch-bg text-watch"
          figure={String(count("sign"))}
          label="To sign"
          sub={nextDue("sign")}
        />
        <Stat
          icon={Send}
          tint="bg-healthy-bg text-healthy"
          figure={String(count("send"))}
          label="Ready to send"
          sub={nextDue("send")}
        />
        <Stat
          icon={Hourglass}
          tint="bg-sunken text-ink-700"
          figure={String(count("waiting"))}
          label="Waiting"
          sub="on a visit or note"
        />
        <Stat
          icon={CircleCheck}
          tint="bg-available-bg text-available"
          figure={String(count("sent"))}
          label="Sent"
          sub="released to recipients"
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3">
            <label className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-control border border-border-strong px-3 text-small text-ink-500">
              <Search className="size-4" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search patient or report"
                aria-label="Search patient or report"
                className="w-full bg-transparent text-ink-900 outline-none placeholder:text-ink-500"
              />
            </label>
            <Select
              chip
              aria-label="Report type"
              prefix="Report type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All</option>
              {reportTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
            <Select
              chip
              aria-label="Due date"
              prefix="Due"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            >
              <option value="">Any</option>
              <option value="late">Overdue</option>
              <option value="week">Next 7 days</option>
            </Select>
            <Select
              chip
              aria-label="Recipient"
              prefix="Recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            >
              <option value="">Any</option>
              {purposes.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pills.map((p) => {
              const n =
                p.id === "open"
                  ? all.filter((i) => i.stage !== "sent").length
                  : count(p.id as Stage);
              const on = pill === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPill(p.id)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full border px-4 text-small font-semibold",
                    on
                      ? "border-select bg-select text-on-select"
                      : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                  )}
                >
                  {p.label}
                  {p.id !== "sent" && <span className="ml-1.5">{n}</span>}
                </button>
              );
            })}
            <span className="ml-auto text-small text-ink-500">
              Sort <b className="text-ink-900">Due</b>
            </span>
          </div>

          <div className="overflow-hidden rounded-card border border-border bg-surface">
            <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_auto] gap-4 bg-sunken px-4 py-2.5 label-caps text-ink-500">
              <span>Report</span>
              <span>Patient</span>
              <span>Built from</span>
              <span>Due</span>
              <span>Status · To</span>
              <span className="w-24" />
            </div>
            {needsYou.length > 0 && (
              <>
                <GroupHead icon={Zap} label={`Needs you · ${needsYou.length}`} />
                {needsYou.map((i) => (
                  <Row
                    key={i.key}
                    item={i}
                    selected={current?.key === i.key}
                    onPick={() => setPicked(i.key)}
                  />
                ))}
              </>
            )}
            {waiting.length > 0 && (
              <>
                <GroupHead
                  icon={Hourglass}
                  label={`Waiting · ${waiting.length}`}
                  note="starts by itself when the visit or note is done"
                />
                {waiting.map((i) => (
                  <Row key={i.key} item={i} selected={false} onPick={() => undefined} />
                ))}
              </>
            )}
            {sent.length > 0 && (
              <>
                <GroupHead icon={CircleCheck} label={`Sent · ${sent.length}`} />
                {sent.map((i) => (
                  <Row
                    key={i.key}
                    item={i}
                    selected={current?.key === i.key}
                    onPick={() => setPicked(i.key)}
                  />
                ))}
              </>
            )}
            {shown.length === 0 && (
              <p className="border-t border-border px-4 py-10 text-center text-small text-ink-500">
                No reports match these filters.
              </p>
            )}
            <p className="border-t border-border px-4 py-3 text-small text-ink-500">
              On the Clinical page, assessment and discharge reports are counted under Assessments
              and Discharges.
            </p>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="text-section font-semibold">Preview</h2>
            {current?.report ? (
              <>
                <div className="mt-3 rounded-card border border-border p-4">
                  <p className="text-small font-semibold text-ink-900">Medisense Allied Health</p>
                  <div className="my-2 h-0.5 bg-accent-fill" />
                  <p className="text-body font-semibold text-ink-900">{current.type}</p>
                  <p className="text-small text-ink-700">
                    Patient: <b>{current.patient}</b> · {current.detail}
                  </p>
                  <p className="text-small text-ink-700">
                    Due {dayOnly(current.due)} · version {current.report.version}
                  </p>
                  {(reportTemplates[current.report.type] ?? []).map((s) => (
                    <div key={s.key} className="mt-3">
                      <p className="label-caps text-accent">{s.title}</p>
                      <div className="mt-1 h-2 w-full rounded-full bg-sunken" />
                    </div>
                  ))}
                  <p className="mt-4 border-t border-dashed border-border pt-2 text-caption text-ink-500">
                    Signature added when signed
                  </p>
                </div>
                {current.href && (
                  <div className="mt-3">
                    <ButtonLink href={current.href} size="sm" variant="primary">
                      {current.action}
                    </ButtonLink>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-2 text-small text-ink-500">Choose a report to preview it.</p>
            )}
          </section>

          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="text-section font-semibold">Goes to</h2>
            <ul className="mt-2 divide-y divide-border text-small">
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <b className="block text-body text-ink-900">Admin team</b>
                  <span className="text-ink-500">checks and sends to the funder</span>
                </span>
                <b className="text-ink-700">after sign</b>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <b className="block text-body text-ink-900">{current?.to ?? "Recipient"}</b>
                  <span className="text-ink-500">named on the report</span>
                </span>
                <b className="text-ink-700">by admin</b>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <b className="block text-body text-ink-900">{current?.patient ?? "Patient"}</b>
                  <span className="text-ink-500">copy on request</span>
                </span>
                <b className="text-ink-700">optional</b>
              </li>
            </ul>
          </section>

          <section className="rounded-card border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-section font-semibold">AI suggestions</h2>
              <span className="text-small text-ink-500">you decide</span>
            </div>
            <ul className="mt-2 divide-y divide-border">
              {toSign?.href && (
                <li className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <AiMark />
                    <p className="text-body font-semibold text-ink-900">
                      {toSign.patient}’s report is ready to sign
                    </p>
                    <p className="text-small text-ink-500">checked against the signed notes</p>
                  </div>
                  <ButtonLink href={toSign.href} size="sm" variant="primary">
                    Open
                  </ButtonLink>
                </li>
              )}
              {toDraft?.href && (
                <li className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <AiMark />
                    <p className="text-body font-semibold text-ink-900">
                      Pre-draft {toDraft.patient}’s report
                    </p>
                    <p className="text-small text-ink-500">nothing is saved until you open it</p>
                  </div>
                  <ButtonLink href={toDraft.href} size="sm" variant="secondary">
                    Draft
                  </ButtonLink>
                </li>
              )}
              {!toSign && !toDraft && (
                <li className="py-3 text-small text-ink-500">Nothing to suggest right now.</li>
              )}
            </ul>
          </section>

          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="flex items-center gap-2 text-section font-semibold">
              <Info className="size-4" aria-hidden="true" /> Rules
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-small text-ink-700">
              <li>Built from signed notes only</li>
              <li>Empty sections are not printed</li>
              <li>Template matches age and program</li>
              <li>Funder reports go through admin</li>
              <li>Signed reports are locked</li>
            </ul>
            <p className="mt-3 text-caption text-ink-500">
              Need the full list?{" "}
              <Link
                href={`${BASE}?tab=courses`}
                className="font-semibold text-accent hover:underline"
              >
                Courses of care
              </Link>
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
