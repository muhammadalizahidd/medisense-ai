"use client";

import {
  ArrowRight,
  BellRing,
  CheckCheck,
  ClipboardPlus,
  ExternalLink,
  MessageSquareText,
  NotebookPen,
  RotateCcw,
  ShieldX,
  UserRoundCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AiOnly } from "@/components/ai/ai-switch";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import {
  AREAS,
  severityLabel,
  type FindingActionDto,
  type ReportFinding,
  type Severity,
} from "@/lib/ops-audit/daily";
import { AreaChip, ChangeBadge, DueText, IconTile, PriorityBadge, fmtDay, fmtWhen } from "./bits";

type Timeline = {
  timeline: {
    reportId: string;
    day: string;
    dayLabel: string;
    revision: number;
    change: ReportFinding["change"];
    severity: Severity;
  }[];
};

const isoDate = (iso: string) => iso.slice(0, 10);

/**
 * One finding, in a centred window: what is wrong, where it has been across reports, and what
 * staff can do. Nothing here changes the record itself; that happens at the record.
 */
export function FindingDialog({
  reportId,
  day,
  finding: f,
  owners,
  onClose,
  onChanged,
}: {
  reportId: string;
  day: string;
  finding: ReportFinding;
  owners: { teams: string[]; people: string[] };
  onClose: () => void;
  onChanged: () => void;
}) {
  const [action, setAction] = useState<FindingActionDto | null>(f.action);
  const [owner, setOwner] = useState(action?.owner ?? f.owner);
  const [due, setDue] = useState(isoDate(action?.due ?? f.due));
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [overriding, setOverriding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const t = useResource<Timeline>(`/api/care/daily-audit?timeline=${encodeURIComponent(f.key)}`);
  const area = AREAS.find((a) => a.id === f.area);
  // A preview isn't saved, so there is nothing to attach an owner, note or task to yet.
  const readOnly = reportId === "preview";

  async function act(type: string, input: Record<string, unknown>, done: string) {
    setBusy(type);
    try {
      const out = await api<{ action: FindingActionDto }>("/api/care/daily-audit", {
        body: { action: "finding", reportId, key: f.key, input: { type, ...input } },
      });
      setAction(out.action);
      toast(done);
      onChanged();
      if (type === "note") setNote("");
      if (type === "override") setOverriding(false);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't save.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  const choices = [...new Set([f.owner, ...owners.teams, ...owners.people])];
  const state = action?.state ?? "open";
  const ask = `/assistant?q=${encodeURIComponent(`In the daily operations report for ${day}, why is "${f.checkName}" open and what should we do?`)}`;

  return (
    <Dialog
      title={f.subject}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <PriorityBadge severity={f.severity} />
          <ChangeBadge change={f.change} />
          <AreaChip id={f.area} />
          {state === "acknowledged" && (
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-kind-teal/12 px-2.5 text-caption font-semibold text-kind-teal">
              <CheckCheck className="size-3.5" aria-hidden="true" /> Seen, being handled
            </span>
          )}
          {state === "override" && (
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-sunken px-2.5 text-caption font-semibold text-ink-700">
              <ShieldX className="size-3.5" aria-hidden="true" /> No action needed
            </span>
          )}
        </span>
      }
      onRequestClose={onClose}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <AiOnly>
            <Link
              href={ask}
              className="inline-flex items-center gap-1.5 text-small font-semibold text-kind-violet"
            >
              <MessageSquareText className="size-4" aria-hidden="true" /> Ask Medisense about this
            </Link>
          </AiOnly>
          <div className="ml-auto flex gap-2">
            <Button onClick={onClose}>Close</Button>
            <Link
              href={f.href}
              className="inline-flex h-10 items-center gap-2 rounded-control bg-accent-fill px-4 text-small font-semibold text-on-accent hover:bg-accent-fill-hover hover:no-underline active:scale-[0.98]"
            >
              Fix it at the record <ExternalLink className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      }
    >
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5 p-6">
          <section>
            <p className="label-caps text-ink-500">What was found</p>
            <p className="mt-1.5 text-body text-ink-900">{f.detail}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Rule", f.checkName],
                ["Usual team", area?.team ?? "Operations"],
                ["Open since", f.since ? fmtDay(f.since) : "This report"],
                [
                  "Priority before",
                  f.before
                    ? { high: "Urgent", medium: "Soon", low: "When you can" }[f.before]
                    : "Not seen before",
                ],
              ].map(([k, v]) => (
                <div key={k} className="rounded-control bg-sunken px-3 py-2.5">
                  <dt className="text-caption text-ink-500">{k}</dt>
                  <dd className="mt-0.5 text-small leading-snug font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <p className="label-caps text-ink-500">Across the daily reports</p>
            {!t.data ? (
              <p className="mt-2 text-small text-ink-500">Loading…</p>
            ) : !t.data.timeline.length ? (
              <p className="mt-2 rounded-control border border-dashed border-border-strong px-3 py-2.5 text-small text-ink-500">
                {readOnly
                  ? "Not in a saved report yet. Once reports are made, you'll see this item day by day here."
                  : "This is the first report with this item."}
              </p>
            ) : (
              <ol className="mt-3 flex flex-wrap items-center gap-2">
                {[...t.data.timeline].reverse().map((x, i) => (
                  <li key={x.reportId} className="flex items-center gap-2">
                    {i > 0 && <ArrowRight className="size-3.5 text-ink-400" aria-hidden="true" />}
                    <span
                      className={cn(
                        "flex flex-col rounded-control border px-2.5 py-1.5",
                        x.reportId === reportId
                          ? "border-accent-fill bg-accent-tint"
                          : "border-border",
                      )}
                    >
                      <span className="text-caption font-semibold text-ink-900">
                        {x.dayLabel}
                        {x.revision > 1 && ` · r${x.revision}`}
                      </span>
                      <span className="text-caption text-ink-500">
                        {x.change === "resolved" ? "Fixed" : severityLabel[x.severity]}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section>
            <p className="label-caps text-ink-500">Notes</p>
            <div className={cn("mt-2 flex gap-2", readOnly && "hidden")}>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Add what you found out or did, for the next person"
                className="min-h-16 flex-1 resize-y rounded-control border border-border-strong bg-surface px-3 py-2 text-small"
              />
              <Button
                loading={busy === "note"}
                disabled={!note.trim()}
                onClick={() => act("note", { text: note }, "Note added")}
              >
                <NotebookPen className="size-4" aria-hidden="true" /> Add
              </Button>
            </div>
            {action?.notes.length ? (
              <ul className="mt-3 flex flex-col gap-2">
                {action.notes.map((n) => (
                  <li key={n.at} className="rounded-control border border-border px-3 py-2">
                    <p className="text-small text-ink-900">{n.text}</p>
                    <p className="mt-1 text-caption text-ink-500">
                      {n.by} · {fmtWhen(n.at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-small text-ink-500">
                {readOnly ? "Notes can be added once the report is made." : "No notes yet."}
              </p>
            )}
          </section>

          {action?.history.length ? (
            <section>
              <p className="label-caps text-ink-500">What people did</p>
              <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-border pl-4">
                {action.history.map((h) => (
                  <li key={`${h.at}${h.action}`} className="text-small text-ink-700">
                    <span className="font-semibold text-ink-900">{h.action}</span>
                    <span className="text-caption text-ink-500">
                      {" "}
                      · {h.by}, {fmtWhen(h.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4 border-t border-border bg-sunken p-5 lg:border-t-0 lg:border-l">
          {readOnly && (
            <p className="rounded-card border border-kind-blue/40 bg-kind-blue/12 px-3.5 py-3 text-small text-ink-900">
              This is a preview. Make the report first, then give this item an owner, a note or a
              task.
            </p>
          )}
          <div
            className={cn("rounded-card border border-border bg-surface p-4", readOnly && "hidden")}
          >
            <p className="flex items-center gap-2 text-small font-semibold text-ink-900">
              <IconTile icon={UserRoundCheck} tone="bg-kind-blue/12 text-kind-blue" size="sm" />
              Who looks after it
            </p>
            <label className="mt-3 block text-caption font-semibold text-ink-700" htmlFor="owner">
              Owner
            </label>
            <Select
              id="owner"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              className="mt-1 w-full"
            >
              {choices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <label className="mt-3 block text-caption font-semibold text-ink-700" htmlFor="due">
              Due by
            </label>
            <input
              id="due"
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-small"
            />
            <div className="mt-2 flex items-center justify-between">
              <DueText iso={action?.due ?? f.due} />
              <Button
                size="sm"
                variant="primary"
                loading={busy === "assign"}
                onClick={() =>
                  act(
                    "assign",
                    { owner, due: due ? `${due}T07:00:00.000Z` : null },
                    `Given to ${owner}`,
                  )
                }
              >
                Save
              </Button>
            </div>
          </div>

          <div className={cn("grid gap-2", readOnly && "hidden")}>
            {action?.task ? (
              <Link
                href={`/care/operations/tasks/${action.task.id}`}
                className="flex items-center gap-3 rounded-card border border-healthy bg-healthy-bg px-3.5 py-3 hover:no-underline"
              >
                <IconTile icon={ClipboardPlus} tone="bg-surface text-healthy" size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-semibold text-healthy">
                    Task {action.task.ref}
                  </span>
                  <span className="block text-caption text-ink-700">
                    Open it in Work and approvals
                  </span>
                </span>
                <ArrowRight className="size-4 text-healthy" aria-hidden="true" />
              </Link>
            ) : (
              <ActionButton
                icon={ClipboardPlus}
                tone="bg-accent-tint text-accent"
                title="Make a task"
                hint={`For the ${area?.team ?? "Operations"} team, due ${fmtDay(action?.due ?? f.due)}`}
                busy={busy === "task"}
                onClick={() => act("task", {}, "Task made")}
              />
            )}
            {state !== "acknowledged" && state !== "override" && (
              <ActionButton
                icon={BellRing}
                tone="bg-kind-teal/12 text-kind-teal"
                title="I'm on it"
                hint="Marks it as seen so others know"
                busy={busy === "acknowledge"}
                onClick={() => act("acknowledge", {}, "Marked as seen")}
              />
            )}
            {state === "override" || state === "acknowledged" ? (
              <ActionButton
                icon={RotateCcw}
                tone="bg-watch-bg text-watch"
                title="Open it again"
                hint={
                  action?.overrideReason
                    ? `Reason given: ${action.overrideReason}`
                    : "Back to the to-do list"
                }
                busy={busy === "reopen"}
                onClick={() => act("reopen", {}, "Opened again")}
              />
            ) : overriding ? (
              <div className="rounded-card border border-border bg-surface p-3.5">
                <label htmlFor="why" className="text-caption font-semibold text-ink-700">
                  Why is no action needed?
                </label>
                <textarea
                  id="why"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Visit was moved by phone; the record will update on Monday"
                  className="mt-1 w-full rounded-control border border-border-strong px-3 py-2 text-small"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setOverriding(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={reason.trim().length < 10}
                    loading={busy === "override"}
                    onClick={() => act("override", { reason }, "Marked as no action needed")}
                  >
                    Confirm
                  </Button>
                </div>
              </div>
            ) : (
              <ActionButton
                icon={ShieldX}
                tone="bg-over-bg text-over"
                title="No action needed"
                hint="Needs a reason; it's recorded"
                onClick={() => setOverriding(true)}
              />
            )}
          </div>
        </aside>
      </div>
    </Dialog>
  );
}

function ActionButton({
  icon,
  tone,
  title,
  hint,
  busy = false,
  onClick,
}: {
  icon: typeof ClipboardPlus;
  tone: string;
  title: string;
  hint: string;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="group flex cursor-pointer items-center gap-3 rounded-card border border-border bg-surface px-3.5 py-3 text-left transition-[border-color,box-shadow,transform] duration-(--duration-fast) hover:border-accent-fill hover:shadow-lift active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
    >
      <IconTile icon={icon} tone={tone} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-small font-semibold text-ink-900 group-hover:text-accent">
          {busy ? "Saving…" : title}
        </span>
        <span className="block truncate text-caption text-ink-500">{hint}</span>
      </span>
      <ArrowRight className="size-4 text-ink-400 group-hover:text-accent" aria-hidden="true" />
    </button>
  );
}
