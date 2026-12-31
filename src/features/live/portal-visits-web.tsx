"use client";

import { CalendarPlus, CalendarX, Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { FamilyPatientDto } from "@/lib/live/family";
import type { PortalAppointment, PortalDto } from "@/lib/live/portal";
import { relativeTime, shortDate, timeOfDay } from "@/lib/live/time";
import { Chip, Empty, FlowHeader, Footnote } from "@/features/admin-flow/ui";
import {
  CalendarButton,
  CancelVisitForm,
  ChangeVisitForm,
  CoverQuestion,
  OfferedTimes,
  VisitRequestForm,
  VisitRequests,
  type Run,
} from "./portal-forms";
import { DateBlock, JoinButton, ListPanel, visitStatus, VisitKind, type Go } from "./portal-kit";

type Show = "upcoming" | "past" | "requests";
export type Doing = { what: "change" | "cancel"; a: PortalAppointment };

/** The request form in a sheet, opened from Home and Visits. */
export function VisitRequestSheet({
  d,
  who,
  run,
  onClose,
  onRequests,
  startWith,
}: {
  d: PortalDto;
  who: string | null;
  run: Run;
  startWith?: string;
  onClose: () => void;
  onRequests: () => void;
}) {
  return (
    <Sheet title="Request a visit" onClose={onClose} size="md">
      {d.bookable.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <p className="text-body text-ink-700">
            You can ask for a visit once a therapist is matched to {who ?? "you"}. If you need a new
            service, request therapy instead.
          </p>
          <Button
            variant="primary"
            onClick={() => {
              onClose();
              onRequests();
            }}
          >
            Go to therapy requests
          </Button>
        </div>
      ) : (
        <VisitRequestForm d={d} who={who} run={run} onDone={onClose} startWith={startWith} />
      )}
    </Sheet>
  );
}

export function VisitSheets({
  doing,
  who,
  run,
  onChange,
}: {
  doing: Doing | null;
  who: string | null;
  run: Run;
  onChange: (next: Doing | null) => void;
}) {
  if (!doing) return null;
  const close = () => onChange(null);
  return (
    <Sheet
      title={doing.what === "change" ? "Ask to change this visit" : "Cancel this visit?"}
      onClose={close}
      size="md"
    >
      {doing.what === "change" ? (
        <ChangeVisitForm a={doing.a} who={who} run={run} onDone={close} />
      ) : (
        <CancelVisitForm
          a={doing.a}
          who={who}
          run={run}
          onDone={close}
          onChangeInstead={
            doing.a.changeRequest && doing.a.changeRequest.status !== "Declined"
              ? undefined
              : () => onChange({ what: "change", a: doing.a })
          }
        />
      )}
    </Sheet>
  );
}

export function VisitsView({
  d,
  who,
  people,
  run,
  go,
  onOpenPerson,
}: {
  d: PortalDto;
  /** Whose record this is, when it isn't the reader's own. */
  who: string | null;
  people: FamilyPatientDto[];
  run: Run;
  go: Go;
  onOpenPerson: (p: FamilyPatientDto) => void;
}) {
  const [show, setShow] = useState<Show>("upcoming");
  const [everyone, setEveryone] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [asking, setAsking] = useState(false);
  const [doing, setDoing] = useState<Doing | null>(null);
  const upcoming = d.appointments.filter((a) => a.status === "Upcoming");
  const past = d.appointments.filter((a) => a.status !== "Upcoming").reverse();
  const rows = show === "past" ? past : upcoming;
  const selected = rows.find((a) => a.id === picked) ?? rows[0];
  const answers = d.offers.length + d.questions.length;
  const name = who ? who.split(" ")[0] : null;

  return (
    <div className="space-y-5">
      <FlowHeader
        title={who && !everyone ? `${name}'s visits` : "Visits"}
        sub="Every visit in one place. Join a video visit here 15 minutes before it starts."
        actions={
          <>
            {people.length > 1 && (
              <Button onClick={() => setEveryone(!everyone)} aria-pressed={everyone}>
                <Users className="size-4" aria-hidden="true" />
                {everyone ? `Only ${name ?? "mine"}` : "Everyone's visits"}
              </Button>
            )}
            <Button variant="primary" onClick={() => setAsking(true)}>
              <CalendarPlus className="size-4" aria-hidden="true" />
              Request a visit
            </Button>
          </>
        }
      />
      {everyone ? (
        <EveryoneList people={people} onOpenPerson={onOpenPerson} />
      ) : (
        <>
          {answers > 0 && (
            <div className="grid gap-3 lg:grid-cols-2">
              {d.offers.map((o) => (
                <OfferedTimes key={o.id} offer={o} run={run} />
              ))}
              {d.questions.map((q) => (
                <CoverQuestion key={q.visitId} q={q} run={run} />
              ))}
            </div>
          )}
          <div role="group" aria-label="Which visits" className="flex flex-wrap gap-2">
            {(
              [
                ["upcoming", "Coming up", upcoming.length],
                ["requests", "Asked for", d.bookingRequests.length],
                ["past", "Past", past.length],
              ] as const
            ).map(([id, label, count]) => (
              <Chip
                key={id}
                active={show === id}
                count={count}
                onClick={() => {
                  setShow(id);
                  setPicked(null);
                }}
              >
                {label}
              </Chip>
            ))}
          </div>
          {show === "requests" ? (
            d.bookingRequests.length === 0 ? (
              <Empty>
                You haven&apos;t asked for a visit yet. Use Request a visit to ask for one.
              </Empty>
            ) : (
              <ListPanel title="Visits asked for">
                <VisitRequests d={d} run={run} />
              </ListPanel>
            )
          ) : rows.length === 0 ? (
            <Empty>
              {show === "past" ? "Past visits appear here." : "Nothing is booked at the moment."}
            </Empty>
          ) : (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
              <div className="min-w-0 space-y-4">
                {byMonth(rows).map(([month, visits]) => (
                  <ListPanel key={month} title={month} className="overflow-hidden">
                    <ul className="divide-y divide-border">
                      {visits.map((a) => (
                        <VisitRow
                          key={a.id}
                          a={a}
                          selected={a.id === selected?.id}
                          onPick={() => {
                            setPicked(a.id);
                            // The side panel only shows on a wide screen.
                            if (!window.matchMedia("(min-width: 1280px)").matches) setSheet(true);
                          }}
                        />
                      ))}
                    </ul>
                  </ListPanel>
                ))}
                <Footnote left="Times are Brisbane time" right="48 hours' notice to cancel" />
              </div>
              {selected && (
                <aside className="hidden rounded-card border border-border bg-surface p-5 xl:sticky xl:top-32 xl:block">
                  <VisitDetail key={selected.id} a={selected} who={who} onDo={setDoing} />
                </aside>
              )}
            </div>
          )}
        </>
      )}
      {sheet && selected && !doing && (
        <Sheet title="Visit" onClose={() => setSheet(false)} size="md">
          <VisitDetail
            a={selected}
            who={who}
            onDo={(next) => {
              setSheet(false);
              setDoing(next);
            }}
          />
        </Sheet>
      )}
      <VisitSheets doing={doing} who={who} run={run} onChange={setDoing} />
      {asking && (
        <VisitRequestSheet
          d={d}
          who={who}
          run={run}
          onClose={() => setAsking(false)}
          onRequests={() => go("requests")}
        />
      )}
    </div>
  );
}

/** Visits under the month they fall in, keeping their order. */
function byMonth(rows: PortalAppointment[]) {
  const months = new Map<string, PortalAppointment[]>();
  for (const a of rows) {
    const month = new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Brisbane",
      month: "long",
      year: "numeric",
    }).format(new Date(a.start));
    months.set(month, [...(months.get(month) ?? []), a]);
  }
  return [...months];
}

function VisitRow({
  a,
  selected,
  onPick,
}: {
  a: PortalAppointment;
  selected: boolean;
  onPick: () => void;
}) {
  const [label, tone] = visitStatus(a);
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={selected}
        className={cn(
          "flex w-full cursor-pointer items-center gap-4 px-5 py-3.5 text-left hover:bg-sunken/60",
          selected && "xl:bg-accent-tint",
        )}
      >
        <span className={cn("rounded-control", selected && "xl:ring-1 xl:ring-accent/40")}>
          <DateBlock iso={a.start} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-body text-ink-900">
            {timeOfDay(a.start)} · {a.service}
          </b>
          <span className="flex flex-wrap items-center gap-x-3 text-small text-ink-500">
            <span>{a.clinician}</span>
            <VisitKind mode={a.mode} />
          </span>
        </span>
        <Tag tone={tone}>{label}</Tag>
      </button>
    </li>
  );
}

function VisitDetail({
  a,
  who,
  onDo,
}: {
  a: PortalAppointment;
  who: string | null;
  onDo: (d: Doing) => void;
}) {
  const [label, tone] = visitStatus(a);
  const upcoming = a.status === "Upcoming";
  const open = !!a.changeRequest && a.changeRequest.status !== "Declined";
  const last = a.events.filter((e) => /cancel|missed/i.test(e.action)).at(-1);
  return (
    <div className="text-small">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-h2 font-bold text-ink-900">{shortDate(a.start)}</h2>
        <Tag tone={tone}>{label}</Tag>
      </div>
      <p className="text-body text-ink-700">
        {timeOfDay(a.start)} to {timeOfDay(a.end)}
        {who ? ` · for ${who}` : ""}
      </p>
      <dl className="mt-3 divide-y divide-border">
        {[
          ["Service", a.service],
          ["Therapist", a.clinician],
          ["Where", a.detail],
          ...(a.ref ? [["Reference", a.ref]] : []),
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-500">{k}</dt>
            <dd
              className={cn(
                "text-right font-semibold text-ink-900",
                k === "Reference" && "font-mono",
              )}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {a.changeRequest && (
        <div className="mt-3 rounded-card bg-sunken px-4 py-3 text-ink-900">
          <p className="font-semibold">
            {a.changeRequest.status === "Declined"
              ? "We couldn't make this change"
              : a.changeRequest.status === "Times offered"
                ? "We've offered new times"
                : "You asked to change this visit"}
          </p>
          <p className="text-ink-700">
            {a.changeRequest.status === "Declined" && a.changeRequest.answer
              ? a.changeRequest.answer
              : a.changeRequest.reason}
          </p>
          <p className="text-ink-500">Asked {relativeTime(a.changeRequest.at)}</p>
        </div>
      )}
      {a.summary && (
        <>
          <h3 className="mt-4 label-caps text-ink-700">Visit summary</h3>
          <p className="mt-2 text-body whitespace-pre-line text-ink-900">{a.summary}</p>
        </>
      )}
      {!upcoming && last?.reason && (
        <p className="mt-3 rounded-card bg-sunken px-4 py-3 text-ink-900">{last.reason}</p>
      )}
      {upcoming && (
        <>
          <h3 className="mt-4 label-caps text-ink-700">Before the visit</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-700">
            {a.prep.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-col gap-2">
            {a.telehealthJoinOpen && <JoinButton id={a.id} />}
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={open} onClick={() => onDo({ what: "change", a })}>
                Change
              </Button>
              <Button
                variant="danger"
                className="border-border-strong"
                onClick={() => onDo({ what: "cancel", a })}
              >
                <CalendarX className="size-4" aria-hidden="true" />
                Cancel visit
              </Button>
            </div>
            <CalendarButton a={a} />
            {open && (
              <p className="text-ink-500">
                {a.changeRequest?.status === "Times offered"
                  ? "Pick one of the new times at the top of this page."
                  : "We're answering your last request first."}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Every person's next visits in one list, each marked with whose it is. */
function EveryoneList({
  people,
  onOpenPerson,
}: {
  people: FamilyPatientDto[];
  onOpenPerson: (p: FamilyPatientDto) => void;
}) {
  const rows = people
    .flatMap((p) => p.visits.map((v) => ({ ...v, p })))
    .sort((a, b) => a.start.localeCompare(b.start));
  if (rows.length === 0) return <Empty>Nobody on your account has a visit booked.</Empty>;
  return (
    <ListPanel title="Everyone's visits" count={rows.length}>
      <ul className="divide-y divide-border">
        {rows.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
            <DateBlock iso={v.start} />
            <span className="min-w-48 flex-1">
              <b className="block text-body text-ink-900">
                {timeOfDay(v.start)} · {v.service}
              </b>
              <span className="flex flex-wrap items-center gap-x-3 text-small text-ink-500">
                <span>{v.clinician}</span>
                <VisitKind mode={v.mode} />
              </span>
            </span>
            <Tag tone="outline">{v.p.relationship === "Self" ? "You" : v.p.name}</Tag>
            <Button size="sm" onClick={() => onOpenPerson(v.p)}>
              Open
            </Button>
          </li>
        ))}
      </ul>
    </ListPanel>
  );
}
