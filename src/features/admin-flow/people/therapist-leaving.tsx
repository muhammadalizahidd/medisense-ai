"use client";

import { Archive, Check, MessageSquare, UserX, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { closeOffRows, firstName, therapistOf } from "@/lib/admin-flow/derive";
import {
  handoverList,
  handoverOptions,
  hoursOn,
  regionLabel,
  suggestHandover,
} from "@/lib/admin-flow/people";
import {
  addBusinessDays,
  dayFromIso,
  dayMonth,
  dayShort,
  isoOfDay,
  mondayOf,
  weekdayName,
} from "@/lib/admin-flow/time";
import { PRACTITIONER, type FlowState, type Therapist } from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { Empty, FlowScreen, Initials } from "../ui";
import { AfterTile, afterGrid, Step, Tag } from "./bits";
import { Crumbs } from "./staff-record";
import { plainDate } from "./therapist-list";

const REASONS = [
  "Resigned · moving interstate",
  "Resigned · new job",
  "Contract ended",
  "Retiring",
  "Parental leave, not returning",
  "Other",
];

export function TherapistLeaving({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state) => {
        const t = therapistOf(state, id);
        if (!t) return <Empty>This therapist isn&apos;t on the team list.</Empty>;
        return <Leaving key={t.id} state={state} t={t} />;
      }}
    </FlowScreen>
  );
}

function Leaving({ state, t }: { state: FlowState; t: Therapist }) {
  const router = useRouter();
  const saved = t.leaving;
  const confirmed = saved?.status === "confirmed";
  const [last, setLast] = useState(isoOfDay(saved?.lastD ?? mondayOf(35) + 4));
  const [reason, setReason] = useState(saved?.reason ?? "");
  const [chosen, setChosen] = useState(() => saved?.handover ?? suggestHandover(state, t));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"save" | "confirm" | null>(null);
  const who = firstName(t.name);
  const list = handoverList(state, t);
  const lastD = last ? dayFromIso(last) : 0;
  const pick = (patient: string) => chosen.find((c) => c.patient === patient)?.therapistId ?? null;
  const open = list.filter((h) => !pick(h.patient)).length;
  const later = state.visits.filter(
    (v) => v.therapistId === t.id && v.status === "booked" && v.d > lastD,
  ).length;
  const owed = state.tasks.filter((x) => !x.done && x.owner === t.name);
  const reports = owed.filter((x) => x.source === "Report").length;
  const notes =
    (closeOffRows(state).find((r) => r.therapist.id === t.id)?.open ?? 0) +
    owed.filter((x) => x.source === "Note").length;
  const tasks = owed.filter((x) => x.source !== "Report" && x.source !== "Note");
  const moveDay = addBusinessDays(lastD, 1);
  const send = async (confirm: boolean) => {
    setTried(true);
    if (confirm && (!reason || !last)) return;
    setBusy(confirm ? "confirm" : "save");
    const ok = await act({
      type: "therapist.leaving",
      therapistId: t.id,
      lastD,
      reason,
      handover: list.map((h) => ({ patient: h.patient, therapistId: pick(h.patient) })),
      confirm,
    });
    setBusy(null);
    if (ok && confirm) router.push(`/care/therapists/${t.id}`);
  };

  return (
    <div className="space-y-4">
      <Crumbs
        items={[
          { label: "Therapists", href: "/care/therapists" },
          { label: t.name, href: `/care/therapists/${t.id}` },
          { label: "Leaving" },
        ]}
      />
      <article className="rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-5">
          <Initials name={t.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-h2 font-bold text-ink-900">{t.name} is leaving Medisense</h1>
            <p className="mt-0.5 text-body text-ink-700">
              {PRACTITIONER[t.discipline]} · {regionLabel(t.area)} · {t.staffId} · {t.caseload}{" "}
              {t.caseload === 1 ? "patient" : "patients"}
            </p>
          </div>
          <Tag tone={confirmed ? "healthy" : "watch"}>
            {confirmed
              ? "Leaving · confirmed"
              : saved
                ? "Leaving · draft saved"
                : "Leaving · not saved yet"}
          </Tag>
        </header>
        {confirmed && saved ? (
          <div className="p-5 text-body text-ink-900">
            <p>
              Last working day {plainDate(saved.lastD)}. Every patient has been handed over and{" "}
              {who}&apos;s sign-in ends after that day.
            </p>
            <ul className="mt-3 divide-y divide-border rounded-card border border-border">
              {saved.handover.map((h) => (
                <li key={h.patient} className="flex justify-between gap-3 px-4 py-2.5">
                  <span>{h.patient}</span>
                  <b className="font-semibold">{therapistOf(state, h.therapistId)?.name}</b>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <Step n={1} title="When and why">
              <div className="grid gap-4 md:grid-cols-4">
                <Field label="Last working day" error={tried && !last ? "Choose a day" : undefined}>
                  <DateInput
                    value={last}
                    min={isoOfDay(0)}
                    aria-label="Last working day"
                    onChange={(e) => setLast(e.target.value)}
                  />
                </Field>
                <Field
                  label="Reason · HR only"
                  error={tried && !reason ? "Choose a reason" : undefined}
                >
                  <Select
                    value={reason}
                    aria-label="Reason, HR only"
                    className="h-10"
                    onChange={(e) => setReason(e.target.value)}
                  >
                    <option value="">Choose a reason</option>
                    {REASONS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Status after last day">
                  <input readOnly value="Inactive" className={cn(inputClass, "bg-sunken")} />
                </Field>
                <Field label="Portal sign-in">
                  <input
                    readOnly
                    value={`Ends ${dayShort(lastD)}, end of day`}
                    className={cn(inputClass, "bg-sunken")}
                  />
                </Field>
              </div>
              <p className="mt-3 text-small text-ink-500">
                {who} stays Active until the last day, but isn&apos;t offered new patients once you
                confirm.
              </p>
            </Step>
            <Step
              n={2}
              title={
                list.length
                  ? `Hand over ${list.length} ${list.length === 1 ? "patient" : "patients"}`
                  : "No patients to hand over"
              }
              aside={
                list.length > 0 && (
                  <>
                    <Tag tone="healthy">{list.length - open} chosen</Tag>
                    {open > 0 && <Tag tone="over">{open} to choose</Tag>}
                  </>
                )
              }
            >
              {list.length > 0 && (
                <div className="overflow-hidden rounded-card border border-border">
                  <div className="hidden grid-cols-[1.1fr_1fr_1.5fr_6.5rem] gap-4 bg-sunken px-4 py-2.5 label-caps text-ink-500 md:grid">
                    <span>Patient</span>
                    <span>Next visit</span>
                    <span>New therapist</span>
                    <span className="text-right">Status</span>
                  </div>
                  <ul className="divide-y divide-border">
                    {list.map((h) => {
                      const to = pick(h.patient);
                      const options = handoverOptions(state, t, h, chosen);
                      const x = therapistOf(state, to);
                      const best = options[0];
                      const next = h.next;
                      return (
                        <li
                          key={h.patient}
                          className={cn(
                            "grid items-center gap-x-4 gap-y-2.5 px-4 py-3.5 text-body md:grid-cols-[1.1fr_1fr_1.5fr_6.5rem]",
                            !to && "bg-over-bg/40",
                          )}
                        >
                          <span>
                            <b className="block font-semibold text-ink-900">{h.patient}</b>
                            <span className="text-small text-ink-500">
                              {[h.program, h.service].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          <span className="font-medium text-ink-900">
                            {next
                              ? `${dayShort(next.d)} · ${next.place}${next.suburb && next.place !== "Telehealth" ? `, ${next.suburb}` : ""}`
                              : "Not booked"}
                          </span>
                          <span>
                            <Select
                              value={to ?? ""}
                              aria-label={`New therapist for ${h.patient}`}
                              className={cn("h-10", !to && "border-over-dot text-over")}
                              onChange={(e) => {
                                const id = e.target.value || null;
                                setChosen((all) => [
                                  ...all.filter((c) => c.patient !== h.patient),
                                  { patient: h.patient, therapistId: id },
                                ]);
                              }}
                            >
                              <option value="">Choose a therapist</option>
                              {options.map((o) => (
                                <option key={o.t.id} value={o.t.id}>
                                  {o.t.name} · {o.left} {o.left === 1 ? "place" : "places"} left
                                </option>
                              ))}
                            </Select>
                            <span
                              className={cn(
                                "mt-1 block text-small",
                                to ? "text-ink-500" : "text-over",
                              )}
                            >
                              {x
                                ? `${x.discipline} · ${x.area}${
                                    next
                                      ? hoursOn(x, next.d)
                                        ? ` · works ${weekdayName(next.d).slice(0, 3)}`
                                        : ` · doesn't work ${weekdayName(next.d).slice(0, 3)}, the visit moves`
                                      : ""
                                  }`
                                : [
                                    h.inProgress ? "Assessment in progress" : "",
                                    best
                                      ? `${firstName(best.t.name)} has ${best.left} ${best.left === 1 ? "place" : "places"} left`
                                      : "Nobody approved in this region has room",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </span>
                          </span>
                          <span className="md:text-right">
                            <Tag tone={to ? "healthy" : "over"}>{to ? "Chosen" : "To choose"}</Tag>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <p className="mt-3 text-small text-ink-500">
                Only therapists approved for the same service, in {regionLabel(t.area)}, with room,
                are offered. Each family is told the new therapist&apos;s name before the change.
              </p>
            </Step>
            <Step n={3} title={`Finish before ${who} leaves`}>
              <div className="grid gap-3 md:grid-cols-3">
                <Tile
                  title={`${later} ${later === 1 ? "visit" : "visits"} after ${dayMonth(lastD)}`}
                  text="Move to each patient's new therapist, same day and time where they work"
                />
                <Tile
                  title={`${notes} ${notes === 1 ? "note" : "notes"}, ${reports} ${reports === 1 ? "report" : "reports"}`}
                  text={
                    notes + reports
                      ? `${who} closes these off before the last day`
                      : "Nothing left to close off"
                  }
                />
                <Tile
                  title={`${tasks.length} open ${tasks.length === 1 ? "task" : "tasks"}`}
                  text={
                    tasks
                      .map((x) => {
                        const h = list.find((p) => x.title.includes(p.patient));
                        const to = h ? therapistOf(state, pick(h.patient)) : null;
                        return `${x.title}${to ? ` · moves to ${firstName(to.name)}` : ""}`;
                      })
                      .join("; ") || "None"
                  }
                />
              </div>
            </Step>
            <Step
              n={4}
              title="Confirm"
              aside={
                <>
                  <Button loading={busy === "save"} onClick={() => void send(false)}>
                    Save for later
                  </Button>
                  <Button
                    variant="primary"
                    disabled={open > 0}
                    loading={busy === "confirm"}
                    onClick={() => void send(true)}
                  >
                    <Check className="size-4" aria-hidden="true" />
                    {open
                      ? `Confirm · choose ${open} more ${open === 1 ? "therapist" : "therapists"}`
                      : "Confirm leaving"}
                  </Button>
                </>
              }
            >
              <ul className={cn(afterGrid, "mt-0")}>
                <AfterTile icon={UserX}>No new patients from today</AfterTile>
                <AfterTile icon={Users}>Patients move on {dayShort(moveDay)}</AfterTile>
                <AfterTile icon={MessageSquare}>Families are told who sees them next</AfterTile>
                <AfterTile icon={Archive}>Their notes stay in each patient&apos;s record</AfterTile>
              </ul>
              <p className="mt-3 text-small text-ink-500">
                The reason is seen by HR only.{" "}
                <Link href={`/care/therapists/${t.id}`} className="font-semibold text-accent">
                  Back to the staff record
                </Link>
              </p>
            </Step>
          </>
        )}
      </article>
    </div>
  );
}

function Tile({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-card border border-border px-4 py-3.5">
      <p className="text-body font-semibold text-ink-900">{title}</p>
      <p className="mt-0.5 text-small text-ink-500">{text}</p>
    </div>
  );
}
