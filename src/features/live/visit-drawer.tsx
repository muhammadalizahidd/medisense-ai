"use client";

import {
  ArrowRight,
  Clock,
  Hand,
  House,
  type LucideIcon,
  MessageSquare,
  Phone,
  Target,
  TriangleAlert,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  ProgramTag,
  programLook,
  SettingTag,
  visitKindOf,
  visitKinds,
} from "@/components/ui/care-tags";
import { Sheet } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useNow, useResource, useSession } from "@/lib/live/client";
import { shortDate, timeOfDay } from "@/lib/live/time";
import type { ConversationDto } from "@/lib/live/types";
import { visitStages, type VisitDrawerDto } from "@/lib/live/visit-drawer";
import { ErrorNote, Skeleton } from "./bits";
import { CancelVisitPanel } from "./cancel-visit";
import { NoteSheet } from "./care-sheets";
import { ChangeRequestSheet } from "./change-request";
import { RequestSection } from "./schedule/request-section";
import type { ScheduleRequestDto } from "@/lib/live/schedule-view";
import { dayKey } from "./today/dates";
import { VisitBrief } from "./visit-brief";
import { VisitSheet, type Briefing } from "./visit-sheet";

type Limits = {
  planEnd: string | null;
  lines: {
    support: string;
    agreement: string | null;
    status: string;
    end: string | null;
    unit: string | null;
    quantity: number | null;
    frequency: string | null;
  }[];
};

/**
 * Everything about one visit, down the right edge: where it is, what to watch for, what it is
 * working towards and what can be done with it.
 */
export function VisitDrawer({
  visitId,
  onClose,
  onChanged,
  requests = [],
}: {
  visitId: string;
  onClose: () => void;
  onChanged: () => void;
  /** Change requests the patient made on this visit, from the schedule. */
  requests?: ScheduleRequestDto[];
}) {
  const state = useResource<VisitDrawerDto>(
    `/api/visits/${visitId}/drawer`,
    (e) => e.type === "care",
  );
  const brief = useResource<{ briefing: Briefing }>(`/api/visits/${visitId}/briefing`);
  const role = useSession().user?.role;
  const now = useNow() ?? 0;
  const [open, setOpen] = useState<"change" | "cancel" | "modality" | "record" | "note" | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const d = state.data;
  const b = brief.data?.briefing;
  if (!d) {
    return (
      <Sheet title="Visit" size="drawer" onClose={onClose}>
        {state.error ? (
          <ErrorNote message={state.error} onRetry={state.reload} />
        ) : (
          <Skeleton className="h-96" />
        )}
      </Sheet>
    );
  }

  const v = d.visit;
  const starts = Date.parse(v.start);
  const tele = v.modality === "Telehealth";
  const upcoming = v.status === "booked" || v.status === "tentative";
  const past = starts < now;
  const today = dayKey(starts) === dayKey(now);
  const signed =
    v.note !== null && v.note.status !== "Draft" && v.note.status !== "Pending Signature";
  const kind = visitKinds[visitKindOf(d.purpose)];
  const patient = `/therapist/patients/${v.clientId}`;
  const reload = () => {
    state.reload();
    brief.reload();
    onChanged();
  };

  async function record(body: unknown, done: string) {
    setBusy(true);
    try {
      await api(`/api/visits/${visitId}/drawer`, { body });
      toast(done, { tone: "success" });
      reload();
    } catch (e) {
      toast("Couldn't save that", { tone: "error", detail: e instanceof Error ? e.message : "" });
    } finally {
      setBusy(false);
    }
  }

  async function send(path: string, body: unknown, done: string) {
    setBusy(true);
    try {
      await api(path, { body });
      toast(done, { tone: "success" });
      setOpen(null);
      reload();
    } catch (e) {
      toast("Couldn't do that", { tone: "error", detail: e instanceof Error ? e.message : "" });
    } finally {
      setBusy(false);
    }
  }

  const stages = visitStages({
    status: v.status,
    confirmed: Boolean(v.confirmedByPatient),
    onTheWay: Boolean(d.onTheWayAt),
    arrived: Boolean(v.checkIn),
    finished: Boolean(v.checkOut),
    signed,
  });
  const gone = ["cancelled", "late-cancelled", "no-show", "rescheduled"].includes(v.status);

  const primary =
    v.status === "tentative" ? (
      <ButtonLink variant="primary" href="/therapist">
        Accept or decline
      </ButtonLink>
    ) : v.status === "booked" && tele && (today || v.checkIn) ? (
      <ButtonLink variant="primary" href={`/telehealth/room/${v.id}`}>
        Join video visit
        <ArrowRight className="size-4" aria-hidden="true" />
      </ButtonLink>
    ) : v.status === "booked" ? (
      <ButtonLink variant="primary" href={`/therapist/sessions/${v.id}`}>
        {v.checkIn ? "Continue visit" : "Start visit"}
        <ArrowRight className="size-4" aria-hidden="true" />
      </ButtonLink>
    ) : v.status === "completed" ? (
      <Button variant="primary" onClick={() => setOpen("note")}>
        {!v.note
          ? "Write note"
          : v.note.status === "Draft"
            ? "Finish note"
            : v.note.status === "Pending Signature"
              ? "Sign note"
              : "View note"}
      </Button>
    ) : null;

  const footer = (
    <>
      {primary}
      {v.status === "booked" &&
        !tele &&
        today &&
        !v.checkIn &&
        !d.onTheWayAt &&
        role === "therapist" && (
          <Button
            disabled={busy}
            onClick={() => record({ onTheWay: true }, "Marked as on the way")}
          >
            I&apos;m on the way
          </Button>
        )}
      {v.status === "booked" && !tele && (today || past) && (
        <Button onClick={() => setOpen("record")}>Check in here</Button>
      )}
      {upcoming && !past && <Button onClick={() => setOpen("change")}>Reschedule</Button>}
      {v.status === "booked" && !v.checkIn && (
        <Button onClick={() => setOpen("modality")}>
          {tele ? "Make in person" : "Make telehealth"}
        </Button>
      )}
      {v.status === "booked" && !past && !v.checkIn && (
        <Button onClick={() => setOpen("cancel")}>Cancel</Button>
      )}
      {v.status === "booked" && past && !v.checkIn && (
        <Button
          disabled={busy}
          onClick={() =>
            send(`/api/visits/${v.id}/outcome`, { outcome: "no-show" }, "Recorded: did not attend")
          }
        >
          Did not attend
        </Button>
      )}
      <ButtonLink href={patient}>Open patient</ButtonLink>
    </>
  );

  return (
    <>
      <Sheet
        title={v.clientName}
        size="drawer"
        onClose={onClose}
        footer={footer}
        eyebrow={
          <>
            <Tag tone="healthy" icon={kind.icon}>
              {kind.label}
              {d.series && ` ${d.series.index} of ${d.series.total}`}
            </Tag>
            <ProgramTag program={d.program} />
            {gone && <Tag tone="over">{v.status.replace("-", " ")}</Tag>}
          </>
        }
        description={
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              {shortDate(v.start)} · {timeOfDay(v.start)} – {timeOfDay(v.end)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Hand className="size-3.5" aria-hidden="true" />
              {v.discipline} · {v.therapistName}
            </span>
          </p>
        }
      >
        <div className="flex flex-col divide-y divide-border [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
          {!gone && (
            <ol aria-label="Visit progress" className="grid grid-cols-6 gap-1">
              {stages.map((s) => (
                <li key={s.label} className="text-center">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-1 rounded-full",
                      s.done ? "bg-accent-fill" : "bg-sunken",
                    )}
                  />
                  <span
                    className={cn(
                      "mt-1.5 block text-label leading-tight",
                      s.done ? "font-semibold text-accent" : "text-ink-500",
                    )}
                  >
                    {s.label}
                    <span className="sr-only">{s.done ? ", done" : ", not yet"}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {d.changeRequest && (
            <p className="flex gap-2 text-small text-over">
              <TriangleAlert className="mt-0.5 size-4 flex-none" aria-hidden="true" />
              <span>
                <strong className="font-semibold">The patient asked for a change: </strong>
                {d.changeRequest}
              </span>
            </p>
          )}

          <RequestSection requests={requests} onDone={reload} />

          <Section
            icon={House}
            title="Where"
            aside={<SettingTag mode={tele ? "Telehealth" : d.setting} />}
          >
            <Where
              d={d}
              busy={busy}
              onSave={(accessNotes) => record({ accessNotes }, "Access notes saved")}
            />
          </Section>

          <Section icon={TriangleAlert} title="Safety and consent">
            <div className="flex flex-wrap gap-1.5">
              {(b?.precautions ?? "")
                .split(";")
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => (
                  <Tag key={p} tone="over">
                    {p}
                  </Tag>
                ))}
              {b && !b.precautions && <Tag tone="neutral">No precautions recorded</Tag>}
              <Answer
                given={b?.consent ?? null}
                yes="Consent: care"
                no="Consent not recorded"
                noTone="watch"
              />
              <Answer given={d.recordingConsent} yes="Recording: yes" no="No recording" />
              <Answer given={d.aiNotesConsent} yes="AI notes: yes" no="AI notes: no" />
              {!v.confirmedByPatient && upcoming && (
                <Tag tone="watch">Not confirmed by patient</Tag>
              )}
            </div>
          </Section>

          {b?.plan && b.plan.goals.length > 0 && (
            <Section
              icon={Target}
              title="Goals for today"
              aside={
                <span className="text-caption font-semibold text-ink-700">plan {d.planRef}</span>
              }
            >
              <table className="w-full text-small">
                <thead>
                  <tr className="text-left text-label text-ink-500 uppercase">
                    <th className="py-1 font-semibold">Goal</th>
                    <th className="w-20 py-1 font-semibold">Last</th>
                    <th className="w-20 py-1 font-semibold">Target</th>
                  </tr>
                </thead>
                <tbody>
                  {b.plan.goals.map((g, i) => (
                    <tr key={g.id} className="align-top">
                      <td className="py-1.5 pr-2">
                        <span className="flex gap-2">
                          <span className="flex size-5.5 flex-none items-center justify-center rounded-full bg-accent-fill text-label font-bold text-on-accent">
                            G{i + 1}
                          </span>
                          <span className="font-medium text-ink-900">{g.description}</span>
                        </span>
                      </td>
                      <td className="py-1.5 text-ink-700">{g.current || "–"}</td>
                      <td className="py-1.5 text-ink-700">{g.target || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}

          <div>
            <VisitBrief
              visitId={v.id}
              briefing={b}
              loading={brief.loading}
              onDrafted={brief.reload}
            />
          </div>

          <ProgramBlock d={d} />

          <Section icon={Phone} title="Contact">
            <Contact d={d} phone={b?.phone ?? null} />
          </Section>
        </div>
      </Sheet>

      {open === "change" && (
        <ChangeRequestSheet
          appointmentId={v.id}
          title="Ask to reschedule"
          description={`${v.clientName} · ${shortDate(v.start)}, ${timeOfDay(v.start)}`}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            reload();
          }}
        />
      )}
      {open === "modality" && (
        <Sheet
          title={tele ? "Make this an in-person visit?" : "Make this a video visit?"}
          description="The patient and care team are told straight away."
          size="sm"
          above
          onClose={() => setOpen(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(null)}>
                Keep it as it is
              </Button>
              <Button
                variant="primary"
                loading={busy}
                onClick={() =>
                  send(
                    `/api/visits/${v.id}/modality`,
                    { modality: tele ? "In person" : "Telehealth" },
                    "Visit changed",
                  )
                }
              >
                {tele ? "Make in person" : "Make telehealth"}
              </Button>
            </>
          }
        >
          <p className="text-small text-ink-700">
            {v.clientName} · {shortDate(v.start)}, {timeOfDay(v.start)}
          </p>
        </Sheet>
      )}
      {open === "cancel" && (
        <Sheet
          title="Cancel or change a visit"
          description="The patient, therapist and care team are told straight away."
          above
          onClose={() => setOpen(null)}
        >
          <CancelVisitPanel visit={v} staff onClose={() => setOpen(null)} onChanged={reload} />
        </Sheet>
      )}
      {open === "record" && (
        <VisitSheet
          visit={v}
          onClose={() => setOpen(null)}
          onChanged={reload}
          onCheckedOut={() => {
            reload();
            setOpen("note");
          }}
        />
      )}
      {open === "note" && <NoteSheet visit={v} onClose={() => setOpen(null)} onSaved={reload} />}
    </>
  );
}

function Section({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: LucideIcon;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-label font-bold text-ink-500 uppercase">
          <Icon className="size-3.5" aria-hidden="true" />
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A consent answer that was actually given or refused; nothing when nobody has asked. */
function Answer({
  given,
  yes,
  no,
  noTone = "neutral",
}: {
  given: boolean | null;
  yes: string;
  no: string;
  noTone?: TagTone;
}) {
  if (given === null) return null;
  return <Tag tone={given ? "healthy" : noTone}>{given ? yes : no}</Tag>;
}

function Where({
  d,
  busy,
  onSave,
}: {
  d: VisitDrawerDto;
  busy: boolean;
  onSave: (notes: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [notes, setNotes] = useState("");
  const tele = d.visit.modality === "Telehealth";
  const upcoming = d.visit.status === "booked" || d.visit.status === "tentative";
  if (tele) return <p className="text-small text-ink-900">Video consultation</p>;
  return (
    <div className="text-small text-ink-900">
      <p>
        {d.address || "No address recorded"}
        {d.address && (
          <>
            {" · "}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                [d.address, d.suburb]
                  .filter((x, i) => i === 0 || !d.address.includes(x))
                  .join(", "),
              )}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent"
            >
              Map
            </a>
          </>
        )}
        {d.travelMinutes && ` · ${d.travelMinutes} min drive`}
      </p>
      {d.accessNotes ? (
        <p className="mt-1 text-ink-700">{d.accessNotes}</p>
      ) : adding ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(notes);
          }}
        >
          <input
            autoFocus
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-label="Access notes"
            placeholder="Entry, stairs, parking, pets"
            maxLength={300}
            className="h-9 min-w-0 flex-1 rounded-control border border-border-strong bg-surface px-3 text-small outline-none focus:shadow-focus"
          />
          <Button
            size="sm"
            variant="primary"
            type="submit"
            disabled={busy || notes.trim().length < 3}
          >
            Save
          </Button>
        </form>
      ) : (
        <p className="mt-1 flex items-center gap-1.5 text-watch">
          <TriangleAlert className="size-3.5 flex-none" aria-hidden="true" />
          No access notes yet
          {upcoming && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="cursor-pointer font-semibold text-accent"
            >
              Add
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** Only what a therapist may already see of the agreement: no payer, budget or prices. */
function ProgramBlock({ d }: { d: VisitDrawerDto }) {
  const { data } = useResource<{ constraints: Limits }>(
    `/api/care/therapist/funding/${d.visit.clientId}`,
  );
  const c = data?.constraints;
  const rows: [string, string][] = [];
  for (const l of c?.lines ?? []) {
    if (l.quantity === null) continue;
    rows.push([
      l.support,
      [
        `${l.quantity} ${l.unit?.toLowerCase() ?? "unit"}${l.quantity === 1 ? "" : "s"}`,
        l.frequency,
      ]
        .filter(Boolean)
        .join(" · "),
    ]);
    if (l.end) rows.push(["Agreed until", shortDate(l.end)]);
  }
  if (d.series)
    rows.push([
      "Sessions booked",
      `${d.series.total} · ${d.series.total - d.series.index} after this one`,
    ]);
  if (c?.planEnd) rows.push(["NDIS plan ends", shortDate(c.planEnd)]);
  if (rows.length === 0) return null;
  const Icon = programLook[d.program].icon;
  return (
    <Section icon={Icon} title={d.program}>
      <dl className="flex flex-col divide-y divide-dashed divide-border text-small">
        {rows.map(([label, value]) => (
          <div key={label + value} className="flex justify-between gap-3 py-1.5">
            <dt className="text-ink-700">{label}</dt>
            <dd className="text-right font-semibold text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Contact({ d, phone }: { d: VisitDrawerDto; phone: string | null }) {
  const chats = useResource<{ conversations: ConversationDto[] }>("/api/conversations");
  const chat = chats.data?.conversations.find((c) => c.clientId === d.visit.clientId);
  const first = d.visit.clientName.split(" ")[0];
  return (
    <div className="flex flex-col gap-2 text-small">
      {phone && <CallRow who={`${first} · phone`} phone={phone} />}
      {d.contact && (
        <CallRow who={`${d.contact.relationship} · ${d.contact.name}`} phone={d.contact.phone} />
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="text-ink-700">Messages</span>
        <ButtonLink size="sm" href={chat ? `/messages?c=${chat.id}` : "/messages"}>
          <MessageSquare className="size-3.5" aria-hidden="true" />
          Message
        </ButtonLink>
      </div>
    </div>
  );
}

function CallRow({ who, phone }: { who: string; phone: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-ink-700">{who}</span>
      <ButtonLink size="sm" href={`tel:${phone.replace(/\s/g, "")}`}>
        <Phone className="size-3.5" aria-hidden="true" />
        {phone}
      </ButtonLink>
    </div>
  );
}
