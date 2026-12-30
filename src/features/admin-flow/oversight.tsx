"use client";

import {
  Bell,
  CircleHelp,
  ClipboardList,
  FilePen,
  ListChecks,
  Pencil,
  ShieldAlert,
  Target,
  Users,
} from "lucide-react";
import { useState } from "react";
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
import { act } from "./use-flow";
import { Footnote, FlowScreen, Initials, StageCard, td, th } from "./ui";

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
  status: { label: string; cls: string };
}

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
      const status = lead
        ? { label: "Clinical lead told", cls: "bg-over-bg text-over" }
        : load.reminded
          ? {
              label: load.reminded,
              cls:
                load.reminded.includes("today") || /Mon|Tue/.test(load.reminded)
                  ? "bg-watch-bg text-watch"
                  : "bg-sunken text-ink-700",
            }
          : total === 0 || (load.reports === 0 && late === 0)
            ? { label: "On track", cls: "bg-healthy-bg text-healthy" }
            : { label: "Needs a reminder", cls: "bg-watch-bg text-watch" };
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

function Num({ n, tone }: { n: number; tone: "over" | "watch" }) {
  return (
    <span
      className={cn(
        "text-h2 font-bold",
        n === 0 ? "text-ink-500" : tone === "over" ? "text-over" : "text-watch",
      )}
    >
      {n}
    </span>
  );
}

function Oversight({ state, canDecide }: { state: FlowState; canDecide: boolean }) {
  const c = oversightCounts(state);
  const rows = rowsFor(state);
  const [sel, setSel] = useState(rows[0]?.load.therapistId ?? "");
  const selected = rows.find((r) => r.load.therapistId === sel) ?? rows[0];
  const incidents = openIncidents(state);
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
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StageCard
          icon={ShieldAlert}
          label="Open incidents"
          value={c.incidents}
          sub={`${c.decisionToday} needs a decision today`}
          tone="over"
        />
        <StageCard
          icon={FilePen}
          label="Reports overdue"
          value={c.reports}
          sub="to sign or send"
          tone="watch"
        />
        <StageCard
          icon={Target}
          label="Plans due for review"
          value={c.plans}
          sub="next 14 days"
          tone="available"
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
          tone="neutral"
        />
      </div>

      {incidents.length > 0 && (
        <section className="overflow-hidden rounded-card border border-over/40 bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-over/30 bg-over-bg px-5 py-3">
            <h2 className="flex items-center gap-2 text-section text-over">
              <ShieldAlert className="size-4" aria-hidden="true" />
              Open incidents
            </h2>
            <p className="text-small font-semibold text-over">
              Some NDIS reportable incidents must be notified within 24 hours: decide straight away
            </p>
          </header>
          <ul className="divide-y divide-border">
            {incidents.map((i) => (
              <IncidentRow key={i.id} state={state} i={i} canDecide={canDecide} />
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-140 border-collapse text-small">
              <thead>
                <tr>
                  <th className={th}>Therapist</th>
                  <th className={th}>Reports overdue</th>
                  <th className={th}>Plans to review</th>
                  <th className={th}>Late close-offs</th>
                  <th className={th}>Tasks overdue</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const on = selected?.load.therapistId === r.load.therapistId;
                  return (
                    <tr
                      key={r.load.therapistId}
                      onClick={() => setSel(r.load.therapistId)}
                      className={cn(
                        "cursor-pointer border-t border-border hover:bg-sunken/60",
                        on && "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                      )}
                    >
                      <td className={td}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => setSel(r.load.therapistId)}
                          className="flex cursor-pointer items-center gap-3 text-left"
                        >
                          <Initials name={r.name} />
                          <span>
                            <b className="block text-body text-ink-900">{r.name}</b>
                            <span className="text-ink-500">{r.discipline}</span>
                          </span>
                        </button>
                      </td>
                      <td className={td}>
                        <Num n={r.load.reports} tone="over" />
                      </td>
                      <td className={td}>
                        <Num n={r.load.plans} tone="watch" />
                      </td>
                      <td className={td}>
                        <Num n={r.late} tone="over" />
                      </td>
                      <td className={td}>
                        <Num n={r.load.tasks} tone="watch" />
                      </td>
                      <td className={td}>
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
                {!rows.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-ink-500">
                      No therapist has overdue clinical work.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={`${rows.length} of ${state.therapists.length} therapists shown · sorted by most overdue`}
            right={`Totals: ${totals.reports} reports · ${totals.plans} plans · ${totals.late} close-offs · ${totals.tasks} tasks`}
          />
        </div>
        {selected && <Detail key={selected.load.therapistId} state={state} r={selected} />}
      </div>
    </div>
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
              ? "bg-over-bg text-over"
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
  const reports = r.load.items.filter((x) => x.kind === "report");
  const plans = r.load.items.filter((x) => x.kind === "plan");
  const tasks = r.load.items.filter((x) => x.kind === "task");
  const run = async (type: string, extra: Record<string, unknown> = {}) => {
    setBusy(type);
    const ok = await act({ type, therapistId: r.load.therapistId, ...extra });
    setBusy(null);
    return ok;
  };
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center gap-3">
        <Initials name={r.name} size="lg" />
        <div>
          <h2 className="text-h2 font-bold text-ink-900">{r.name}</h2>
          <p className="text-small text-ink-500">
            {r.discipline} · {r.open} open item{r.open === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      {r.open === 0 && (
        <p className="mt-4 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
          Nothing overdue.
        </p>
      )}
      {reports.length > 0 && (
        <>
          <p className="mt-4 label-caps text-ink-700">Reports</p>
          <ul className="text-small">
            {reports.map((x) => (
              <LoadItem key={`${x.title}-${x.sub}`} {...x} />
            ))}
          </ul>
        </>
      )}
      {plans.length > 0 && (
        <>
          <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
            Plans to review
          </p>
          <ul className="text-small">
            {plans.map((x) => (
              <LoadItem key={`${x.title}-${x.sub}`} {...x} />
            ))}
          </ul>
        </>
      )}
      {(late.length > 0 || tasks.length > 0) && (
        <>
          <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
            Late close-offs and tasks
          </p>
          <ul className="text-small">
            {late.length > 0 && (
              <LoadItem
                kind="task"
                title={`${late.length} visit${late.length === 1 ? "" : "s"} not closed off`}
                sub={`Oldest ${dayShort(addBusinessDays(0, -(late[0]?.bdAgo ?? 0)))} · ${late[0]?.patient ?? ""}`}
                tag={`${daysLate(late[0]?.bdAgo ?? 0)} days`}
              />
            )}
            {tasks.map((x) => (
              <LoadItem key={`${x.title}-${x.sub}`} {...x} />
            ))}
          </ul>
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
