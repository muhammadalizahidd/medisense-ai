"use client";

import {
  Ban,
  Check,
  CheckCircle2,
  CircleAlert,
  CircleDot,
  Clock,
  FileText,
  Mail,
  Paperclip,
  Phone,
  PhoneOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { DateInput } from "@/components/ui/date-picker";
import { Sheet, inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import type { TaskFull } from "@/lib/live/coord";
import { finishResults, type FinishResult, type FollowUp } from "@/lib/live/follow-ups";
import { ErrorNote, Skeleton } from "../bits";
import { ops, when } from "../ops-bits";
import { businessDaysAfter, dueAtOf, isoDay } from "./dates";
import { adminOwner, type TaskOptions } from "./options";
import { dayText, kindLook } from "./parts";

const resultIcon: Record<FinishResult, LucideIcon> = {
  Done: CheckCircle2,
  "Partly done": CircleDot,
  "Couldn't reach": PhoneOff,
  "Not needed": Ban,
};

const caps = "label-caps text-ink-500";

function Row({ label, tone, children }: { label: string; tone?: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2.5 text-small">
      <dt className="text-ink-500">{label}</dt>
      <dd className={cn("text-right font-semibold", tone ?? "text-ink-900")}>{children}</dd>
    </div>
  );
}

export function TaskSheet({
  item,
  start,
  me,
  options,
  onClose,
  onChanged,
  onReassign,
  onDue,
}: {
  item: FollowUp;
  /** Opens straight on Mark done. */
  start: "view" | "finish";
  me: { id: string; name: string };
  options: TaskOptions;
  onClose: () => void;
  onChanged: () => void;
  onReassign: () => void;
  onDue: () => void;
}) {
  const url = `/api/care/coordination/${item.id}`;
  const { data, error, reload } = useResource<{ task: TaskFull }>(url, (e) => e.type === "care");
  const [finishing, setFinishing] = useState(start === "finish");
  const late = item.daysLate > 0 && item.state !== "done";
  const name = item.task.participant;
  const open = item.state !== "done" && item.canEdit;
  const reviewOnly = ["Supervision", "Safety Review"].includes(item.task.category);
  const task = data?.task;

  if (finishing)
    return (
      <Finish
        item={item}
        me={me}
        options={options}
        onBack={() => setFinishing(false)}
        onClose={onClose}
        onSaved={onChanged}
      />
    );

  const Icon = kindLook[item.kind].icon;
  return (
    <Sheet
      title={item.title}
      size="drawer-wide"
      onClose={onClose}
      eyebrow={
        <>
          <Tag tone="outline">
            <Icon className="size-3.5" aria-hidden="true" /> {item.kind}
          </Tag>
          {late && (
            <Tag tone="over">
              <Clock className="size-3.5" aria-hidden="true" /> {item.daysLate} day
              {item.daysLate === 1 ? "" : "s"} late
            </Tag>
          )}
          {item.state === "done" && (
            <Tag tone="healthy">{item.task.followUp?.result ?? item.task.status}</Tag>
          )}
        </>
      }
      description={
        <span className="flex flex-wrap items-center gap-2">
          <b className="text-ink-900">{name ?? "No patient"}</b>
          {item.program && <ProgramTag program={item.program} />}
          <span>{item.ref}</span>
        </span>
      }
      footer={
        <>
          {open ? (
            <>
              <Button onClick={onReassign}>Reassign</Button>
              <Button onClick={onDue}>Change date</Button>
            </>
          ) : null}
          <ButtonLink variant="ghost" href={`/therapist/coordination/${item.id}`}>
            Full record
          </ButtonLink>
          {open && !reviewOnly && (
            <Button variant="primary" className="ml-auto" onClick={() => setFinishing(true)}>
              <Check className="size-4" aria-hidden="true" /> Mark done
            </Button>
          )}
        </>
      }
    >
      {error && !task ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : !task ? (
        <Skeleton className="h-96" />
      ) : (
        <Details item={item} task={task} reload={reload} />
      )}
    </Sheet>
  );
}

function Details({ item, task, reload }: { item: FollowUp; task: TaskFull; reload: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const contact = task.followUp?.contact;
  const late = item.daysLate > 0 && item.state !== "done";
  const patientHref = item.task.clientId ? `/therapist/patients/${item.task.clientId}` : null;
  const referral = item.kind === "Referral" || item.from === "Referral";

  async function comment() {
    setBusy(true);
    const res = await ops(
      `/api/care/coordination/${item.id}`,
      { type: "comment", text: text.trim() },
      "Comment added",
    );
    setBusy(false);
    if (res) {
      setText("");
      reload();
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <dl>
        <Row label="Owner">
          {task.assignee}
          {task.mine ? " (you)" : ""}
        </Row>
        <Row label="Due" tone={late ? "text-over" : undefined}>
          {item.dueAt === null ? "No date" : dayText(item.dueAt)}
        </Row>
        <Row label="Came from">
          {item.ref}
          {item.refNote && item.refNote !== item.ref ? ` · ${item.refNote}` : ""}
        </Row>
        {contact?.name && (
          <Row label="Who to contact">
            {contact.name}
            {contact.phone ? ` · ${contact.phone}` : ""}
          </Row>
        )}
        {task.followUp?.blocks && item.state !== "done" && (
          <Row label="Blocks">{task.followUp.blocks}</Row>
        )}
        {task.outcome && <Row label="Outcome">{task.outcome}</Row>}
      </dl>

      {task.instructions && task.instructions !== task.title && (
        <p className="text-small text-ink-700">{task.instructions}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {contact?.phone && (
          <ButtonLink variant="secondary" href={`tel:${contact.phone.replace(/\s/g, "")}`}>
            <Phone className="size-4" aria-hidden="true" /> Call
          </ButtonLink>
        )}
        {contact?.email && (
          <ButtonLink
            variant="secondary"
            href={`mailto:${contact.email}?subject=${encodeURIComponent(task.title)}`}
          >
            <Mail className="size-4" aria-hidden="true" /> Email request
          </ButtonLink>
        )}
        {task.sourceLink && (
          <ButtonLink variant="secondary" href={task.sourceLink.href}>
            Open visit
          </ButtonLink>
        )}
        {patientHref && (
          <ButtonLink variant="secondary" href={patientHref}>
            {referral ? "Open referral" : "Open patient"}
          </ButtonLink>
        )}
      </div>

      <section aria-label="Comments" className="flex flex-col gap-2">
        <h3 className={caps}>Comments</h3>
        {task.comments.map((c) => (
          <div key={c.at + c.by} className="rounded-card bg-sunken p-3 text-small">
            <p>
              <b className="text-ink-900">{c.by}</b>{" "}
              <span className="text-ink-500">· {when(c.at)}</span>
            </p>
            <p className="mt-0.5 text-ink-900">{c.text}</p>
          </div>
        ))}
        {task.canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void comment();
            }}
          >
            <input
              aria-label="Add a comment"
              className={inputClass}
              placeholder="Add a comment…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" loading={busy} disabled={!text.trim()}>
              Add
            </Button>
          </form>
        )}
      </section>

      <section aria-label="History">
        <h3 className={cn(caps, "mb-2")}>History</h3>
        <ol className="flex flex-col gap-3">
          {late && item.dueAt !== null && (
            <li className="flex gap-3 text-small">
              <span
                aria-hidden="true"
                className="mt-1.5 size-2 flex-none rounded-full bg-over-dot"
              />
              <span className="text-ink-900">Overdue since {dayText(item.dueAt)}</span>
            </li>
          )}
          {task.history.map((h, i) => (
            <li key={`${h.at}${i}`} className="flex gap-3 text-small">
              <span
                aria-hidden="true"
                className="mt-1.5 size-2 flex-none rounded-full bg-available-dot"
              />
              <span className="min-w-0 flex-1 text-ink-900">
                {h.action}
                {h.reason && <span className="block text-ink-500">{h.reason}</span>}
              </span>
              <span className="text-right text-caption text-ink-500">
                {when(h.at)}
                <span className="block">{h.by}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Finish({
  item,
  me,
  options,
  onBack,
  onClose,
  onSaved,
}: {
  item: FollowUp;
  me: { id: string; name: string };
  options: TaskOptions;
  onBack: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const now = useNow() ?? 0;
  const suggested = item.task.followUp?.next;
  const [result, setResult] = useState<FinishResult>("Done");
  const [note, setNote] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [nextOn, setNextOn] = useState(Boolean(suggested));
  const [nextTitle, setNextTitle] = useState(suggested?.title ?? `Check in after: ${item.title}`);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const admin = adminOwner(options);
  const nextOwner = suggested?.owner === "admin" && admin ? admin : me;
  const nextDay = businessDaysAfter(now, suggested?.dueIn ?? 2);
  const retry = result === "Couldn't reach";
  const update = result === "Done" ? item.task.followUp?.update : undefined;
  const noteError = note.trim().length < 3 ? "Say what happened." : "";
  const dueError = retry && !dueDay ? "Choose a new due date." : "";
  const first = item.task.participant?.split(" ")[0];

  async function attach() {
    if (!file) return true;
    const form = new FormData();
    form.set("file", file);
    const res = await fetch(`/api/care/coordination/${item.id}/files`, {
      method: "POST",
      body: form,
    }).catch(() => null);
    if (res?.ok) return true;
    const body = (await res?.json().catch(() => null)) as { error?: string } | null;
    toast("Couldn't attach the file", { tone: "error", detail: body?.error ?? "Try again." });
    return false;
  }

  async function save() {
    setTried(true);
    if (noteError || dueError) return;
    setBusy(true);
    const ok =
      (await attach()) &&
      (await ops(
        `/api/care/coordination/${item.id}`,
        {
          type: "finish",
          result,
          note: note.trim(),
          dueAt: retry ? dueAtOf(dueDay) : "",
          next:
            !retry && nextOn && nextTitle.trim().length >= 3
              ? { title: nextTitle.trim(), assigneeId: nextOwner.id, dueAt: dueAtOf(nextDay) }
              : null,
        },
        retry ? "Kept open with a new date" : "Saved",
      ));
    setBusy(false);
    if (ok) {
      onSaved();
      onClose();
    }
  }

  return (
    <Sheet
      title="Mark done"
      size="drawer-wide"
      onClose={onClose}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <b className="w-full text-ink-900">{item.title}</b>
          {item.task.participant}
          {item.program && <ProgramTag program={item.program} />}
        </span>
      }
      footer={
        <>
          <p className="mr-auto text-caption text-ink-500">
            {first ? `Saved to ${first}'s History` : "Kept in the task's history"}
          </p>
          <Button onClick={onBack}>Back</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            <Check className="size-4" aria-hidden="true" /> {retry ? "Save" : "Mark done"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span className={caps}>Outcome *</span>
          <div role="radiogroup" aria-label="Outcome" className="grid grid-cols-2 gap-2">
            {finishResults.map((r) => {
              const Icon = resultIcon[r];
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={result === r}
                  onClick={() => setResult(r)}
                  className={cn(
                    "flex h-12 cursor-pointer items-center gap-2.5 rounded-card border px-4 text-small font-semibold",
                    result === r
                      ? "border-accent-fill bg-accent-tint text-accent ring-1 ring-accent-fill"
                      : "border-border-strong text-ink-900 hover:bg-sunken",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" /> {r}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-2">
          <span className={caps}>What happened *</span>
          <input
            className={inputClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="One line"
          />
          {tried && noteError && <span className="text-caption text-over">{noteError}</span>}
        </label>

        {retry && (
          <div className="flex flex-col gap-2">
            <span className={caps}>New due date *</span>
            <DateInput
              aria-label="New due date"
              className={inputClass}
              value={dueDay}
              min={now ? isoDay(now) : undefined}
              onChange={(e) => setDueDay(e.target.value)}
            />
            {tried && dueError && <span className="text-caption text-over">{dueError}</span>}
          </div>
        )}

        {item.task.clientId && (
          <div className="flex flex-col gap-2">
            <span className={caps}>Attach</span>
            {file ? (
              <div className="flex items-center gap-3 rounded-card border border-border p-3">
                <FileText className="size-5 text-ink-500" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold">{file.name}</span>
                  <span className="text-caption text-ink-500">
                    Saves to {first}&rsquo;s Documents
                  </span>
                </span>
                <button
                  type="button"
                  aria-label="Remove file"
                  onClick={() => setFile(null)}
                  className="cursor-pointer text-ink-500 hover:text-over"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-card border border-dashed border-border-strong p-3 text-small font-semibold text-accent focus-within:shadow-focus hover:bg-sunken">
                <Paperclip className="size-4" aria-hidden="true" /> Choose a file (PDF, Word or
                image, up to 5 MB)
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className={caps}>This also updates</span>
          <ul className="flex flex-col gap-1.5 rounded-card border border-border p-3 text-small">
            {update ? (
              <>
                <li className="flex justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <Check className="size-4 text-healthy" aria-hidden="true" /> {update.label}
                  </span>
                  <b className="text-healthy">{update.after}</b>
                </li>
                {update.missing && (
                  <li className="flex items-center gap-2 text-ink-700">
                    <CircleAlert className="size-4 text-watch" aria-hidden="true" /> Still missing:{" "}
                    {update.missing}
                  </li>
                )}
              </>
            ) : (
              <li className="text-ink-700">
                {retry
                  ? "Stays in your open tasks with the new date."
                  : "Closes on Tasks and Today, and moves to the Done tab."}
              </li>
            )}
          </ul>
        </div>

        {!retry && (
          <div className="rounded-card border border-border p-3">
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={nextOn}
                aria-label="Create the next task"
                onClick={() => setNextOn((v) => !v)}
                className={cn(
                  "mt-0.5 flex h-6 w-11 flex-none cursor-pointer items-center rounded-full p-0.5",
                  nextOn ? "justify-end bg-accent-fill" : "justify-start bg-border-strong",
                )}
              >
                <span className="size-5 rounded-full bg-surface" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-small font-bold text-ink-900">Create the next task</p>
                <p className="text-caption text-ink-500">
                  Owner: {nextOwner.name} · due {dayText(Date.parse(dueAtOf(nextDay)))}
                </p>
              </div>
            </div>
            {nextOn && (
              <input
                aria-label="Next task"
                className={cn(inputClass, "mt-3")}
                value={nextTitle}
                onChange={(e) => setNextTitle(e.target.value)}
              />
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
