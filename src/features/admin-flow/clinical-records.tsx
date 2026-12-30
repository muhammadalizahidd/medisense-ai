"use client";

import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CircleCheck,
  Download,
  Eye,
  FilePlus,
  Send,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { Tabs, useTab } from "@/components/ui/tabs";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import { useNow, useResource } from "@/lib/live/client";
import {
  auditKinds,
  clinicalCsv,
  clinicalRows,
  RECORD_GROUPS,
  RECORD_TABS,
  type AuditKind,
  type AuditRow,
  type ClinicalRow,
  type RecordTab,
  type RecordTone,
} from "@/lib/live/clinical-records";
import { csvCell } from "@/lib/live/csv";
import type { EpisodeRow, ReportRow } from "@/lib/live/progress";
import type { SessionRow } from "@/lib/live/sessions";
import type { PlanRow } from "@/lib/live/tplan";
import type { LiveEvent } from "@/lib/live/types";
import { act } from "./use-flow";
import { Chip, FlowHeader, Footnote, StageCard, td, th } from "./ui";

type Tab = RecordTab | "audit" | "progress";
const TABS = [
  ...RECORD_TABS.map((t) => ({ id: t.id as Tab, label: t.label })),
  { id: "audit" as Tab, label: "Audit log" },
  // Older links to the progress tab still land on the reports.
  { id: "progress" as Tab, label: "" },
];

const toneCls: Record<RecordTone, string> = {
  over: "bg-over-bg text-over",
  watch: "bg-watch-bg text-watch",
  healthy: "bg-healthy-bg text-healthy",
  available: "bg-available-bg text-available",
  neutral: "bg-sunken text-ink-700",
};

const onCare = (e: LiveEvent) => e.type === "care";
const day = (iso: string) =>
  iso
    ? new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso).toLocaleDateString("en-AU", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      })
    : "—";

function save(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Every clinical record across all patients, read live: statuses and signed work, never drafts. */
export function ClinicalRecords() {
  const [raw, setTab] = useTab(TABS, "assessments");
  const tab: RecordTab | "audit" = raw === "progress" ? "reports" : raw;
  const assessments = useResource<{ rows: AssessRow[] }>("/api/care/assessments", onCare);
  const plans = useResource<{ rows: PlanRow[] }>("/api/care/plans", onCare);
  const sessions = useResource<{ rows: SessionRow[] }>("/api/care/sessions", onCare);
  const progress = useResource<{ episodes: EpisodeRow[]; reports: ReportRow[] }>(
    "/api/care/progress",
    onCare,
  );
  const now = useNow();
  const lists = useMemo(
    () =>
      now
        ? clinicalRows(
            {
              assessments: assessments.data?.rows ?? [],
              plans: plans.data?.rows ?? [],
              sessions: sessions.data?.rows ?? [],
              episodes: progress.data?.episodes ?? [],
              reports: progress.data?.reports ?? [],
            },
            now,
          )
        : null,
    [assessments.data, plans.data, sessions.data, progress.data, now],
  );
  const source = {
    assessments,
    plans,
    sessions,
    reviews: progress,
    discharges: progress,
    reports: progress,
  };
  const current = tab === "audit" ? null : source[tab];
  return (
    <div className="space-y-5">
      <FlowHeader
        title="Clinical records"
        sub={
          tab === "audit"
            ? "Everything done to a patient's record: who, what and when."
            : tab === "sessions"
              ? "Sessions from the last 4 weeks and the next 2. Admin sees their status, never the note."
              : "Every record across all patients. Admin sees status and signed work, never drafts."
        }
      />
      <Tabs
        tabs={TABS.filter((t) => t.label).map((t) => ({
          ...t,
          count:
            t.id !== "audit" && t.id !== "progress" && source[t.id].data
              ? lists?.[t.id].length
              : undefined,
        }))}
        value={tab}
        onChange={setTab}
        label="Record types"
      />
      {tab === "audit" ? (
        <AuditLog />
      ) : current?.error && !current.data ? (
        <ErrorNote message={current.error} onRetry={current.reload} />
      ) : !current?.data || !lists ? (
        <Skeleton className="h-150" />
      ) : (
        <RecordList key={tab} tab={tab} all={lists[tab]} />
      )}
    </div>
  );
}

function RecordList({ tab, all }: { tab: RecordTab; all: ClinicalRow[] }) {
  const meta = RECORD_TABS.find((t) => t.id === tab);
  const groups = RECORD_GROUPS[tab];
  const [group, setGroup] = useState("all");
  const [q, setQ] = useState("");
  const [therapist, setTherapist] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [sample, setSample] = useState<string[] | null>(null);
  const text = q.trim().toLowerCase();
  const rows = all.filter((r) =>
    sample
      ? sample.includes(r.id)
      : (group === "all" || r.group === group) &&
        (!therapist || r.therapist === therapist) &&
        (!discipline || r.discipline === discipline) &&
        (!text ||
          `${r.patient} ${r.mrn} ${r.therapist} ${r.title} ${r.sub}`.toLowerCase().includes(text)),
  );
  const { rows: page, pager } = usePaged(rows);
  const names = [...new Set(all.map((r) => r.therapist).filter(Boolean))].sort();
  const disciplines = [...new Set(all.map((r) => r.discipline).filter(Boolean))].sort();
  const label = meta?.label ?? "Records";
  const log = (kind: string, record: string, detail: string) =>
    act({ type: "record.action", kind, patient: "All patients", record, detail }, { quiet: true });
  const pick = () => {
    const signed = all.filter((r) => r.tone === "healthy");
    // Three at random, so the same records aren't checked every time.
    const chosen = signed
      .map((r) => ({ r, by: Math.random() }))
      .sort((a, b) => a.by - b.by)
      .slice(0, 3)
      .map((x) => x.r);
    setSample(chosen.map((r) => r.id));
    void act(
      {
        type: "record.action",
        kind: "view",
        patient: `${chosen.length} patients`,
        record: `Audit sample · ${label}`,
        detail: chosen.map((r) => r.patient).join(", ") || "Nothing signed yet",
      },
      { quiet: true },
    );
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Search records"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Patient, MRN, therapist or number"
          className="w-72 max-w-full"
        />
        <Select
          chip
          prefix="Therapist"
          value={therapist}
          onChange={(e) => setTherapist(e.target.value)}
        >
          <option value="">Everyone</option>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
        <Select
          chip
          prefix="Service"
          value={discipline}
          onChange={(e) => setDiscipline(e.target.value)}
        >
          <option value="">All</option>
          {disciplines.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
        <span className="ml-auto flex flex-wrap gap-2">
          <Button
            disabled={!rows.length}
            onClick={() => {
              void log("export", `${label} list`, `${rows.length} rows · no note text`);
              save(
                `${label.toLowerCase().replace(/ /g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`,
                clinicalCsv(rows),
              );
            }}
          >
            <Download className="size-4" aria-hidden="true" />
            Export list
          </Button>
          <Button disabled={!all.some((r) => r.tone === "healthy")} onClick={pick}>
            <ShieldCheck className="size-4" aria-hidden="true" />
            Audit sample
          </Button>
        </span>
      </div>
      {sample ? (
        <p className="flex flex-wrap items-center gap-3 rounded-card bg-available-bg px-4 py-3 text-small font-semibold text-available">
          {sample.length} signed records picked at random to check. The pick is in the audit log.
          <button
            type="button"
            className="inline-flex min-h-8 cursor-pointer items-center gap-1 underline"
            onClick={() => setSample(null)}
          >
            <X className="size-4" aria-hidden="true" />
            Show all records
          </button>
        </p>
      ) : (
        groups.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
            <Chip active={group === "all"} onClick={() => setGroup("all")} count={all.length}>
              All
            </Chip>
            {groups.map((g) => {
              const n = all.filter((r) => r.group === g.id).length;
              return (
                <Chip
                  key={g.id}
                  active={group === g.id}
                  onClick={() => setGroup(g.id)}
                  count={n}
                  tone={g.alert && n > 0 ? "over" : undefined}
                >
                  {g.label}
                </Chip>
              );
            })}
          </div>
        )
      )}
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-200 border-collapse text-small">
          <thead>
            <tr>
              <th className={th}>Patient</th>
              <th className={th}>{meta?.noun}</th>
              <th className={th}>Therapist</th>
              {meta?.date && <th className={th}>{meta.date}</th>}
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {page.map((r) => (
              <Row key={r.id} r={r} dated={!!meta?.date} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                  {all.length ? "Nothing matches these filters." : `No ${label.toLowerCase()} yet.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager {...pager} />
      <Footnote left="What needs attention comes first" right="Opening a record is logged" />
    </div>
  );
}

function Row({ r, dated }: { r: ClinicalRow; dated: boolean }) {
  return (
    <tr className="border-t border-border hover:bg-sunken/60">
      <td className={td}>
        {r.patientHref ? (
          <Link
            href={r.patientHref}
            className="block text-body font-semibold text-ink-900 hover:text-accent"
          >
            {r.patient}
          </Link>
        ) : (
          <b className="block text-body text-ink-900">{r.patient}</b>
        )}
        {r.mrn && <span className="font-mono text-caption text-ink-500">{r.mrn}</span>}
      </td>
      <td className={td}>
        {r.href ? (
          <Link href={r.href} className="block font-semibold text-ink-900 hover:text-accent">
            {r.title}
          </Link>
        ) : (
          <b className="block text-ink-900">{r.title}</b>
        )}
        <span className="text-ink-500">{r.sub}</span>
      </td>
      <td className={cn(td, "text-ink-900")}>{r.therapist || "—"}</td>
      {dated && <td className={cn(td, "whitespace-nowrap text-ink-900")}>{day(r.at)}</td>}
      <td className={td}>
        <span
          className={cn(
            "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
            toneCls[r.tone],
          )}
        >
          {r.status}
        </span>
      </td>
    </tr>
  );
}

const auditLook: Record<AuditKind, { icon: LucideIcon; tone: string }> = {
  Signed: { icon: CircleCheck, tone: "text-healthy" },
  Exported: { icon: Download, tone: "text-ink-900" },
  Shared: { icon: Send, tone: "text-available" },
  Viewed: { icon: Eye, tone: "text-ink-500" },
  Reminded: { icon: Bell, tone: "text-watch" },
  Escalated: { icon: AlertTriangle, tone: "text-over" },
  Created: { icon: FilePlus, tone: "text-ink-900" },
  Changed: { icon: CalendarClock, tone: "text-ink-900" },
};

function AuditLog() {
  const [days, setDays] = useState<"7" | "30">("7");
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const [action, setAction] = useState("");
  const [unusual, setUnusual] = useState(false);
  const { data, error, reload } = useResource<{ rows: AuditRow[] }>(
    `/api/care/records/audit?days=${days}`,
    onCare,
  );
  const all = data?.rows ?? [];
  const text = q.trim().toLowerCase();
  const shown = all.filter(
    (e) =>
      (!who || e.who === who) &&
      (!action || e.action === action) &&
      (!unusual || e.unusual) &&
      (!text || `${e.who} ${e.patient} ${e.what}`.toLowerCase().includes(text)),
  );
  const { rows, pager } = usePaged(shown);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-150" />;
  const count = (k: AuditKind) => all.filter((e) => e.action === k).length;
  const odd = all.filter((e) => e.unusual).length;
  const people = [...new Set(all.map((e) => e.who))].sort();
  const cards = [
    { label: `Events in ${days} days`, value: all.length, sub: "all records", tone: "neutral" },
    { label: "Signed", value: count("Signed"), sub: "notes, reports, plans", tone: "healthy" },
    {
      label: "Shared or sent",
      value: count("Shared"),
      sub: "to families and others",
      tone: "available",
    },
    { label: "Records opened", value: count("Viewed"), sub: "by any staff", tone: "neutral" },
  ] as const;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {cards.map((c) => (
          <StageCard key={c.label} {...c} />
        ))}
        <StageCard
          label="Unusual activity"
          value={odd}
          sub="found by a rule"
          tone="watch"
          active={unusual}
          onClick={() => setUnusual(!unusual)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Search the audit log"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Patient, person or record"
          className="w-72 max-w-full"
        />
        <Select
          chip
          prefix="Period"
          value={days}
          onChange={(e) => setDays(e.target.value === "30" ? "30" : "7")}
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </Select>
        <Select chip prefix="Who" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Anyone</option>
          {people.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <Select chip prefix="Action" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Any</option>
          {auditKinds.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <Button
          className="ml-auto"
          disabled={!shown.length}
          onClick={() => {
            void act(
              {
                type: "record.action",
                kind: "export",
                patient: "All patients",
                record: "Audit log",
                detail: `Last ${days} days · ${shown.length} events`,
              },
              { quiet: true },
            );
            save(
              `audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
              [
                ["When", "Who", "Role", "Action", "Details", "Patient", "Unusual"],
                ...shown.map((e) => [
                  e.at,
                  e.who,
                  e.role,
                  e.action,
                  e.what,
                  e.patient,
                  e.unusual ?? "",
                ]),
              ]
                .map((l) => l.map(csvCell).join(","))
                .join("\r\n"),
            );
          }}
        >
          <Download className="size-4" aria-hidden="true" />
          Export log
        </Button>
      </div>
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-200 border-collapse text-small">
          <thead>
            <tr>
              <th className={th}>When</th>
              <th className={th}>Who</th>
              <th className={th}>Action</th>
              <th className={th}>Details</th>
              <th className={th}>Patient</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const look = auditLook[e.action];
              const Icon = e.unusual ? AlertTriangle : look.icon;
              return (
                <tr key={e.id} className={cn("border-t border-border", e.unusual && "bg-watch-bg")}>
                  <td className={cn(td, "whitespace-nowrap")}>
                    <b className="block text-ink-900">
                      {new Date(e.at).toLocaleTimeString("en-AU", {
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: "Australia/Brisbane",
                      })}
                    </b>
                    <span className="text-ink-500">{day(e.at)}</span>
                  </td>
                  <td className={td}>
                    <b className="block text-ink-900">{e.who}</b>
                    <span className="text-ink-500">{e.role}</span>
                  </td>
                  <td className={td}>
                    <span
                      className={cn(
                        "flex items-center gap-1.5 font-semibold",
                        e.unusual ? "text-watch" : look.tone,
                      )}
                    >
                      <Icon className="size-4 flex-none" aria-hidden="true" />
                      {e.action}
                    </span>
                  </td>
                  <td className={cn(td, "text-ink-700")}>
                    {e.what}
                    {e.unusual && <b className="block text-watch">{e.unusual}</b>}
                  </td>
                  <td className={cn(td, "text-ink-900")}>
                    {e.patientHref ? (
                      <Link href={e.patientHref} className="font-semibold hover:text-accent">
                        {e.patient}
                      </Link>
                    ) : (
                      e.patient
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                  No events match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager {...pager} />
      <Footnote
        left="Events can't be edited or deleted"
        right="Kept for as long as the clinical record"
      />
    </div>
  );
}
