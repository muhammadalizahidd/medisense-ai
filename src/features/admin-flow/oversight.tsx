"use client";

import {
  Bell,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  FilePen,
  ListChecks,
  Pencil,
  ShieldAlert,
  Target,
  Users,
} from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
import { useState } from "react";
import { SortTh, useSort } from "@/components/ui/sort";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  closeOffRows,
  daysLate,
  firstName,
  leadOf,
  openIncidents,
  oversightCounts,
  therapistOf,
} from "@/lib/admin-flow/derive";
import { addBusinessDays, dayShort } from "@/lib/admin-flow/time";
import { type ClinicalLoad, type FlowState, type Incident } from "@/lib/admin-flow/types";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import { toggled } from "@/lib/filters";
import { IN_PROGRESS, workInProgress } from "@/lib/live/clinical-records";
import { usePlansAndAssessments } from "./clinical-lists";
import { RecordList } from "./clinical-records";
import { useOpens } from "./dashboard/use-opens";
import { act } from "./use-flow";
import { Footnote, FlowScreen, Initials, StageCard } from "./ui";

const head = "bg-sunken px-2 py-2.5 label-caps font-semibold text-ink-500";

export function ClinicalOversight() {
  return (
    <FlowScreen>
      {(state, actor) => <Oversight state={state} canDecide={!!actor.canTriage} />}
    </FlowScreen>
  );
}

interface Row {
  load: ClinicalLoad;
  name: string;
  discipline: string;
  late: number;
  open: number;
  oldest: number;
  status: { label: string; cls: string; group: Group };
}

const GROUPS = [
  { id: "remind", label: "Needs a reminder" },
  { id: "reminded", label: "Reminded" },
  { id: "lead", label: "With the clinical lead" },
  { id: "ok", label: "On track" },
] as const;
type Group = (typeof GROUPS)[number]["id"];
/** The figures a card can narrow the table to. */
type Focus = "reports" | "plans" | "tasks";

function rowsFor(s: FlowState): Row[] {
  const close = closeOffRows(s);
  return s.clinical
    .flatMap((load) => {
      const t = therapistOf(s, load.therapistId);
      if (!t) return [];
      const c = close.find((r) => r.therapist.id === t.id);
      const late = c?.late ?? 0;
      const total = load.reports + load.plans + late + load.tasks;
      const lead = load.reminded === "Clinical lead told" || c?.status === "lead";
      const status: Row["status"] = lead
        ? { label: "Lead told", cls: "bg-over-bg text-over", group: "lead" }
        : load.reminded
          ? {
              label: load.reminded,
              cls:
                load.reminded.includes("today") || /Mon|Tue/.test(load.reminded)
                  ? "bg-watch-bg text-watch"
                  : "bg-sunken text-ink-700",
              group: "reminded",
            }
          : total === 0 || (load.reports === 0 && late === 0)
            ? { label: "On track", cls: "bg-healthy-bg text-healthy", group: "ok" }
            : { label: "Needs a reminder", cls: "bg-watch-bg text-watch", group: "remind" };
      return [
        {
          load,
          name: t.name,
          discipline: t.discipline,
          late,
          open: total,
          oldest: c?.oldest ?? 0,
          status,
        },
      ];
    })
    .sort((a, b) => b.open - a.open);
}

/** A quiet figure: only the most overdue in a column takes a colour. */
function Num({ n, worst }: { n: number; worst: number }) {
  return (
    <td
      className={cn(
        "px-3 py-2.5 text-right",
        n === 0
          ? "text-ink-400"
          : n === worst
            ? "font-bold text-over"
            : "font-semibold text-ink-900",
      )}
    >
      {n || "–"}
    </td>
  );
}

function Oversight({ state, canDecide }: { state: FlowState; canDecide: boolean }) {
  const c = oversightCounts(state);
  const incidents = openIncidents(state);
  const rows = rowsFor(state);
  const [sel, setSel] = useState(rows[0]?.load.therapistId ?? "");
  const [group, setGroup] = useState<Group[]>([]);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [query, setQuery] = useState("");
  const [showIncidents, setShowIncidents] = useState(false);
  const sort = useSort();
  const opens = useOpens();
  const q = query.trim().toLowerCase();
  const narrowed = rows
    .filter((r) => !group.length || group.includes(r.status.group))
    .filter((r) => !focus || r.load[focus] > 0)
    .filter((r) => !q || `${r.name} ${r.discipline}`.toLowerCase().includes(q))
    .sort((a, b) => (focus ? b.load[focus] - a.load[focus] : b.open - a.open));
  const list = sort.apply(narrowed, {
    name: (r) => r.name,
    open: (r) => r.open,
    reports: (r) => r.load.reports,
    plans: (r) => r.load.plans,
    late: (r) => r.late,
    tasks: (r) => r.load.tasks,
    status: (r) => r.status.label,
  });
  const selected = list.find((r) => r.load.therapistId === sel) ?? list[0];
  const worst = {
    open: Math.max(1, ...rows.map((r) => r.open)),
    reports: Math.max(0, ...rows.map((r) => r.load.reports)),
    plans: Math.max(0, ...rows.map((r) => r.load.plans)),
    late: Math.max(0, ...rows.map((r) => r.late)),
    tasks: Math.max(0, ...rows.map((r) => r.load.tasks)),
  };
  const narrow = (f: Focus) => ({
    active: focus === f,
    onClick: () => setFocus((x) => (x === f ? null : f)),
  });
  const filtering = !!q || !!focus || group.length > 0;
  const totals = rows.reduce(
    (t, r) => ({
      reports: t.reports + r.load.reports,
      plans: t.plans + r.load.plans,
      late: t.late + r.late,
      tasks: t.tasks + r.load.tasks,
    }),
    { reports: 0, plans: 0, late: 0, tasks: 0 },
  );
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-h1-compact font-bold text-ink-900">Clinical oversight</h1>
        <p className="mt-1 text-body text-ink-700">
          What&apos;s overdue in clinical work, by therapist. Read only for admin: remind, reassign
          or escalate. Therapists do the clinical work.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StageCard
          icon={ShieldAlert}
          label="Open incidents"
          value={c.incidents}
          sub={
            c.incidents === 0
              ? "none open"
              : `${c.decisionToday} need${c.decisionToday === 1 ? "s" : ""} a decision today`
          }
          tone="over"
          active={showIncidents}
          onClick={incidents.length ? () => setShowIncidents((x) => !x) : undefined}
        />
        <StageCard
          icon={FilePen}
          label="Reports overdue"
          value={c.reports}
          sub="to sign or send"
          tone="watch"
          {...narrow("reports")}
        />
        <StageCard
          icon={Target}
          label="Plans due for review"
          value={c.plans}
          sub="next 14 days"
          tone="available"
          {...narrow("plans")}
        />
        <StageCard
          icon={Pencil}
          label="Late close-offs"
          value={c.lateCloseOffs}
          sub="over 2 business days"
          tone="watch"
          href="/care/operations/close-off"
        />
        <StageCard
          icon={ListChecks}
          label="Clinical tasks overdue"
          value={c.tasks}
          sub="therapists' own tasks"
          tone="watch"
          {...narrow("tasks")}
        />
      </div>

      {incidents.length > 0 && (
        <section
          aria-label="Open incidents"
          className="overflow-hidden rounded-card border border-border bg-surface"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <ShieldAlert className="size-5 flex-none text-ink-500" aria-hidden="true" />
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink-900">
                {incidents.length} open incident{incidents.length === 1 ? "" : "s"}
                {c.decisionToday > 0 && (
                  <span className="rounded-tag bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                    {c.decisionToday} to decide today
                  </span>
                )}
              </h2>
              <p className="text-small text-ink-500">
                Some NDIS reportable incidents must be notified within 24 hours.
              </p>
            </div>
            <Button
              aria-expanded={showIncidents}
              aria-controls="open-incidents"
              onClick={() => setShowIncidents((x) => !x)}
            >
              {showIncidents ? "Hide" : "Review"}
              <ChevronDown
                className={cn("size-4 transition-transform", showIncidents && "rotate-180")}
                aria-hidden="true"
              />
            </Button>
          </div>
          {showIncidents && (
            <ul id="open-incidents" className="divide-y divide-border border-t border-border">
              {incidents.map((i) => (
                <IncidentRow key={i.id} state={state} i={i} canDecide={canDecide} />
              ))}
            </ul>
          )}
        </section>
      )}

      {opens("/care/records") && <WorkInProgress />}

      <div className="grid grid-cols-1 items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded-card border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="mr-2 text-section font-semibold text-ink-900">By therapist</h2>
            <div role="group" aria-label="Status" className="flex flex-wrap gap-1.5">
              {[{ id: null, label: "All" }, ...GROUPS].map((g) => {
                const n =
                  g.id === null ? rows.length : rows.filter((r) => r.status.group === g.id).length;
                const on = g.id === null ? !group.length : group.includes(g.id);
                return (
                  <button
                    key={g.label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setGroup((x) => (g.id === null ? [] : toggled(x, g.id)))}
                    className={cn(
                      "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-caption font-semibold whitespace-nowrap",
                      on
                        ? "border-select bg-select text-on-select"
                        : "border-border text-ink-900 hover:bg-sunken",
                    )}
                  >
                    {g.label}
                    <span className={on ? "opacity-80" : "text-ink-500"}>{n}</span>
                  </button>
                );
              })}
            </div>
            <SearchField
              label="Search therapists"
              placeholder="Therapist or discipline"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="ml-auto h-9 w-56 max-sm:w-full"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-small whitespace-nowrap">
              <thead>
                <tr>
                  <SortTh sort={sort} id="name" className={cn(head, "pl-4 text-left")}>
                    Therapist
                  </SortTh>
                  <SortTh sort={sort} id="open" className={cn(head, "text-left")}>
                    Open
                  </SortTh>
                  <SortTh sort={sort} id="reports" className={cn(head, "text-right")}>
                    Reports
                  </SortTh>
                  <SortTh sort={sort} id="plans" className={cn(head, "text-right")}>
                    Plans
                  </SortTh>
                  <SortTh sort={sort} id="late" className={cn(head, "text-right")}>
                    Close-offs
                  </SortTh>
                  <SortTh sort={sort} id="tasks" className={cn(head, "text-right")}>
                    Tasks
                  </SortTh>
                  <SortTh sort={sort} id="status" className={cn(head, "pr-4 text-left")}>
                    Status
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const on = selected?.load.therapistId === r.load.therapistId;
                  return (
                    <tr
                      key={r.load.therapistId}
                      onClick={() => setSel(r.load.therapistId)}
                      className={cn(
                        "cursor-pointer border-t border-border",
                        on ? "bg-accent-tint" : "hover:bg-sunken",
                      )}
                    >
                      <td className="py-2.5 pr-3 pl-4">
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => setSel(r.load.therapistId)}
                          className="flex cursor-pointer items-center gap-2.5 text-left"
                        >
                          <Initials name={r.name} size="sm" />
                          <span>
                            <span className="block font-semibold text-ink-900">{r.name}</span>
                            <span className="block text-caption text-ink-500">{r.discipline}</span>
                          </span>
                        </button>
                      </td>
                      <td className="px-2 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="w-5 text-right font-semibold text-ink-900">
                            {r.open}
                          </span>
                          <span
                            className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-sunken 2xl:block"
                            aria-hidden="true"
                          >
                            <span
                              className="block h-full rounded-full bg-ink-400"
                              style={{ width: `${(r.open / worst.open) * 100}%` }}
                            />
                          </span>
                        </span>
                      </td>
                      <Num n={r.load.reports} worst={worst.reports} />
                      <Num n={r.load.plans} worst={worst.plans} />
                      <Num n={r.late} worst={worst.late} />
                      <Num n={r.load.tasks} worst={worst.tasks} />
                      <td className="py-2.5 pr-4 pl-2">
                        <span
                          className={cn(
                            "rounded-tag px-2.5 py-1 text-caption font-semibold",
                            r.status.cls,
                          )}
                        >
                          {r.status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {!list.length && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-ink-500">
                      {filtering
                        ? "No therapist matches that."
                        : "No therapist has overdue clinical work."}
                      {filtering && (
                        <button
                          type="button"
                          className="ml-1.5 cursor-pointer font-semibold text-accent"
                          onClick={() => {
                            setQuery("");
                            setFocus(null);
                            setGroup([]);
                          }}
                        >
                          Show everyone
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border px-4 py-2.5 text-caption text-ink-500">
            <Footnote
              left={`${list.length} of ${state.therapists.length} therapists shown · ${sort.chosen ? "sorted by the heading you chose" : "most overdue first"}`}
              right={`${totals.reports} reports · ${totals.plans} plans · ${totals.late} close-offs · ${totals.tasks} tasks`}
            />
          </div>
        </section>
        {selected && <Detail key={selected.load.therapistId} state={state} r={selected} />}
      </div>
    </div>
  );
}

/** Every plan being worked to and every assessment not finished, across all patients. */
function WorkInProgress() {
  const { lists, error, retry } = usePlansAndAssessments();
  const [tab, setTab] = useState<"plans" | "assessments">("plans");
  const w = lists ? workInProgress(lists) : null;
  const tabs = [
    { id: "plans" as const, label: "Active treatment plans", n: w?.plans.length },
    { id: "assessments" as const, label: "Open assessments", n: w?.assessments.length },
  ];
  return (
    <section aria-labelledby="work-in-progress" className="space-y-3">
      <h2 id="work-in-progress" className="text-section font-semibold text-ink-900">
        Treatment plans and assessments in progress
      </h2>
      {error ? (
        <ErrorNote message={error} onRetry={retry} />
      ) : !w ? (
        <Skeleton className="h-96" />
      ) : (
        <RecordList
          key={tab}
          tab={tab}
          all={w[tab]}
          only={IN_PROGRESS[tab]}
          lead={
            <div
              role="group"
              aria-label="Plans or assessments"
              className="flex rounded-control border border-border bg-surface p-1"
            >
              {tabs.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={tab === x.id}
                  onClick={() => setTab(x.id)}
                  className={cn(
                    "h-8 cursor-pointer rounded-control px-3 text-small font-semibold whitespace-nowrap",
                    tab === x.id ? "bg-select text-on-select" : "text-ink-700 hover:bg-sunken",
                  )}
                >
                  {x.label} <span className="opacity-80">{x.n}</span>
                </button>
              ))}
            </div>
          }
        />
      )}
    </section>
  );
}

function IncidentRow({
  state,
  i,
  canDecide,
}: {
  state: FlowState;
  i: Incident;
  canDecide: boolean;
}) {
  const t = therapistOf(state, i.therapistId);
  const [busy, setBusy] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const unsure = i.reportable === "unsure" && i.status === "open";
  return (
    <li className="grid items-center gap-4 px-5 py-4 text-small lg:grid-cols-[1fr_1.4fr_1fr_1fr_auto]">
      <span>
        <b className="block text-body text-ink-900">{i.patient}</b>
        <span className="text-ink-500">
          {i.program} · {i.discipline} · {t?.name}
        </span>
      </span>
      <span>
        <b className="block text-body text-ink-900">{i.title}</b>
        <span className="text-ink-500">{i.sub}</span>
      </span>
      <span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-tag px-2.5 py-1 text-caption font-semibold",
            i.reportable === "unsure"
              ? "bg-watch-bg text-watch"
              : i.reportable === "yes"
                ? "bg-over-bg text-over"
                : "bg-sunken text-ink-700",
          )}
        >
          {i.reportable === "unsure" && <CircleHelp className="size-3.5" aria-hidden="true" />}
          {i.reportable === "unsure"
            ? "NDIS reportable: Unsure"
            : i.reportable === "yes"
              ? "NDIS reportable"
              : "Not NDIS reportable"}
        </span>
        <span className="mt-1 block text-ink-500">{i.reportableNote}</span>
      </span>
      <span>
        <b className="block text-ink-900">{i.holder}</b>
        <span className={cn(i.openDays >= 2 ? "font-semibold text-over" : "text-ink-500")}>
          {i.openDays} day{i.openDays === 1 ? "" : "s"} open
        </span>
      </span>
      {canDecide ? (
        <Button variant="primary" onClick={() => setDeciding(true)}>
          {i.reportable === "yes" ? "NDIS notified" : "Decide"}
        </Button>
      ) : i.status === "escalated" ? (
        <span className="rounded-tag bg-sunken px-2.5 py-1 text-caption font-semibold text-ink-700">
          Escalated
        </span>
      ) : (
        <Button
          variant={unsure ? "primary" : "secondary"}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await act({ type: unsure ? "incident.escalate" : "incident.remind", id: i.id });
            setBusy(false);
          }}
        >
          {unsure ? "Escalate" : "Remind"}
        </Button>
      )}
      {deciding && <DecideIncident i={i} onClose={() => setDeciding(false)} />}
    </li>
  );
}

/** The clinical lead's decision on an incident, or the record that the NDIS was notified. */
function DecideIncident({ i, onClose }: { i: Incident; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const notified = i.reportable === "yes";
  const ndis = i.program === "NDIS" || i.program === "Early Childhood";
  const send = async (key: string, action: { type: string } & Record<string, unknown>) => {
    setBusy(key);
    const ok = await act({ ...action, id: i.id, note: note.trim() });
    setBusy(null);
    if (ok) onClose();
  };
  return (
    <Dialog
      title={
        notified ? "Record the NDIS notification" : `Decide on ${firstName(i.patient)}'s incident`
      }
      description={i.title}
      size="sm"
      onRequestClose={onClose}
      footer={
        notified ? (
          <Button
            variant="primary"
            disabled={!note.trim()}
            loading={busy === "sent"}
            onClick={() => void send("sent", { type: "incident.notified" })}
          >
            Record and close
          </Button>
        ) : (
          <>
            <Button
              disabled={!note.trim()}
              loading={busy === "no"}
              onClick={() => void send("no", { type: "incident.decide", reportable: "no" })}
            >
              {ndis ? "Not reportable, close" : "Reviewed, close"}
            </Button>
            {ndis && (
              <Button
                variant="danger-solid"
                disabled={!note.trim()}
                loading={busy === "yes"}
                onClick={() => void send("yes", { type: "incident.decide", reportable: "yes" })}
              >
                NDIS reportable
              </Button>
            )}
          </>
        )
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        {notified ? "Reference and who notified them (required)" : "Reason (required)"}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className={cn(inputClass, "mt-1 h-auto py-2")}
        />
      </label>
    </Dialog>
  );
}

/** How late an item is, read from its own tag, so the worst comes first. */
const lateness = (x: { tag: string }) =>
  /late|days/.test(x.tag) ? Number(/\d+/.exec(x.tag)?.[0] ?? 0) : -1;
const SHOW = 6;

const itemIcon = { report: FilePen, plan: Target, task: ClipboardList } as const;

function Detail({ state, r }: { state: FlowState; r: Row }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [reassign, setReassign] = useState(false);
  const colleagues = state.therapists.filter(
    (x) => x.id !== r.load.therapistId && x.discipline === r.discipline,
  );
  const [to, setTo] = useState(colleagues[0]?.id ?? "");
  const late = state.closeOff
    .filter((c) => c.therapistId === r.load.therapistId && daysLate(c.bdAgo) > 0)
    .sort((a, b) => b.bdAgo - a.bdAgo);
  const of = (kind: ClinicalLoad["items"][number]["kind"]) =>
    r.load.items.filter((x) => x.kind === kind).sort((a, b) => lateness(b) - lateness(a));
  const closeOffs: ClinicalLoad["items"] = late.map((x) => ({
    kind: "task",
    title: x.patient,
    sub: `Visit on ${dayShort(addBusinessDays(0, -x.bdAgo))}, not closed off`,
    tag: `${daysLate(x.bdAgo)} day${daysLate(x.bdAgo) === 1 ? "" : "s"} late`,
  }));
  const tabs = [
    { id: "report", label: "Reports", items: of("report") },
    { id: "plan", label: "Plans", items: of("plan") },
    { id: "close", label: "Close-offs", items: closeOffs },
    { id: "task", label: "Tasks", items: of("task") },
  ];
  const [tab, setTab] = useState(tabs.find((x) => x.items.length)?.id ?? "report");
  const [all, setAll] = useState(false);
  const items = tabs.find((x) => x.id === tab)?.items ?? [];
  const run = async (type: string, extra: Record<string, unknown> = {}) => {
    setBusy(type);
    const ok = await act({ type, therapistId: r.load.therapistId, ...extra });
    setBusy(null);
    return ok;
  };
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center gap-3">
        <Initials name={r.name} />
        <div>
          <h2 className="text-section font-semibold text-ink-900">{r.name}</h2>
          <p className="text-small text-ink-500">
            {r.discipline} · {r.open} open item{r.open === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      {r.open === 0 ? (
        <p className="mt-4 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
          Nothing overdue.
        </p>
      ) : (
        <>
          <div
            role="group"
            aria-label="Kind of work"
            className="mt-4 flex rounded-control bg-sunken p-1"
          >
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={tab === x.id}
                onClick={() => {
                  setTab(x.id);
                  setAll(false);
                }}
                className={cn(
                  "h-8 flex-1 cursor-pointer rounded-control px-1 text-caption font-semibold whitespace-nowrap",
                  tab === x.id ? "bg-surface text-ink-900 shadow-lift" : "text-ink-500",
                )}
              >
                {x.label} {x.items.length}
              </button>
            ))}
          </div>
          <ul className="mt-2 max-h-96 overflow-y-auto text-small">
            {(all ? items : items.slice(0, SHOW)).map((x, i) => (
              <LoadItem key={`${x.title}-${x.sub}-${i}`} {...x} />
            ))}
            {!items.length && <li className="py-6 text-center text-ink-500">Nothing here.</li>}
          </ul>
          {items.length > SHOW && (
            <button
              type="button"
              className="mt-1 cursor-pointer text-small font-semibold text-accent"
              onClick={() => setAll((x) => !x)}
            >
              {all ? "Show fewer" : `Show all ${items.length}`}
            </button>
          )}
        </>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button onClick={() => setReassign(true)} disabled={r.load.tasks === 0}>
          <Users className="size-4" aria-hidden="true" />
          Reassign
        </Button>
        <Button loading={busy === "clinical.remind"} onClick={() => void run("clinical.remind")}>
          <Bell className="size-4" aria-hidden="true" />
          Remind
        </Button>
        <Button
          variant="primary"
          loading={busy === "clinical.escalate"}
          onClick={() => void run("clinical.escalate")}
        >
          Escalate
        </Button>
      </div>
      <p className="mt-3 rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
        Read only. Admin can&apos;t open notes or mark clinical work done. Escalations go to{" "}
        {leadOf(state)}, clinical lead.
      </p>
      {reassign && (
        <Dialog
          title={`Reassign ${firstName(r.name)}'s overdue tasks`}
          description="Only tasks move. Reports and plans stay with the treating therapist."
          onRequestClose={() => setReassign(false)}
          size="sm"
          footer={
            <>
              <Button onClick={() => setReassign(false)}>Back</Button>
              <Button
                variant="primary"
                disabled={!to}
                loading={busy === "clinical.reassign"}
                onClick={async () => {
                  if (await run("clinical.reassign", { to })) setReassign(false);
                }}
              >
                Reassign tasks
              </Button>
            </>
          }
        >
          <label className="block text-caption font-semibold text-ink-700">
            Move to
            <Select className="mt-1" value={to} onChange={(e) => setTo(e.target.value)}>
              {colleagues.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.discipline}
                </option>
              ))}
            </Select>
          </label>
        </Dialog>
      )}
    </aside>
  );
}

function LoadItem({ kind, title, sub, tag }: ClinicalLoad["items"][number]) {
  const Icon = itemIcon[kind];
  return (
    <li className="flex gap-3 border-b border-border py-2.5 last:border-0">
      <Icon className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="block text-ink-900">{title}</b>
        <span className="text-caption text-ink-500">{sub}</span>
      </span>
      <span
        className={cn(
          "h-fit rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
          /late|days/.test(tag)
            ? "bg-watch-bg text-watch"
            : /Due/.test(tag)
              ? "bg-available-bg text-available"
              : "bg-sunken text-ink-700",
        )}
      >
        {tag}
      </span>
    </li>
  );
}
