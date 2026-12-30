"use client";

import {
  CalendarCheck,
  Car,
  CircleCheck,
  CircleX,
  House,
  Info,
  ListChecks,
  MapPin,
  School,
  TriangleAlert,
  Video,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  bookingChecks,
  dayPlan,
  firstBookable,
  firstName,
  notOffered,
  patientOf,
  therapistOf,
} from "@/lib/admin-flow/derive";
import { bookingWhen } from "@/lib/admin-flow/portal-actions";
import { offLabel } from "@/lib/admin-flow/people";
import {
  addBusinessDays,
  clock,
  CLOSE_MIN,
  dayShort,
  dayYear,
  isWorkday,
  OPEN_MIN,
} from "@/lib/admin-flow/time";
import {
  PLACES,
  SERVICE_NAME,
  VISIT_TYPES,
  type FlowState,
  type Place,
  type Visit,
  type VisitType,
} from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { FlowProgram, FlowScreen, Initials } from "./ui";
import { must } from "@/lib/admin-flow/time";

export const visitDot: Record<VisitType, string> = {
  Assessment: "bg-visit-assessment",
  Session: "bg-visit-session",
  Review: "bg-visit-review",
  Discharge: "bg-visit-discharge",
  "Case conference": "bg-visit-meeting",
};
export const visitEdge: Record<VisitType, string> = {
  Assessment: "border-l-visit-assessment",
  Session: "border-l-visit-session",
  Review: "border-l-visit-review",
  Discharge: "border-l-visit-discharge",
  "Case conference": "border-l-visit-meeting",
};
const placeIcon: Record<Place, LucideIcon> = {
  Home: House,
  School,
  Community: MapPin,
  Telehealth: Video,
};

type Params = Record<string, string | undefined>;

function readParams(): Params {
  if (typeof window === "undefined") return {};
  return Object.fromEntries(new URLSearchParams(window.location.search).entries());
}

export function BookVisit() {
  const [params, setParams] = useState<Params | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
  useEffect(() => setParams(readParams()), []);
  return (
    <FlowScreen>
      {(state, actor) => (params ? <Form state={state} params={params} me={actor.name} /> : null)}
    </FlowScreen>
  );
}

function nextWorkday(from: number) {
  let d = from;
  while (!isWorkday(d)) d += 1;
  return d;
}

function Form({ state, params, me }: { state: FlowState; params: Params; me: string }) {
  const router = useRouter();
  const moving = params.move ? state.visits.find((v) => v.id === params.move) : undefined;
  const [patientId, setPatientId] = useState(params.patient ?? moving?.patientId ?? "");
  const [picking, setPicking] = useState(!patientId);
  const patient = patientOf(state, patientId);
  // Opened from a request the patient sent: book the service they asked for, and answer it.
  const asked = (state.bookingRequests ?? []).find(
    (b) => b.id === params.booking && b.status === "new" && b.patientId === patientId,
  );
  const discipline = asked?.discipline ?? patient?.discipline;
  const [therapistId, setTherapistId] = useState(
    params.therapist ?? moving?.therapistId ?? patient?.therapistId ?? "",
  );
  const [type, setType] = useState<VisitType>(
    (params.type as VisitType) ?? moving?.type ?? "Session",
  );
  const [place, setPlace] = useState<Place>((params.place as Place) ?? moving?.place ?? "Home");
  const initialLength = params.length ? Number(params.length) : (moving?.length ?? 60);
  // With no time given, open on the first time that passes every check, never on a failing one.
  const [initial] = useState(() =>
    params.d || moving || !patientId || !(params.therapist ?? patient?.therapistId)
      ? null
      : firstBookable(state, {
          patientId,
          therapistId: params.therapist ?? patient?.therapistId ?? "",
          length: initialLength,
          place: (params.place as Place) ?? "Home",
        }),
  );
  const [d, setD] = useState(
    params.d ? Number(params.d) : (initial?.d ?? nextWorkday(moving?.d ?? 1)),
  );
  const [start, setStart] = useState(
    params.start ? Number(params.start) : (initial?.start ?? moving?.start ?? 13 * 60),
  );
  const [length, setLength] = useState(initialLength);
  const [repeat, setRepeat] = useState("none");
  const [tell, setTell] = useState({ family: true, therapist: true });
  const [busy, setBusy] = useState(false);
  const [allOut, setAllOut] = useState(false);
  const [outsideFor, setOutsideFor] = useState<string | null>(null);
  const [typedNote, setNote] = useState<string | null>(null);

  const dva = patient?.dva;
  const sessionNo = dva ? dva.used + 1 : undefined;
  const left = dva ? dva.total - dva.used : undefined;
  // DVA visits carry the session number until the admin writes their own note.
  const note =
    typedNote ??
    (dva && sessionNo
      ? `Session ${sessionNo} of ${dva.total}.${dva.total - sessionNo <= 1 ? " Please start the end-of-cycle report for the GP." : ""}`
      : "");

  const therapist = therapistOf(state, therapistId);
  const therapists = state.therapists.filter((t) => !discipline || t.discipline === discipline);
  const checks =
    patient && therapist
      ? bookingChecks(state, {
          patientId,
          therapistId,
          d,
          start,
          length,
          place,
          ignoreVisitId: moving?.id,
        })
      : [];
  if (dva && d > dva.endD)
    checks.push({ id: "consent", label: `DVA referral ended ${dayShort(dva.endD)}`, ok: false });
  if (dva && (left ?? 0) <= 0)
    checks.push({ id: "consent", label: "No DVA sessions left on the referral", ok: false });
  // Another region is allowed only when the person booking says so for this therapist and patient.
  const pair = `${patientId}|${therapistId}`;
  const outside = outsideFor === pair;
  const ok = checks.length > 0 && checks.every((c) => c.ok || (c.warn && outside));
  const leftOut =
    patient && therapist
      ? notOffered(state, { patientId, therapistId, d, start, length, place }).sort(
          (a, b) => Number(a.warn) - Number(b.warn),
        )
      : [];

  const repeatOptions = useMemo(() => {
    const max = left !== undefined ? left : 12;
    const out: { id: string; label: string; every: number; count: number }[] = [
      { id: "none", label: "Does not repeat", every: 7, count: 1 },
    ];
    for (const [every, word] of [
      [7, "Weekly"],
      [14, "Fortnightly"],
    ] as const) {
      for (const count of [2, 4, 6, 8])
        if (count <= max)
          out.push({ id: `${every}-${count}`, label: `${word} · ${count} visits`, every, count });
    }
    return out;
  }, [left]);
  const chosenRepeat =
    repeatOptions.find((r) => r.id === repeat) ?? must(repeatOptions[0], "repeat option");

  const draft: Visit | undefined =
    patient && therapist
      ? {
          id: "new",
          ref: "new",
          patient: patient.name,
          patientId,
          therapistId,
          d,
          start,
          length,
          type,
          place,
          suburb: patient.suburb,
          status: "booked",
          closedOff: false,
        }
      : undefined;
  const plan = therapist
    ? dayPlan(
        { ...state, visits: state.visits.filter((v) => v.id !== moving?.id) },
        therapistId,
        d,
        draft,
      )
    : [];

  const starts: number[] = [];
  for (let m = OPEN_MIN; m <= CLOSE_MIN - 30; m += 15) starts.push(m);
  const days: number[] = [];
  for (let x = 0; days.length < 30; x += 1) if (isWorkday(x)) days.push(x);
  if (!days.includes(d)) days.unshift(d);

  const back =
    params.from === "change"
      ? `/care/operations/changes${params.booking ? "?show=bookings" : ""}`
      : params.from === "missed"
        ? "/care/operations/missed"
        : "/care/schedule";

  const submit = async () => {
    if (!patient || !therapist) return;
    setBusy(true);
    const okay = moving
      ? await act({
          type: "visit.move",
          visitId: moving.id,
          d,
          start,
          therapistId,
          changeId: params.change,
          note,
          outsideRegion: outside,
        })
      : await act({
          type: "visit.book",
          patientId,
          therapistId,
          d,
          start,
          length,
          place,
          visitType: type,
          repeats: chosenRepeat.count,
          every: chosenRepeat.every,
          textFamily: tell.family,
          tellTherapist: tell.therapist,
          note,
          changeId: params.change,
          bookingId: asked?.id,
          missedId: params.missed,
          outsideRegion: outside,
        });
    setBusy(false);
    if (okay)
      router.push(
        back === "/care/schedule"
          ? `/care/schedule?d=${d}&therapist=${therapistId}&view=week`
          : back,
      );
  };

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/schedule" className="font-semibold text-accent">
          Calendar
        </Link>
        <span className="text-ink-500"> › {moving ? "Move a visit" : "Book a visit"}</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-h1-compact font-bold text-ink-900">
            {moving ? "Move a visit" : "Book a visit"}
          </h1>
          <p className="mt-1 text-body text-ink-700">
            The one booking form. It opens from the Calendar, a patient, a change request or a
            referral, and always runs the same checks.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => router.push(back)}>Cancel</Button>
          <Button variant="primary" disabled={!ok} loading={busy} onClick={() => void submit()}>
            <CalendarCheck className="size-4" aria-hidden="true" />
            {moving ? "Move visit" : "Book visit"}
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-5">
          {asked && (
            <section className="rounded-card border border-l-4 border-border border-l-available-dot bg-surface p-4 text-small">
              <p className="label-caps text-available">Asked for by {asked.from.name}</p>
              <p className="mt-1 text-body font-semibold text-ink-900">
                {SERVICE_NAME[asked.discipline]} · {asked.place} · {bookingWhen(asked)}
              </p>
              {asked.note && <p className="mt-1 text-ink-700">&ldquo;{asked.note}&rdquo;</p>}
            </section>
          )}
          <Card n={1} title="Who">
            {patient && !picking ? (
              <div className="flex items-center gap-4 rounded-card border-2 border-accent-fill bg-accent-tint/40 p-4">
                <Initials name={patient.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-section font-semibold text-ink-900">
                    {patient.name}, {patient.age}
                  </p>
                  <p className="text-small text-ink-500">
                    {patient.suburb} · {patient.discipline}
                    {(() => {
                      const usual = therapistOf(state, patient.therapistId);
                      return usual ? ` with ${usual.name}` : " · needs a therapist";
                    })()}
                  </p>
                </div>
                <FlowProgram program={patient.program} />
                {!moving && (
                  <button
                    type="button"
                    className="cursor-pointer text-small font-semibold text-accent"
                    onClick={() => setPicking(true)}
                  >
                    Change
                  </button>
                )}
              </div>
            ) : (
              <label className="block text-caption font-semibold text-ink-700">
                Patient <span className="text-over">*</span>
                <Select
                  className="mt-1"
                  value={patientId}
                  onChange={(e) => {
                    setPatientId(e.target.value);
                    setPicking(false);
                    // A new patient brings their usual therapist with them.
                    const chosen = state.patients.find((x) => x.id === e.target.value);
                    if (chosen && !params.therapist && !moving)
                      setTherapistId(chosen.therapistId ?? "");
                  }}
                >
                  <option value="">Choose a patient</option>
                  {state.patients
                    .filter((p) => p.status !== "closed")
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.program} · {p.suburb}
                      </option>
                    ))}
                </Select>
              </label>
            )}
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="text-caption font-semibold text-ink-700">
                Service
                <Select className="mt-1" value={discipline ?? ""} disabled>
                  <option value={discipline ?? ""}>
                    {discipline ? SERVICE_NAME[discipline] : "Choose a patient first"}
                  </option>
                </Select>
              </label>
              <label className="text-caption font-semibold text-ink-700">
                Therapist
                <Select
                  className="mt-1"
                  value={therapistId}
                  onChange={(e) => setTherapistId(e.target.value)}
                >
                  <option value="">Choose a therapist</option>
                  {therapists.map((t) => {
                    const off = offLabel(state, t, d);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.id === patient?.therapistId ? " · usual therapist" : ""}
                        {off ? ` · ${off} ${dayShort(d)}` : ""}
                      </option>
                    );
                  })}
                </Select>
              </label>
            </div>
          </Card>

          <Card n={2} title="What and where">
            <p className="text-caption font-semibold text-ink-700">
              Visit type <span className="text-over">*</span>
            </p>
            <div role="radiogroup" aria-label="Visit type" className="mt-2 flex flex-wrap gap-2">
              {VISIT_TYPES.map((t) => (
                <Choice key={t} on={type === t} onClick={() => setType(t)} disabled={!!moving}>
                  <i className={cn("size-2.5 rounded-full", visitDot[t])} aria-hidden="true" />
                  {t}
                </Choice>
              ))}
            </div>
            <p className="mt-4 text-caption font-semibold text-ink-700">
              Where <span className="text-over">*</span>
            </p>
            <div role="radiogroup" aria-label="Where" className="mt-2 flex flex-wrap gap-2">
              {PLACES.map((p) => {
                const Icon = placeIcon[p];
                return (
                  <Choice key={p} on={place === p} onClick={() => setPlace(p)} disabled={!!moving}>
                    <Icon className="size-4" aria-hidden="true" />
                    {p}
                  </Choice>
                );
              })}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="text-caption font-semibold text-ink-700">
                Address
                <input
                  readOnly
                  value={
                    place === "Telehealth"
                      ? "Video link sent with the confirmation"
                      : (patient?.address ?? "")
                  }
                  className={cn(inputClass, "mt-1 bg-sunken")}
                />
              </label>
              <label className="text-caption font-semibold text-ink-700">
                Access notes
                <input
                  readOnly
                  value={patient?.access ?? "None recorded"}
                  className={cn(inputClass, "mt-1 bg-sunken")}
                />
              </label>
            </div>
          </Card>

          <Card n={3} title="When">
            <div className="grid gap-3 md:grid-cols-3">
              <label className="text-caption font-semibold text-ink-700">
                Date <span className="text-over">*</span>
                <Select className="mt-1" value={d} onChange={(e) => setD(Number(e.target.value))}>
                  {days.map((x) => (
                    <option key={x} value={x}>
                      {dayYear(x)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-caption font-semibold text-ink-700">
                Start <span className="text-over">*</span>
                <Select
                  className="mt-1"
                  value={start}
                  onChange={(e) => setStart(Number(e.target.value))}
                >
                  {starts.map((m) => (
                    <option key={m} value={m}>
                      {clock(m)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-caption font-semibold text-ink-700">
                Length <span className="text-over">*</span>
                <Select
                  className="mt-1"
                  value={length}
                  onChange={(e) => setLength(Number(e.target.value))}
                  disabled={!!moving}
                >
                  {[30, 45, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m} min · ends {clock(start + m)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            {!moving && (
              <label className="mt-3 block max-w-md text-caption font-semibold text-ink-700">
                Repeats
                <Select className="mt-1" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                  {repeatOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {dva && patient && left !== undefined && (
              <p className="mt-4 flex gap-2.5 rounded-card bg-available-bg px-4 py-3 text-small font-medium text-available">
                <Info className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                Repeat is limited here because {firstName(patient.name)} has only {left} DVA session
                {left === 1 ? "" : "s"} left on the referral.
              </p>
            )}
          </Card>

          <Card n={4} title="Tell people">
            <div className="grid gap-2 md:grid-cols-2">
              {(
                [
                  [
                    "family",
                    `Tell ${patient ? firstName(patient.contact.name) : "the booking contact"} (app notification)`,
                  ],
                  [
                    "therapist",
                    `Tell ${therapist ? firstName(therapist.name) : "the therapist"} (app notification)`,
                  ],
                ] as const
              ).map(([k, label]) => (
                <label
                  key={k}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2.5 text-small font-semibold",
                    tell[k]
                      ? "border-accent-fill bg-accent-tint/50 text-ink-900"
                      : "border-border text-ink-900",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={tell[k]}
                    onChange={(e) => setTell((t) => ({ ...t, [k]: e.target.checked }))}
                    className="size-4 accent-(--color-accent-fill)"
                  />
                  {label}
                </label>
              ))}
            </div>
            <label className="mt-4 block text-caption font-semibold text-ink-700">
              Note for {therapist ? firstName(therapist.name) : "the therapist"}
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                className={cn(inputClass, "mt-1 h-auto py-2")}
              />
            </label>
          </Card>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-section font-semibold text-ink-900">
              {therapist
                ? `${firstName(therapist.name)}'s day · ${dayShort(d)}`
                : "Therapist's day"}
            </h2>
            {!therapist ? (
              <p className="mt-3 text-small text-ink-500">Choose a therapist to see their day.</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {plan.map((item, i) =>
                  item.kind === "travel" ? (
                    <li
                      key={i}
                      className="flex items-center gap-1.5 pl-20 text-caption text-ink-500"
                    >
                      <Car className="size-3.5" aria-hidden="true" />
                      {item.min} min · {item.km} km{item.note ? ` · ${item.note}` : ""}
                    </li>
                  ) : item.kind === "free" ? (
                    <li key={i} className="flex gap-3">
                      <span className="w-17 flex-none pt-2 text-right text-small font-semibold text-ink-700">
                        {clock(item.start)}
                      </span>
                      <span className="flex-1 rounded-control border border-dashed border-border-strong px-3 py-2 text-small text-ink-500">
                        <b className="block text-ink-700">Free</b>
                        {clock(item.start)} – {clock(item.end)}
                      </span>
                    </li>
                  ) : (
                    <li key={i} className="flex gap-3">
                      <span className="w-17 flex-none pt-2 text-right text-small font-semibold text-ink-700">
                        {clock(item.visit.start)}
                      </span>
                      <span
                        className={cn(
                          "flex-1 rounded-control border-l-4 px-3 py-2 text-small",
                          visitEdge[item.visit.type],
                          item.isNew
                            ? "border-2 border-dashed border-accent-fill bg-surface"
                            : item.visit.status === "offer"
                              ? "hatch-offer"
                              : "bg-sunken",
                        )}
                      >
                        <b className="block text-ink-900">
                          {item.visit.patient} · {item.visit.type}
                        </b>
                        <span className="text-caption text-ink-500">
                          {item.isNew
                            ? `New · ${item.visit.place}${item.visit.suburb ? ` · ${item.visit.suburb}` : ""} · until ${clock(
                                item.visit.start + item.visit.length,
                              )
                                .replace(" pm", "")
                                .replace(" am", "")}`
                            : item.visit.status === "offer"
                              ? `Offer waiting for ${firstName(therapist.name)} · until ${clock(item.visit.start + item.visit.length)}`
                              : `${item.visit.place}${item.visit.suburb ? ` · ${item.visit.suburb}` : ""} · until ${clock(item.visit.start + item.visit.length)}`}
                        </span>
                      </span>
                    </li>
                  ),
                )}
              </ol>
            )}
          </section>

          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-section font-semibold text-ink-900">Checks</h2>
            {checks.length === 0 ? (
              <p className="mt-3 text-small text-ink-500">Choose a patient and a therapist.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-2.5 text-small">
                    {c.warn ? (
                      <TriangleAlert className="size-5 flex-none text-watch" aria-label="Warning" />
                    ) : c.ok ? (
                      <CircleCheck
                        className="size-5 flex-none fill-healthy text-surface"
                        aria-label="Passed"
                      />
                    ) : (
                      <CircleX
                        className="size-5 flex-none fill-over text-surface"
                        aria-label="Failed"
                      />
                    )}
                    <span>
                      <span
                        className={cn(
                          "block font-semibold",
                          c.ok ? "text-ink-900" : c.warn ? "text-watch" : "text-over",
                        )}
                      >
                        {c.label}
                      </span>
                      {c.warn ? (
                        <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-small text-ink-900">
                          <input
                            type="checkbox"
                            checked={outside}
                            onChange={(e) => setOutsideFor(e.target.checked ? pair : null)}
                            className="size-4 accent-(--color-accent-fill)"
                          />
                          Book outside their region anyway
                        </label>
                      ) : (
                        c.sub && <span className="text-caption text-ink-500">{c.sub}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!ok && checks.length > 0 && (
              <p className="mt-3 text-small text-ink-700">
                Book visit stays off until every check passes.
              </p>
            )}
            {leftOut.length > 0 && (
              <div className="mt-5">
                <h3 className="label-caps text-ink-500">Not offered for this visit</h3>
                <ul className="mt-1.5 space-y-1 text-small text-ink-700">
                  {(allOut ? leftOut : leftOut.slice(0, 4)).map((x) => (
                    <li key={x.t.id}>
                      <b className="font-semibold text-ink-900">{x.t.name}</b> · {x.reason}
                    </li>
                  ))}
                </ul>
                {leftOut.length > 4 && (
                  <button
                    type="button"
                    aria-expanded={allOut}
                    onClick={() => setAllOut((x) => !x)}
                    className="mt-1.5 cursor-pointer text-small font-semibold text-accent"
                  >
                    {allOut ? "Show fewer" : `Show all ${leftOut.length}`}
                  </button>
                )}
              </div>
            )}
            {dva && sessionNo && (
              <div className="mt-4 rounded-card border border-watch-dot bg-watch-bg p-4 text-small">
                <p className="font-semibold text-watch">
                  DVA referral: this is session {sessionNo} of {dva.total}
                </p>
                <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface">
                  <span
                    className="block h-full rounded-full bg-watch-dot"
                    style={{ width: `${(sessionNo / dva.total) * 100}%` }}
                  />
                </span>
                <p className="mt-2 text-ink-900">
                  Referral ends {dayYear(dva.endD)} or after {dva.total} sessions, whichever is
                  first. After this visit, {dva.total - sessionNo} session
                  {dva.total - sessionNo === 1 ? " is" : "s are"} left.
                  {dva.total - sessionNo <= 1 ? " Ask the GP for a new referral now." : ""}
                </p>
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() =>
                    void act({
                      type: "task.create",
                      title: `Ask the GP for a new DVA referral for ${patient?.name ?? "the patient"}`,
                      owner: me,
                      dueD: addBusinessDays(0, 2),
                      source: "Book a visit",
                    })
                  }
                >
                  <ListChecks className="size-4" aria-hidden="true" />
                  Create task: new GP referral
                </Button>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Card({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <h2 className="mb-4 flex items-center gap-2.5 text-section font-semibold text-ink-900">
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent-fill text-small font-bold text-on-accent">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice({
  on,
  onClick,
  children,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled && !on}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border px-3.5 text-small font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        on
          ? "border-accent-fill bg-accent-tint text-accent"
          : "border-border bg-surface text-ink-900 hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}
