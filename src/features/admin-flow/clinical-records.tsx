"use client";

import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CircleCheck,
  Download,
  Eye,
  FilePlus,
  Send,
  ShieldAlert,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Tabs, useTab } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  AUDIT_BASE,
  RECORD_GROUPS,
  RECORD_TABS,
  recordRows,
  therapistName,
  type RecordRow,
  type RecordTab,
  type RecordTone,
} from "@/lib/admin-flow/records";
import { clock, dayRelative, dayShort } from "@/lib/admin-flow/time";
import { PROGRAMS, type AuditEvent, type FlowState } from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { Chip, Footnote, FlowProgram, FlowScreen, StageCard, td, th } from "./ui";

type Tab = RecordTab | "audit";

export function ClinicalRecords() {
  return <FlowScreen>{(state) => <Records state={state} />}</FlowScreen>;
}

const TABS = [
  ...RECORD_TABS.map((t) => ({ id: t.id as Tab, label: t.label, count: t.total })),
  { id: "audit" as Tab, label: "Audit log" },
  // Older links to the clinical work tabs still land on the right list.
  { id: "progress" as Tab, label: "" },
];

const toneCls: Record<RecordTone, string> = {
  over: "bg-over-bg text-over",
  watch: "bg-watch-bg text-watch",
  healthy: "bg-healthy-bg text-healthy",
  available: "bg-available-bg text-available",
  neutral: "bg-sunken text-ink-700",
};

function Records({ state }: { state: FlowState }) {
  const [raw, setTab] = useTab(TABS, "assessments");
  const tab: Tab = (raw as string) === "progress" ? "reports" : raw;
  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/oversight" className="font-semibold text-accent">
          Clinical oversight
        </Link>
        <span className="text-ink-500"> › Clinical records</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-h1-compact font-bold text-ink-900">Clinical records</h1>
          <p className="mt-1 text-body text-ink-700">
            {tab === "audit"
              ? "Every action on a clinical record: who did what, to which record, and when."
              : "Every assessment, plan, session, review, discharge and report across all patients. Admin sees status and signed documents only, never note text or drafts."}
          </p>
        </div>
        {tab !== "audit" && <HeaderActions state={state} tab={tab} />}
      </header>
      <Tabs tabs={TABS.filter((t) => t.label)} value={tab} onChange={setTab} label="Record types" />
      {tab === "audit" ? (
        <AuditLog key="audit" state={state} />
      ) : (
        <RecordList key={tab} state={state} tab={tab} />
      )}
    </div>
  );
}

function HeaderActions({ state, tab }: { state: FlowState; tab: RecordTab }) {
  const label = RECORD_TABS.find((t) => t.id === tab)?.label ?? "";
  return (
    <div className="flex gap-2">
      <Button
        onClick={() =>
          void act({
            type: "record.action",
            kind: "export",
            patient: "All patients",
            record: `${label} list`,
            detail: "Status list · no note text",
          })
        }
      >
        <Download className="size-4" aria-hidden="true" />
        Export list
      </Button>
      <Button
        onClick={() => {
          const signed = recordRows(state, tab)
            .filter((r) => r.tone === "healthy")
            .slice(0, 3);
          void act(
            {
              type: "record.action",
              kind: "view",
              patient: `${signed.length} patients`,
              record: `Audit sample · ${label}`,
              detail: signed.map((r) => r.id).join(", ") || "—",
            },
            { quiet: true },
          );
          toast("Audit sample picked", {
            detail: `${signed.map((r) => `${r.id} · ${r.patient}`).join(" · ") || "No signed records"}. Recorded in the audit log.`,
          });
        }}
      >
        <ShieldCheck className="size-4" aria-hidden="true" />
        Audit sample
      </Button>
    </div>
  );
}

function RecordList({ state, tab }: { state: FlowState; tab: RecordTab }) {
  const meta = RECORD_TABS.find((t) => t.id === tab);
  const groups = RECORD_GROUPS[tab];
  const [group, setGroup] = useState("all");
  const [q, setQ] = useState("");
  const [therapist, setTherapist] = useState("");
  const [program, setProgram] = useState("");
  const [days, setDays] = useState("");
  const all = recordRows(state, tab);
  const rows = all.filter(
    (r) =>
      (group === "all" || r.group === group) &&
      (!therapist || r.therapistId === therapist) &&
      (!program || r.program === program) &&
      (!days || r.d >= -Number(days)) &&
      (!q ||
        `${r.patient} ${r.id} ${therapistName(state, r.therapistId)} ${r.title}`
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  const therapists = [...new Set(all.map((r) => r.therapistId))];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Search records"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Patient, therapist or record ID"
          className="w-72"
        />
        <Chip active={group === "all"} onClick={() => setGroup("all")} count={meta?.total}>
          All
        </Chip>
        {groups.map((g) => (
          <Chip
            key={g.id}
            active={group === g.id}
            onClick={() => setGroup(g.id)}
            count={g.count}
            tone={g.alert ? "over" : undefined}
          >
            {g.label}
          </Chip>
        ))}
        <span className="ml-auto flex flex-wrap gap-2">
          <Select
            chip
            prefix="Therapist"
            value={therapist}
            onChange={(e) => setTherapist(e.target.value)}
          >
            <option value="">Everyone</option>
            {therapists.map((id) => (
              <option key={id} value={id}>
                {therapistName(state, id)}
              </option>
            ))}
          </Select>
          <Select
            chip
            prefix="Program"
            value={program}
            onChange={(e) => setProgram(e.target.value)}
          >
            <option value="">All</option>
            {PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select chip prefix="Date" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="">Any time</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </Select>
        </span>
      </div>
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-240 border-collapse text-small">
          <thead>
            <tr>
              <th className={th}>Patient</th>
              <th className={th}>{meta?.noun}</th>
              <th className={th}>Therapist</th>
              <th className={th}>{tab === "reports" ? "Due or written" : "Visit"}</th>
              <th className={th}>Status</th>
              <th className={th}>Signed · co-signed</th>
              <th className={th}>Shared with</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.id} state={state} r={r} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-ink-500">
                  Nothing matches these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Footnote
        left={`Showing ${rows.length} of ${(group === "all" ? meta?.total : groups.find((g) => g.id === group)?.count)?.toLocaleString("en-AU")} · sorted by needs attention first`}
        right="Read only · every view and download is recorded"
      />
    </div>
  );
}

function Row({ state, r }: { state: FlowState; r: RecordRow }) {
  const href =
    r.patientId && state.patients.some((p) => p.id === r.patientId)
      ? `/care/records/${r.patientId}`
      : null;
  return (
    <tr className="border-t border-border hover:bg-sunken/60">
      <td className={td}>
        {href ? (
          <Link
            href={href}
            className="block text-body font-semibold text-ink-900 hover:text-accent"
          >
            {r.patient}
          </Link>
        ) : (
          <b className="block text-body text-ink-900">{r.patient}</b>
        )}
        <span className="mt-1 inline-block">
          <FlowProgram program={r.program} />
        </span>
      </td>
      <td className={td}>
        <b className="block text-ink-900">{r.title}</b>
        <span className="text-ink-500">
          {r.sub} · <span className="font-mono">{r.id}</span>
        </span>
      </td>
      <td className={cn(td, "text-ink-900")}>{therapistName(state, r.therapistId)}</td>
      <td className={cn(td, "whitespace-nowrap text-ink-900")}>{dayShort(r.d)}</td>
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
      <td className={cn(td, "font-semibold whitespace-pre-line text-ink-900")}>{r.signed}</td>
      <td className={cn(td, "whitespace-pre-line text-ink-500")}>{r.shared}</td>
    </tr>
  );
}

const actionLook: Record<string, LucideIcon> = {
  Downloaded: Download,
  "Created draft": FilePlus,
  Reviewed: ShieldCheck,
  "Requested change": CalendarClock,
  "Marked attended": Check,
  Exported: Download,
  Viewed: Eye,
  Created: ShieldAlert,
  "Co-signed": CircleCheck,
  Signed: CircleCheck,
  Sent: Send,
  Reminded: Bell,
  Escalated: AlertTriangle,
};
const actionTone: Record<AuditEvent["tone"], string> = {
  neutral: "text-ink-900",
  healthy: "text-healthy",
  available: "text-available",
  over: "text-over",
  watch: "text-watch",
  muted: "text-ink-500",
};

function AuditLog({ state }: { state: FlowState }) {
  const [q, setQ] = useState("");
  const [range, setRange] = useState<7 | 30>(7);
  const [who, setWho] = useState("");
  const [action, setAction] = useState("");
  const [kind, setKind] = useState("");
  const [unusual, setUnusual] = useState(false);
  const events = [...state.audit].sort((a, b) => b.d - a.d || b.min - a.min);
  const count = (re: RegExp) => events.filter((e) => re.test(e.action)).length;
  const unusualCount = events.filter((e) => e.unusual).length;
  const people = [...new Set(events.map((e) => e.who))];
  const actions = [...new Set(events.map((e) => e.action))];
  const kinds = [...new Set(events.map((e) => e.record.split(" ")[0] ?? ""))];
  const shown = events.filter(
    (e) =>
      e.d >= -range &&
      (!who || e.who === who) &&
      (!action || e.action === action) &&
      (!kind || e.record.startsWith(kind)) &&
      (!unusual || e.unusual) &&
      (!q || `${e.who} ${e.patient} ${e.record}`.toLowerCase().includes(q.toLowerCase())),
  );
  const total = AUDIT_BASE.events + events.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Search the audit log"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Patient, person or record ID"
          className="w-72"
        />
        <Chip active={range === 7} onClick={() => setRange(range === 7 ? 30 : 7)}>
          Last {range} days
        </Chip>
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
          {actions.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <Select chip prefix="Record type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Any</option>
          {kinds.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <Chip
          active={unusual}
          onClick={() => setUnusual(!unusual)}
          count={unusualCount}
          tone="over"
        >
          Unusual only
        </Chip>
        <Button
          className="ml-auto"
          onClick={() =>
            void act({
              type: "record.action",
              kind: "export",
              patient: "All patients",
              record: "Audit log",
              detail: `Last ${range} days`,
            })
          }
        >
          <Download className="size-4" aria-hidden="true" />
          Export log
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StageCard
          label={`Events · ${range} days`}
          value={total.toLocaleString("en-AU")}
          sub="all records"
          tone="neutral"
        />
        <StageCard
          label="Signed or co-signed"
          value={AUDIT_BASE.signed + count(/signed/i)}
          sub="notes, reports, plans"
          tone="healthy"
        />
        <StageCard
          label="Shared or sent"
          value={AUDIT_BASE.shared + count(/^Sent/)}
          sub="to families, GPs, funders"
          tone="available"
        />
        <StageCard
          label="Viewed by admin"
          value={AUDIT_BASE.viewed + count(/^Viewed/)}
          sub="read only"
          tone="neutral"
        />
        <StageCard
          label="Unusual activity"
          value={unusualCount}
          sub="bulk export to check"
          tone="watch"
          active={unusual}
          onClick={() => setUnusual(!unusual)}
        />
      </div>
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-240 border-collapse text-small">
          <thead>
            <tr>
              <th className={th}>When</th>
              <th className={th}>Who</th>
              <th className={th}>Action</th>
              <th className={th}>Record</th>
              <th className={th}>Patient</th>
              <th className={th}>Details</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => {
              const Icon = e.unusual ? AlertTriangle : (actionLook[e.action] ?? Eye);
              return (
                <tr
                  key={e.id}
                  className={cn(
                    "border-t border-border",
                    e.unusual && "bg-watch-bg/50 shadow-[inset_4px_0_0_var(--color-watch-dot)]",
                  )}
                >
                  <td className={td}>
                    <b className="block text-ink-900">{clock(e.min)}</b>
                    <span className="text-ink-500">{dayRelative(e.d)}</span>
                  </td>
                  <td className={td}>
                    <b className="block text-ink-900">{e.who}</b>
                    <span className="text-ink-500">{e.role}</span>
                  </td>
                  <td className={td}>
                    <span
                      className={cn(
                        "flex items-center gap-1.5 font-semibold",
                        e.unusual ? "text-watch" : actionTone[e.tone],
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {e.action}
                    </span>
                  </td>
                  <td className={cn(td, "font-semibold text-ink-900")}>{e.record}</td>
                  <td className={cn(td, "text-ink-900")}>{e.patient}</td>
                  <td className={cn(td, "text-ink-700")}>{e.details}</td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-ink-500">
                  No events match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Footnote
        left={`Showing ${shown.length} of ${total.toLocaleString("en-AU")} events in the last ${range} days · events can't be edited or deleted`}
        right="Kept for as long as the clinical record"
      />
    </div>
  );
}
