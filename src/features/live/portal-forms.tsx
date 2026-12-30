"use client";

import { CalendarPlus, Check, TriangleAlert } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { classifyCancellation } from "@/lib/live/cancellation";
import { CANCELLATION_NOTICE_HOURS, cancelReasons } from "@/lib/live/catalogue";
import { api, ApiError, useNow } from "@/lib/live/client";
import {
  bookingDays,
  bookingPlaces,
  bookingTimes,
  docCategories,
  MAX_UPLOAD,
  uploadTypes,
  type PortalAction,
  type PortalAppointment,
  type PortalDto,
} from "@/lib/live/portal";
import { relativeTime, slotLabel, timeOfDay } from "@/lib/live/time";
import { Choice, TextArea, TextField, Tick } from "./form-bits";

/*
 * What patients and families fill in or answer: one set of forms, used by the website and the
 * patient app, so both follow the same rules and read the same.
 */

export type Run = (action: PortalAction) => Promise<boolean>;

/** Sends one portal action, says what happened, and loads the answer. */
export async function sendPortal(action: PortalAction, reload: () => void) {
  try {
    const r = await api<{ message: string }>("/api/patient/portal", { body: action });
    toast(r.message, { tone: "success" });
    reload();
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "That didn't go through. Try again.", {
      tone: "error",
    });
    return false;
  }
}

export const firstOf = (name: string) => name.split(" ")[0] ?? name;

/** Submits once at a time and closes when it went through. */
function useSubmit(run: Run, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const submit = async (action: PortalAction) => {
    if (busy) return;
    setBusy(true);
    const ok = await run(action);
    setBusy(false);
    if (ok) onDone();
  };
  return { busy, submit };
}

/** Says whose record this is, when it isn't the reader's own. */
export function ForPerson({ who }: { who: string | null }) {
  if (!who) return null;
  return (
    <p className="rounded-control bg-accent-tint px-3 py-2 text-small font-semibold text-accent">
      For {who}
    </p>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2 pt-1">{children}</div>;
}

/* ------------------------------------------------------------------ visits */

/** Ask for a visit with a service they already have. It is a request until admin books it. */
export function VisitRequestForm({
  d,
  who,
  run,
  onDone,
  startWith,
}: {
  d: PortalDto;
  /** The service already chosen, by its needId. */
  startWith?: string;
  who: string | null;
  run: Run;
  onDone: () => void;
}) {
  const [needId, setNeed] = useState(startWith ?? d.bookable[0]?.needId ?? "");
  const [place, setPlace] = useState<(typeof bookingPlaces)[number]>("Home");
  const [days, setDays] = useState<(typeof bookingDays)[number][]>([]);
  const [time, setTime] = useState<(typeof bookingTimes)[number]>("Any time");
  const [note, setNote] = useState("");
  const { busy, submit } = useSubmit(run, onDone);
  const label = (b: PortalDto["bookable"][number]) => `${b.service} with ${b.clinician}`;
  const chosen = d.bookable.find((b) => b.needId === needId);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ type: "booking", needId, place, days, time, note });
      }}
    >
      <ForPerson who={who} />
      <Choice
        label="Service"
        options={d.bookable.map(label)}
        value={chosen ? label(chosen) : ""}
        onChange={(v) => setNeed(d.bookable.find((b) => label(b) === v)?.needId ?? "")}
      />
      <Choice label="Where" options={bookingPlaces} value={place} onChange={setPlace} />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-caption font-semibold text-ink-700">
          Days that suit (leave empty for any)
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {bookingDays.map((day) => {
            const on = days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() => setDays(on ? days.filter((x) => x !== day) : [...days, day])}
                className={cn(
                  "flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors md:h-9",
                  on
                    ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                    : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
                )}
              >
                {on && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                {day}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Choice label="Time of day" options={bookingTimes} value={time} onChange={setTime} />
      <TextArea
        label="Anything that helps us"
        rows={2}
        maxLength={400}
        assist={false}
        value={note}
        onChange={setNote}
        placeholder="For example, after school pick-up"
      />
      <p className="text-small text-ink-700">
        This is a request, not a booking. Our team answers within 1 business day.
      </p>
      <Actions>
        <Button onClick={onDone}>Back</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!needId}>
          Send request
        </Button>
      </Actions>
    </form>
  );
}

const CHANGE = {
  time: "A different day or time",
  telehealth: "Make it telehealth",
  location: "A different place",
  therapist: "A different therapist",
} as const;
type ChangeKind = keyof typeof CHANGE;

/** Ask to change a booked visit. The visit stays as it is until the team answers. */
export function ChangeVisitForm({
  a,
  who,
  run,
  onDone,
}: {
  a: PortalAppointment;
  who: string | null;
  run: Run;
  onDone: () => void;
}) {
  const kinds = (Object.keys(CHANGE) as ChangeKind[]).filter(
    (k) => k !== "telehealth" || !/tele|video/i.test(a.mode),
  );
  const [kind, setKind] = useState<ChangeKind>("time");
  const [reason, setReason] = useState("");
  const { busy, submit } = useSubmit(run, onDone);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ type: "change", appointmentId: a.id, kind, reason });
      }}
    >
      <ForPerson who={who} />
      <VisitLine a={a} />
      <Choice
        label="What would you like to change?"
        options={kinds.map((k) => CHANGE[k])}
        value={CHANGE[kind]}
        onChange={(v) => setKind(kinds.find((k) => CHANGE[k] === v) ?? "time")}
      />
      <TextArea
        label="What would suit you?"
        required
        rows={3}
        maxLength={400}
        assist={false}
        value={reason}
        onChange={setReason}
        placeholder="For example, Tuesday or Thursday after 3 pm"
      />
      <p className="text-small text-ink-700">
        Your visit stays booked until our team answers, within 1 business day.
      </p>
      <Actions>
        <Button onClick={onDone}>Back</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={reason.trim().length < 3}>
          Send request
        </Button>
      </Actions>
    </form>
  );
}

/** Cancel straight away, with the 48-hour rule read first. */
export function CancelVisitForm({
  a,
  who,
  run,
  onDone,
  onChangeInstead,
}: {
  a: PortalAppointment;
  who: string | null;
  run: Run;
  onDone: () => void;
  onChangeInstead?: () => void;
}) {
  const now = useNow();
  const [reason, setReason] = useState<(typeof cancelReasons)[number] | "">("");
  const [note, setNote] = useState("");
  const [lateOk, setLateOk] = useState(false);
  const { busy, submit } = useSubmit(run, onDone);
  const late =
    now !== null && classifyCancellation(new Date(a.start), new Date(now), "client").late;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason) void submit({ type: "cancel", appointmentId: a.id, reason, note, lateOk });
      }}
    >
      <ForPerson who={who} />
      <VisitLine a={a} />
      {late ? (
        <div className="rounded-card border border-watch-dot bg-watch-bg p-4 text-small text-ink-900">
          <p className="flex items-center gap-2 font-semibold text-watch">
            <TriangleAlert className="size-4 flex-none" aria-hidden="true" />
            This is a late cancellation
          </p>
          <p className="mt-1">
            The visit is less than {CANCELLATION_NOTICE_HOURS} hours away. It may be charged under
            your service agreement.
          </p>
        </div>
      ) : (
        <p className="rounded-card bg-healthy-bg p-4 text-small text-ink-900">
          You&apos;re giving more than {CANCELLATION_NOTICE_HOURS} hours&apos; notice, so this
          isn&apos;t a late cancellation.
        </p>
      )}
      <Choice
        label="Why are you cancelling?"
        options={cancelReasons.filter((r) => r !== "Clinician unwell or unavailable")}
        value={reason}
        onChange={setReason}
      />
      <TextArea
        label="Anything else"
        rows={2}
        maxLength={300}
        assist={false}
        value={note}
        onChange={setNote}
      />
      {late && (
        <Tick checked={lateOk} onChange={setLateOk}>
          I understand this counts as a late cancellation.
        </Tick>
      )}
      <Actions>
        <Button onClick={onDone}>Keep the visit</Button>
        {onChangeInstead && <Button onClick={onChangeInstead}>Ask for a new time</Button>}
        <Button
          type="submit"
          variant="danger-solid"
          loading={busy}
          disabled={!reason || (late && !lateOk)}
        >
          Cancel this visit
        </Button>
      </Actions>
    </form>
  );
}

function VisitLine({ a }: { a: PortalAppointment }) {
  return (
    <p className="rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700">
      <b className="block text-body text-ink-900">{slotLabel(a.start)}</b>
      {a.service} with {a.clinician}
    </p>
  );
}

/** New times the team offered: pick one, or say none suit. */
export function OfferedTimes({ offer, run }: { offer: PortalDto["offers"][number]; run: Run }) {
  const [none, setNone] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (key: string, action: PortalAction) => {
    setBusy(key);
    await run(action);
    setBusy(null);
  };
  return (
    <section className="rounded-card border border-l-4 border-border border-l-watch-dot bg-surface p-4">
      <p className="label-caps text-watch">New times for you</p>
      <p className="mt-1 text-body font-semibold text-ink-900">
        {offer.service} with {offer.clinician}
      </p>
      <p className="text-small text-ink-500">Booked now for {slotLabel(offer.now)}</p>
      {none || offer.options.length === 0 ? (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void go("none", { type: "pick-none", id: offer.id, text });
          }}
        >
          {offer.options.length === 0 && (
            <p className="text-small text-ink-700">These times have passed. Ask us for others.</p>
          )}
          <TextArea
            label="What would suit you?"
            rows={2}
            maxLength={300}
            assist={false}
            value={text}
            onChange={setText}
          />
          <div className="flex flex-wrap gap-2">
            {offer.options.length > 0 && <Button onClick={() => setNone(false)}>Back</Button>}
            <Button type="submit" variant="primary" loading={busy === "none"}>
              Ask for other times
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {offer.options.map((o) => (
            <Button
              key={o.index}
              variant="primary"
              className="max-md:h-11"
              loading={busy === String(o.index)}
              disabled={busy !== null}
              onClick={() =>
                void go(String(o.index), { type: "pick", id: offer.id, option: o.index })
              }
            >
              {slotLabel(o.start)}
            </Button>
          ))}
          <Button className="max-md:h-11" disabled={busy !== null} onClick={() => setNone(true)}>
            None of these suit
          </Button>
        </div>
      )}
    </section>
  );
}

/** "Is another therapist OK?" while the usual one is away. */
export function CoverQuestion({ q, run }: { q: PortalDto["questions"][number]; run: Run }) {
  const [busy, setBusy] = useState<boolean | null>(null);
  const answer = async (agreed: boolean) => {
    setBusy(agreed);
    await run({ type: "cover", visitId: q.visitId, agreed });
    setBusy(null);
  };
  return (
    <section className="rounded-card border border-l-4 border-border border-l-watch-dot bg-surface p-4">
      <p className="label-caps text-watch">Question for you</p>
      <p className="mt-1 text-body font-semibold text-ink-900">
        {q.usual} is away on {slotLabel(q.start)}
      </p>
      <p className="text-small text-ink-700">Is it OK if {q.cover} comes instead?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          className="max-md:h-11"
          loading={busy === true}
          disabled={busy !== null}
          onClick={() => void answer(true)}
        >
          Yes, that&apos;s OK
        </Button>
        <Button
          className="max-md:h-11"
          loading={busy === false}
          disabled={busy !== null}
          onClick={() => void answer(false)}
        >
          No, I&apos;ll wait for {firstOf(q.usual)}
        </Button>
      </div>
    </section>
  );
}

const requestTone: Record<PortalDto["bookingRequests"][number]["status"], TagTone> = {
  Requested: "available",
  Booked: "healthy",
  Declined: "over",
  Withdrawn: "neutral",
};

/** Visits they asked for, with the team's answer. */
export function VisitRequests({ d, run }: { d: PortalDto; run: Run }) {
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <ul className="divide-y divide-border">
      {d.bookingRequests.map((b) => (
        <li key={b.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 text-small">
          <span className="min-w-48 flex-1">
            <b className="block text-body text-ink-900">
              {b.service}
              {b.clinician ? ` with ${b.clinician}` : ""}
            </b>
            <span className="block text-ink-700">
              {b.place} · {b.when}
            </span>
            {b.answer && (
              <span className="mt-1 block text-ink-900">
                {b.status === "Declined" ? "Why: " : ""}
                {b.answer}
              </span>
            )}
            <span className="block text-ink-500">Asked {relativeTime(b.at)}</span>
          </span>
          <span className="flex items-center gap-2">
            <Tag tone={requestTone[b.status]}>{b.status}</Tag>
            {b.status === "Requested" && (
              <Button
                size="sm"
                variant="ghost"
                loading={busy === b.id}
                onClick={async () => {
                  setBusy(b.id);
                  await run({ type: "booking-withdraw", id: b.id });
                  setBusy(null);
                }}
              >
                Withdraw
              </Button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ details */

export type UpdateKind = "phone" | "email" | "address" | "health";

export const updateTitle: Record<UpdateKind, string> = {
  phone: "Change mobile number",
  email: "Change email",
  address: "Change address",
  health: "Tell us about a health change",
};

/** A change to someone's details. Our team checks it before the record changes. */
export function UpdateForm({
  kind,
  who,
  run,
  onDone,
}: {
  kind: UpdateKind;
  who: string | null;
  run: Run;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [street, setStreet] = useState("");
  const [suburb, setSuburb] = useState("");
  const [postcode, setPostcode] = useState("");
  const { busy, submit } = useSubmit(run, onDone);
  const ready =
    kind === "address"
      ? street.trim().length > 2 && suburb.trim().length > 1 && /^4\d{3}$/.test(postcode)
      : text.trim().length > 4;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(
          kind === "address"
            ? { type: "address", street, suburb, postcode }
            : kind === "health"
              ? { type: "health", text }
              : { type: "contact", field: kind, to: text },
        );
      }}
    >
      <ForPerson who={who} />
      {kind === "address" ? (
        <>
          <TextField label="Street address" required value={street} onChange={setStreet} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Suburb" required value={suburb} onChange={setSuburb} />
            <TextField
              label="Postcode"
              required
              value={postcode}
              onChange={setPostcode}
              hint="Queensland, starting with 4"
            />
          </div>
        </>
      ) : kind === "health" ? (
        <TextArea
          label="What changed?"
          required
          rows={4}
          maxLength={600}
          assist={false}
          value={text}
          onChange={setText}
          placeholder="For example, a new medicine, an allergy or a fall"
        />
      ) : (
        <TextField
          label={kind === "phone" ? "New mobile number" : "New email"}
          type={kind === "phone" ? "tel" : "email"}
          required
          value={text}
          onChange={setText}
          hint={
            kind === "email"
              ? "Used for letters and visit news. The email you sign in with stays the same."
              : undefined
          }
        />
      )}
      <p className="text-small text-ink-700">
        {kind === "health"
          ? "Our team reads this and passes it to the therapist before the next visit. In an emergency call 000."
          : "Our team checks this first, then updates the record."}
      </p>
      <Actions>
        <Button onClick={onDone}>Back</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!ready}>
          Send
        </Button>
      </Actions>
    </form>
  );
}

const updateTone: Record<PortalDto["updates"][number]["status"], TagTone> = {
  "Being checked": "available",
  "Question for you": "watch",
  Approved: "healthy",
  Declined: "over",
};

/** Changes they sent, what we asked back, and why one wasn't made. */
export function UpdateList({ updates, run }: { updates: PortalDto["updates"]; run: Run }) {
  return (
    <ul className="divide-y divide-border">
      {updates.map((u) => (
        <li key={u.id} className="px-5 py-4 text-small">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <b className="block text-body text-ink-900">{u.label}</b>
              <span className="block break-words text-ink-700">{u.text}</span>
              {u.reason && <span className="mt-1 block text-ink-900">Why not: {u.reason}</span>}
              <span className="block text-ink-500">Sent {relativeTime(u.at)}</span>
            </span>
            <Tag tone={updateTone[u.status]}>{u.status}</Tag>
          </div>
          {u.question && <UpdateReply u={u} run={run} />}
        </li>
      ))}
    </ul>
  );
}

function UpdateReply({ u, run }: { u: PortalDto["updates"][number]; run: Run }) {
  const [text, setText] = useState("");
  const { busy, submit } = useSubmit(run, () => setText(""));
  return (
    <form
      className="mt-3 flex flex-col gap-3 rounded-card bg-watch-bg p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ type: "update-reply", id: u.id, text });
      }}
    >
      <p className="font-semibold text-ink-900">{u.question}</p>
      <TextArea
        label="Your answer"
        required
        rows={2}
        maxLength={600}
        assist={false}
        value={text}
        onChange={setText}
      />
      <Button
        type="submit"
        size="sm"
        variant="primary"
        className="self-start"
        loading={busy}
        disabled={!text.trim()}
      >
        Send answer
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ documents */

/** Sends a file for the patient's record. Our team checks it. */
export function UploadForm({ who, onDone }: { who: string | null; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<(typeof docCategories)[number]>("NDIS Plan");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrong =
    file && !(uploadTypes as readonly string[]).includes(file.type)
      ? "Choose a PDF, JPG, PNG or Word document."
      : file && file.size > MAX_UPLOAD
        ? "Choose a file up to 4 MB."
        : undefined;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file || busy) return;
        setBusy(true);
        const form = new FormData();
        form.set("file", file);
        form.set("category", category);
        form.set("consent", consent ? "yes" : "");
        try {
          const r = await fetch("/api/patient/documents", { method: "POST", body: form });
          const data = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
          if (!r.ok) throw new Error(data.error ?? "The file didn't send. Try again.");
          toast(data.message ?? "Document sent.", { tone: "success" });
          onDone();
        } catch (err) {
          toast(err instanceof Error ? err.message : "The file didn't send. Try again.", {
            tone: "error",
          });
        }
        setBusy(false);
      }}
    >
      <ForPerson who={who} />
      <Field label="File" hint="PDF, JPG, PNG or Word, up to 4 MB" error={wrong}>
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.docx"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className={cn(inputClass, "h-auto py-2.5")}
        />
      </Field>
      <Choice label="What is it?" options={docCategories} value={category} onChange={setCategory} />
      <Tick checked={consent} onChange={setConsent}>
        I&apos;m happy for Medisense to keep this with the patient&apos;s record.
      </Tick>
      <Actions>
        <Button onClick={onDone}>Back</Button>
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!file || !!wrong || !consent}
        >
          Send
        </Button>
      </Actions>
    </form>
  );
}

/* ------------------------------------------------------------------ calendar */

const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const plain = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");

/** A calendar file for one visit. It names no health detail, because calendars are often shared. */
export function calendarFile(a: Pick<PortalAppointment, "id" | "start" | "end" | "clinician">) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Medisense//Patient portal//EN",
    "BEGIN:VEVENT",
    `UID:${a.id}@medisense`,
    `DTSTAMP:${stamp(a.start)}`,
    `DTSTART:${stamp(a.start)}`,
    `DTEND:${stamp(a.end)}`,
    `SUMMARY:${plain(`Medisense visit with ${a.clinician}`)}`,
    `DESCRIPTION:${plain(`To change or cancel, open your Medisense portal. ${CANCELLATION_NOTICE_HOURS} hours' notice, please.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function CalendarButton({ a, className }: { a: PortalAppointment; className?: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      className={className}
      aria-label={`Add ${slotLabel(a.start)} to my calendar`}
      onClick={() => {
        const url = URL.createObjectURL(new Blob([calendarFile(a)], { type: "text/calendar" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `medisense-visit-${timeOfDay(a.start).replace(/\W/g, "")}.ics`;
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      <CalendarPlus className="size-4" aria-hidden="true" />
      Add to my calendar
    </Button>
  );
}
