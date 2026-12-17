"use client";

import {
  AlarmClock,
  ArrowRight,
  CalendarCheck,
  CalendarX,
  CircleCheck,
  Info,
  Lock,
  type LucideIcon,
  MessageSquare,
  Phone,
  UserX,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag, SettingTag } from "@/components/ui/care-tags";
import { DateTimeInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { inputClass, Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useNow, useResource, useSession } from "@/lib/live/client";
import {
  addMinutes,
  cancelledBy,
  cancelledReasons,
  cancelNote,
  businessDaysNotice,
  contactResults,
  dnaNote,
  dnaReasons,
  isShortNotice,
  isoDay,
  nextBusinessDay,
  toldVia,
  waitOptions,
  type CloseOffDto,
  type CloseOffInput,
} from "@/lib/live/close-off";
import { nowInput, shortDate, timeOfDay } from "@/lib/live/time";
import { ErrorNote, Skeleton } from "./bits";
import { shortTherapy } from "./profile/therapist/shared";

type Outcome = "attended" | "dna" | "cancel";
type By = (typeof cancelledBy)[number]["value"];

const outcomes: { id: Outcome; label: string; icon: LucideIcon }[] = [
  { id: "attended", label: "Attended", icon: CircleCheck },
  { id: "dna", label: "Did not attend", icon: UserX },
  { id: "cancel", label: "Cancelled", icon: CalendarX },
];

/** Brisbane wall-clock "HH:mm" for a moment. */
const clockOf = (iso: string) =>
  new Date(Date.parse(iso) + 10 * 3_600_000).toISOString().slice(11, 16);

/**
 * Closing off a visit: the therapist records what happened. Facts only, so no prices, charges or
 * funding appear here.
 */
export function CloseOffSheet({
  visitId,
  initial,
  onClose,
  onSaved,
}: {
  visitId: string;
  /** Which outcome the sheet opens on, when the list already knows. */
  initial?: "dna" | "cancel";
  onClose: () => void;
  onSaved: () => void;
}) {
  const state = useResource<CloseOffDto>(`/api/visits/${visitId}/close-off`);
  const now = useNow();
  if (!state.data || now === null) {
    return (
      <Sheet title="Close off visit" size="drawer-wide" above onClose={onClose}>
        {state.error ? (
          <ErrorNote message={state.error} onRetry={state.reload} />
        ) : (
          <Skeleton className="h-96" />
        )}
      </Sheet>
    );
  }
  return (
    <CloseOffForm
      d={state.data}
      now={now}
      initial={initial}
      reload={state.reload}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function CloseOffForm({
  d,
  now,
  initial,
  reload,
  onClose,
  onSaved,
}: {
  d: CloseOffDto;
  now: number;
  initial?: "dna" | "cancel";
  reload: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const role = useSession().user?.role;
  const started = Date.parse(d.start) <= now;
  const first = d.patient.split(" ")[0] ?? d.patient;
  const tele = d.setting === "Telehealth";
  const kind = d.purpose.charAt(0) + d.purpose.slice(1).toLowerCase();
  const visitName = d.purpose === "Treatment Session" ? "session" : kind.toLowerCase();

  const [outcome, setOutcome] = useState<Outcome>(initial ?? (started ? "dna" : "cancel"));
  const [busy, setBusy] = useState(false);

  const [reason, setReason] = useState<(typeof dnaReasons)[number]>("No one home");
  const [arrivedEdit, setArrived] = useState<string | null>(null);
  const [waited, setWaited] = useState(15);
  const [leftEdit, setLeft] = useState<string | null>(null);
  const [unticked, setUnticked] = useState<string[]>([]);
  const [calling, setCalling] = useState(false);
  const [dnaEdit, setDnaNote] = useState<string | null>(null);
  const [rebookTask, setRebookTask] = useState(true);
  const [tellAdmin, setTellAdmin] = useState(true);
  const [safety, setSafety] = useState(false);

  const [by, setBy] = useState<By>("family");
  const [how, setHow] = useState<(typeof toldVia)[number]>("Phone");
  const [toldOn, setToldOn] = useState(() => nowInput(new Date(now)));
  const [toldBy, setToldBy] = useState(d.contacts[0] ?? "");
  const [why, setWhy] = useState<(typeof cancelledReasons)[number]>("Patient unwell");
  const [askAdmin, setAskAdmin] = useState(true);
  const [myself, setMyself] = useState(false);
  const [prefers, setPrefers] = useState("");
  const [cancelEdit, setCancelNote] = useState<string | null>(null);

  const arrived = arrivedEdit ?? clockOf(d.arrivedAt ?? d.start);
  const left = leftEdit ?? addMinutes(arrived, waited);
  const tried = d.attempts.filter((a) => !unticked.includes(a.id));
  const dnaText =
    dnaEdit ??
    dnaNote({
      visit: `${shortTherapy(d.discipline)} ${visitName}`,
      address: d.address,
      telehealth: tele,
      reason,
      arrived,
      waitedMinutes: waited,
      left,
      attempts: tried,
    });
  const cancelText =
    cancelEdit ??
    cancelNote({
      by,
      how,
      toldOn,
      toldBy,
      reason: why,
      visit: visitName,
      start: d.start,
      prefers,
    });

  const told = toldOn ? new Date(`${toldOn}:00+10:00`) : null;
  const start = new Date(d.start);
  const short = told !== null && told < start && isShortNotice(by, told, start);
  const blocked =
    outcome === "dna"
      ? !started
        ? `You can record this once the visit starts, ${timeOfDay(d.start)}.`
        : dnaText.trim().length < 10
          ? "Write a short note."
          : null
      : outcome === "cancel"
        ? told === null
          ? "Say when we were told."
          : told >= start
            ? "Nobody told us beforehand, so record Did not attend."
            : cancelText.trim().length < 10
              ? "Write a short note."
              : null
        : null;

  async function post(body: CloseOffInput) {
    await api(`/api/visits/${d.id}/close-off`, { body });
  }

  async function logContact(kind: "call" | "sms", result: string, text = "") {
    try {
      await post({ action: "contact", kind, result, text });
      setCalling(false);
      reload();
    } catch (e) {
      toast("Couldn't log that", { tone: "error", detail: e instanceof Error ? e.message : "" });
    }
  }

  async function save() {
    setBusy(true);
    try {
      await post(
        outcome === "dna"
          ? {
              action: "dna",
              reason,
              arrived,
              waitedMinutes: waited,
              left,
              contactIds: tried.map((a) => a.id),
              note: dnaText,
              rebookTask,
              tellAdmin,
              safety,
            }
          : {
              action: "cancel",
              by,
              how,
              toldOn,
              toldBy,
              reason: why,
              askAdmin: askAdmin || by === "me",
              prefers,
              note: cancelText,
            },
      );
      toast(outcome === "dna" ? "Recorded as did not attend" : "Visit cancelled", {
        tone: "success",
      });
      onSaved();
      onClose();
      if (outcome === "cancel" && myself) {
        // A full load, so the schedule reads the view and day even when it's already open.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/therapist/schedule?view=week&date=${isoDay(new Date(now))}`);
      }
    } catch (e) {
      toast("Couldn't save that", { tone: "error", detail: e instanceof Error ? e.message : "" });
    } finally {
      setBusy(false);
    }
  }

  const phone = d.phone?.replace(/\s/g, "");
  const sms = `Hi ${first}, ${d.therapist.split(" ")[0]} from Medisense is ${
    tele ? "ready" : "at your door"
  } for your ${timeOfDay(d.start)} visit. Please call or reply when you can.`;

  return (
    <Sheet
      title={`${d.patient} · ${d.session ? `Session ${d.session.current} of ${d.session.total}` : kind}`}
      size="drawer-wide"
      above
      onClose={onClose}
      eyebrow={
        <span className="inline-flex items-center gap-2 text-small text-ink-700">
          <CalendarCheck className="size-4 text-accent" aria-hidden="true" />
          Close off visit
        </span>
      }
      description={
        <>
          <p className="text-ink-500">
            {shortDate(d.start)} · {timeOfDay(d.start)} · {d.minutes} min
            {!tele && ` · ${d.address}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ProgramTag program={d.program} />
            {d.purpose !== "Treatment Session" && <Tag tone="neutral">{kind}</Tag>}
            <SettingTag mode={d.setting} />
            {d.flags.map((f) => (
              <Tag key={f} tone="watch">
                {f}
              </Tag>
            ))}
          </div>
        </>
      }
      footer={
        <>
          <Button onClick={onClose}>{outcome === "cancel" ? "Back" : "Cancel"}</Button>
          <span className="ml-auto text-caption text-ink-500">
            {outcome === "dna"
              ? `Saved to ${first}’s history`
              : outcome === "cancel"
                ? "Admin is told straight away"
                : ""}
          </span>
          {outcome === "attended" ? (
            <ButtonLink
              variant="primary"
              href={tele ? `/telehealth/room/${d.id}` : `/therapist/sessions/${d.id}`}
            >
              {d.arrivedAt ? "Continue visit" : "Check in and record"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          ) : (
            <Button variant="primary" loading={busy} disabled={blocked !== null} onClick={save}>
              {outcome === "dna" ? "Close off visit" : "Cancel visit"}
            </Button>
          )}
          {blocked && <p className="w-full text-right text-caption text-ink-500">{blocked}</p>}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Group label="What happened">
          <div
            role="radiogroup"
            aria-label="What happened"
            className="grid grid-cols-3 overflow-hidden rounded-control border border-border"
          >
            {outcomes.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={outcome === o.id}
                onClick={() => setOutcome(o.id)}
                className={cn(
                  "flex h-11 cursor-pointer items-center justify-center gap-2 border-l border-border text-small font-semibold first:border-l-0",
                  outcome === o.id
                    ? "bg-select text-on-select"
                    : "bg-surface text-ink-900 hover:bg-sunken",
                )}
              >
                <o.icon className="size-4" aria-hidden="true" />
                {o.label}
              </button>
            ))}
          </div>
        </Group>

        {outcome === "attended" && (
          <Note tone="info">
            Attendance is recorded by checking in and out, then signing the note.
          </Note>
        )}

        {outcome === "dna" && (
          <>
            <Group label="Reason">
              <Pills label="Reason" options={dnaReasons} value={reason} onChange={setReason} />
            </Group>
            <div className="grid grid-cols-3 gap-4">
              <Group label="Arrived">
                <input
                  type="time"
                  aria-label="Arrived"
                  value={arrived}
                  onChange={(e) => setArrived(e.target.value || null)}
                  className={inputClass}
                />
              </Group>
              <Group label="Waited">
                <Select
                  aria-label="Waited"
                  value={waited}
                  onChange={(e) => setWaited(Number(e.target.value))}
                >
                  {waitOptions.map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </Select>
              </Group>
              <Group label="Left">
                <input
                  type="time"
                  aria-label="Left"
                  value={left}
                  onChange={(e) => setLeft(e.target.value || null)}
                  className={inputClass}
                />
              </Group>
            </div>
            <Group label="Tried to contact">
              {d.attempts.length === 0 && (
                <p className="text-small text-ink-500">No calls or messages logged yet.</p>
              )}
              {d.attempts.map((a) => (
                <Tick
                  key={a.id}
                  checked={!unticked.includes(a.id)}
                  onChange={(on) =>
                    setUnticked((list) => (on ? list.filter((x) => x !== a.id) : [...list, a.id]))
                  }
                  title={`${a.kind === "call" ? `Called ${first}` : "SMS sent"} at ${timeOfDay(a.at)}`}
                  detail={a.kind === "sms" ? `“${a.text}”` : a.result}
                />
              ))}
              {calling ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-small text-ink-700">How did the call go?</span>
                  {contactResults.call.map((r) => (
                    <Button key={r} size="sm" onClick={() => logContact("call", r)}>
                      {r}
                    </Button>
                  ))}
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setCalling(true);
                      if (phone) window.location.href = `tel:${phone}`;
                    }}
                  >
                    <Phone className="size-3.5" aria-hidden="true" />
                    Call {first}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (phone)
                        window.location.href = `sms:${phone}?body=${encodeURIComponent(sms)}`;
                      void logContact("sms", "Sent", sms);
                    }}
                  >
                    <MessageSquare className="size-3.5" aria-hidden="true" />
                    Send SMS
                  </Button>
                </div>
              )}
            </Group>
            <Group label="Short note" hint="drafted for you, edit if needed">
              <Area label="Short note" value={dnaText} onChange={setDnaNote} />
            </Group>
            <Note tone="info">
              <strong className="font-semibold">Doesn’t count as a session.</strong>
              {d.session &&
                ` ${first} is still on session ${d.session.current} of ${d.session.total} · ${d.session.left} left.`}
            </Note>
            <Group label="Next steps">
              {role === "therapist" && (
                <Tick
                  checked={rebookTask}
                  onChange={setRebookTask}
                  title={`Task: Call ${first} to rebook`}
                  detail={`${d.therapist.split(" ")[0]} · due ${shortDate(`${nextBusinessDay(new Date(now))}T12:00:00+10:00`)}`}
                />
              )}
              <Tick
                checked={tellAdmin}
                onChange={setTellAdmin}
                title="Tell admin to review"
                detail={`Admin decides what happens next for ${d.program}`}
              />
              <Tick
                checked={safety}
                onChange={setSafety}
                title="Safety concern about this visit"
                detail="Opens an incident report"
              />
            </Group>
            <Note tone="locked">
              Charging and insurer contact are handled by admin. You only record what happened.
            </Note>
          </>
        )}

        {outcome === "cancel" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Group label="Who cancelled">
                <Pills
                  label="Who cancelled"
                  options={cancelledBy.map((c) => c.value)}
                  text={(v) => cancelledBy.find((c) => c.value === v)?.label ?? v}
                  value={by}
                  onChange={setBy}
                />
              </Group>
              {by === "family" && (
                <Group label="How we were told">
                  <Pills label="How we were told" options={toldVia} value={how} onChange={setHow} />
                </Group>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Group label={by === "family" ? "Told on" : "Cancelled on"}>
                <DateTimeInput
                  aria-label={by === "family" ? "Told on" : "Cancelled on"}
                  value={toldOn}
                  max={nowInput(new Date(now))}
                  onChange={(e) => setToldOn(e.target.value)}
                />
              </Group>
              {by === "family" && (
                <Group label="Told by">
                  <Select
                    aria-label="Told by"
                    value={toldBy}
                    onChange={(e) => setToldBy(e.target.value)}
                  >
                    {d.contacts.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </Group>
              )}
            </div>
            <Group label="Reason">
              <Pills label="Reason" options={cancelledReasons} value={why} onChange={setWhy} />
            </Group>
            {short && told && (
              <Note tone="short">
                <strong className="font-semibold">Short notice</strong> · told{" "}
                {businessDaysNotice(told, start)} business day
                {businessDaysNotice(told, start) === 1 ? "" : "s"} before the visit (less than 2).
                Worked out from the date and time you entered.
              </Note>
            )}
            <Group label="Rebook">
              <Tick
                checked={askAdmin || by === "me"}
                onChange={(on) => {
                  setAskAdmin(on);
                  if (on) setMyself(false);
                }}
                title="Ask admin to rebook"
                detail={
                  by === "me" ? "Admin tells the family" : "With the days and times they prefer"
                }
              />
              {(askAdmin || by === "me") && (
                <input
                  aria-label="Preferred days and times"
                  placeholder="Preferred days and times, e.g. Thu or Fri after 1 pm"
                  value={prefers}
                  maxLength={160}
                  onChange={(e) => setPrefers(e.target.value)}
                  className={inputClass}
                />
              )}
              <Tick
                checked={myself}
                onChange={(on) => {
                  setMyself(on);
                  if (on) setAskAdmin(false);
                }}
                title="I’ll offer a time myself"
                detail="Opens the schedule with free times"
              />
            </Group>
            <Group label="Short note">
              <Area label="Short note" value={cancelText} onChange={setCancelNote} />
            </Group>
            <Note tone="info">
              {d.isAssessment ? (
                <>
                  The assessment stays <strong className="font-semibold">to book</strong>. Anything
                  already prepared is kept.
                </>
              ) : (
                <>
                  This session goes back to the plan’s{" "}
                  <strong className="font-semibold">sessions to book</strong>.
                </>
              )}
            </Note>
            <Note tone="locked">
              Whether a cancellation is charged is decided by admin. You only record who, when and
              why.
            </Note>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-2">
      <h3 className="text-label font-bold text-ink-500 uppercase">
        {label}
        {hint && <span className="text-accent normal-case"> · {hint}</span>}
      </h3>
      {children}
    </section>
  );
}

function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
  text = (v) => v,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  text?: (value: T) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "h-9 cursor-pointer rounded-full border px-4 text-small font-semibold",
            value === o
              ? "border-accent-fill bg-accent-fill text-on-accent"
              : "border-border bg-surface text-ink-900 hover:bg-sunken",
          )}
        >
          {text(o)}
        </button>
      ))}
    </div>
  );
}

function Tick({
  checked,
  onChange,
  title,
  detail,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  title: string;
  detail: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4.5 flex-none accent-accent-fill"
      />
      <span className="min-w-0">
        <span className="block text-small text-ink-900">{title}</span>
        <span className="block text-caption text-ink-500">{detail}</span>
      </span>
    </label>
  );
}

function Area({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <textarea
      aria-label={label}
      rows={4}
      maxLength={1500}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputClass, "h-auto py-3")}
    />
  );
}

const notes = {
  info: { icon: Info, box: "bg-available-bg", mark: "text-available" },
  short: { icon: AlarmClock, box: "bg-watch-bg", mark: "text-watch" },
  locked: { icon: Lock, box: "bg-sunken", mark: "text-ink-500" },
};

function Note({ tone, children }: { tone: keyof typeof notes; children: ReactNode }) {
  const { icon: Icon, box, mark } = notes[tone];
  return (
    <p className={cn("flex gap-3 rounded-card px-4 py-3 text-small text-ink-900", box)}>
      <Icon className={cn("mt-0.5 size-4 flex-none", mark)} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
