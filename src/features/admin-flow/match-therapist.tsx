"use client";

import {
  Check,
  Clock,
  EyeOff,
  House,
  Info,
  School,
  Send,
  Smile,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { firstName, matchFor, therapistOf, type MatchResult } from "@/lib/admin-flow/derive";
import {
  clock,
  dayMonth,
  dayShort,
  inSummerSchoolHolidays,
  isWorkday,
} from "@/lib/admin-flow/time";
import {
  SERVICE_NAME,
  type Discipline,
  type FlowState,
  type Referral,
} from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { FlowProgram, FlowScreen, Initials, Panel } from "./ui";

const SHORT: Record<Discipline, string> = {
  OT: "OT",
  Speech: "speech therapist",
  Physio: "physio",
  Psychology: "psychologist",
  "Exercise Phys": "exercise physiologist",
  Nursing: "nurse",
  Podiatry: "podiatrist",
  Dietetics: "dietitian",
  "Trauma Therapy": "trauma therapist",
};

export function MatchTherapist({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state) => {
        const r = state.referrals.find((x) => x.id === id);
        if (!r)
          return (
            <p className="text-body text-ink-700">
              This referral isn&apos;t in the inbox any more.
            </p>
          );
        return <Match state={state} r={r} />;
      }}
    </FlowScreen>
  );
}

/** The first visit and the next two at the same fortnightly rhythm, moved off holidays. */
export function suggestTimes(first: { d: number; start: number }) {
  const out = [first];
  let d = first.d;
  while (out.length < 3) {
    d += 14;
    let x = d;
    while (!isWorkday(x)) x += 1;
    out.push({ d: x, start: first.start });
  }
  return out;
}

function Match({ state, r }: { state: FlowState; r: Referral }) {
  const router = useRouter();
  const service = r.services.find((s) => s.decision === "accept") ?? r.services[0];
  const discipline = service?.discipline ?? "OT";
  const { shown, hidden, total } = matchFor(state, r, discipline);
  const [pick, setPick] = useState(shown[0]?.therapist.id ?? "");
  const chosen = shown.find((m) => m.therapist.id === pick);
  const times = chosen?.firstFree ? suggestTimes(chosen.firstFree) : [];
  const [slot, setSlot] = useState(0);
  const [why, setWhy] = useState(false);
  const [busy, setBusy] = useState(false);
  const parent =
    r.bookingContact.relation === "mother"
      ? "Mum"
      : r.bookingContact.relation === "father"
        ? "Dad"
        : "";
  const [note, setNote] = useState(
    [
      `${parent ? `${parent} ` : ""}${firstName(r.bookingContact.name)} prefers ${r.bookingContact.method === "text" ? "texts" : "calls"}${r.bookingContact.best ? ` ${r.bookingContact.best}` : ""}.`,
      r.clinicalCheck
        ? `${firstName(r.clinicalCheck.by)}'s clinical check note is attached: ${r.present ? `${r.present.toLowerCase()} present` : "no one needs to be present"}${r.behaviours ? ", plan for leaving the room" : ""}.`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
  const waitlisted = r.services.filter((s) => s.decision === "waitlist");
  const [again, setAgain] = useState(false);
  const waiting = r.offer?.status === "waiting" || r.offer?.status === "suggested";
  // Asking someone else takes the open offer back, so it is a deliberate step.
  const offerOut = waiting && !again;
  const offerTherapist = therapistOf(state, r.offer?.therapistId);

  const send = async () => {
    if (!chosen || !times.length) return;
    setBusy(true);
    const ok = await act({
      type: "referral.offer",
      id: r.id,
      therapistId: chosen.therapist.id,
      times,
      chosen: slot,
      note,
    });
    setBusy(false);
    if (ok) router.push(`/care/referrals/${r.id}`);
  };

  const needs: [LucideIcon, string][] = [
    [Stethoscope, `${SERVICE_NAME[discipline]} · ${service?.freq.toLowerCase() ?? ""}`],
    ...(r.visitsAt.includes("Home")
      ? [[House, `Home · ${r.suburb} ${r.postcode}`] as [LucideIcon, string]]
      : []),
    ...(r.visitsAt.includes("School")
      ? [
          [
            School,
            `School · ${/Tue|Thu/.test(r.comments ?? "") ? "Tue or Thu" : "school days"}`,
          ] as [LucideIcon, string],
        ]
      : []),
    ...(r.bookingContact.best
      ? [[Clock, `Home visits ${r.bookingContact.best}`] as [LucideIcon, string]]
      : []),
    [
      Smile,
      r.age < 18
        ? `Paediatrics · ${(r.diagnosis.split(",")[0] ?? "").toLowerCase().replace("autism spectrum disorder", "autism")}`
        : r.diagnosis,
    ],
    ...(r.present ? [[Users, `${r.present} present`] as [LucideIcon, string]] : []),
  ];
  const musts = [
    `Registered ${discipline === "OT" ? "OT" : SERVICE_NAME[discipline]}`,
    ...(r.age < 18 ? ["Works with children", "Blue Card current"] : []),
    `Covers ${r.suburb}`,
    `${r.program} services`,
    "Room for a new client",
  ];
  const hiddenWords = (() => {
    const byReason = new Map<string, string[]>();
    hidden.forEach((h) =>
      byReason.set(h.reason, [...(byReason.get(h.reason) ?? []), h.therapist.name]),
    );
    return [...byReason.entries()]
      .map(([reason, names]) =>
        names.length === 1
          ? `${names[0]} ${reason}`
          : `${names[0]} and ${names.length - 1} other${names.length > 2 ? "s" : ""} ${reason.replace("doesn't", "don't")}`,
      )
      .join(" · ");
  })();

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/referrals" className="font-semibold text-accent">
          Referrals
        </Link>
        <span className="text-ink-500"> › </span>
        <Link href={`/care/referrals/${r.id}`} className="font-semibold text-accent">
          {r.id}
        </Link>
        <span className="text-ink-500"> › Match therapist</span>
      </nav>
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-h1-compact font-bold text-ink-900">
            Find {discipline === "OT" ? "an" : "a"} {SHORT[discipline]} for {r.first} {r.last}
          </h1>
          <FlowProgram program={r.program} />
          <Tag tone={offerOut ? "watch" : "healthy"}>
            {offerOut ? "Offer sent" : "Ready to match"}
          </Tag>
        </div>
        <p className="mt-1.5 text-body text-ink-700">
          {r.acceptedD !== undefined
            ? `Accepted ${dayShort(r.acceptedD)} ${clock(r.acceptedMin ?? 0)} · `
            : ""}
          {r.first} is now a patient
          {waitlisted
            .map(
              (w) =>
                ` · ${SERVICE_NAME[w.discipline].toLowerCase().replace(/^./, (c) => c.toUpperCase())} is waitlisted${w.reviewD !== undefined ? `, review on ${dayMonth(w.reviewD)}` : ""}`,
            )
            .join("")}
        </p>
      </header>

      <ol className="grid grid-cols-5 gap-3">
        {[
          ["Received", `${dayShort(r.receivedD).slice(0, 3)} ${clock(r.receivedMin)}`],
          ["Checks", `all ${r.checks.length} passed`],
          ["Decision", `${discipline} accepted ${clock(r.acceptedMin ?? 0)}`],
          ["Ready to match", offerOut ? "offer sent" : "you are here"],
          ["First visit", "after the therapist accepts"],
        ].map(([label, sub], i) => (
          <li key={label}>
            <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
              <span
                className="block h-full rounded-full bg-accent-fill"
                style={{ width: i < 3 ? "100%" : i === 3 ? "50%" : "0%" }}
              />
            </span>
            <span
              className={cn(
                "mt-2 block text-small font-semibold",
                i <= 3 ? "text-ink-900" : "text-ink-500",
              )}
            >
              {label}
            </span>
            <span className="text-caption text-ink-500">{sub}</span>
          </li>
        ))}
      </ol>

      {offerOut && r.offer && (
        <p className="rounded-card bg-watch-bg px-4 py-3 text-small font-semibold text-watch">
          An offer is with {offerTherapist?.name}, answer by {dayShort(r.offer.answerByD)}{" "}
          {clock(r.offer.answerByMin)}. If{" "}
          {offerTherapist ? firstName(offerTherapist.name) : "they"} declines or doesn&apos;t
          answer, it comes back here.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-accent underline"
            onClick={() => setAgain(true)}
          >
            Offer to someone else instead
          </button>
        </p>
      )}
      {waiting && again && (
        <p className="rounded-card bg-watch-bg px-4 py-3 text-small font-semibold text-watch">
          Sending a new offer takes back the one with {offerTherapist?.name}.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-accent underline"
            onClick={() => setAgain(false)}
          >
            Keep waiting
          </button>
        </p>
      )}
      <PastOffers state={state} r={r} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <Panel title={<Num n={1}>What {r.first} needs</Num>}>
            <div className="flex flex-wrap gap-2">
              {needs.map(([Icon, text]) => (
                <span
                  key={text}
                  className="inline-flex h-9 items-center gap-2 rounded-control border border-border px-3 text-small font-semibold text-ink-900"
                >
                  <Icon className="size-4 text-accent" aria-hidden="true" />
                  {text}
                </span>
              ))}
            </div>
            {r.visitsAt.includes("School") && inSummerSchoolHolidays(times[0]?.d ?? 0) && (
              <p className="mt-4 flex gap-2.5 rounded-card bg-available-bg px-4 py-3 text-small font-medium text-available">
                <Info className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                Queensland school holidays until late January. The first visits are at home. School
                visits start in Term 1.
              </p>
            )}
            <p className="mt-5 border-t border-dashed border-border pt-4 label-caps text-ink-700">
              Must have (therapists who miss any are hidden)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {musts.map((m) => (
                <span
                  key={m}
                  className="inline-flex h-7 items-center gap-1.5 rounded-tag bg-healthy-bg px-2.5 text-caption font-semibold text-healthy"
                >
                  <Check className="size-3.5" aria-hidden="true" />
                  {m}
                </span>
              ))}
            </div>
          </Panel>

          <Panel
            title={<Num n={2}>Best matches</Num>}
            aside={
              <span className="text-small font-semibold text-ink-500">
                {shown.length} of {total} {discipline === "OT" ? "OTs" : SHORT[discipline] + "s"}
              </span>
            }
          >
            <div className="space-y-3">
              {shown.length === 0 && (
                <p className="rounded-card border border-dashed border-border-strong p-6 text-center text-small text-ink-500">
                  No {SHORT[discipline]} passes every must-have. Waitlist this service from the
                  referral.
                </p>
              )}
              {shown.map((m, i) => (
                <Candidate
                  key={m.therapist.id}
                  m={m}
                  saidNo={r.pastOffers?.some(
                    (o) => o.therapistId === m.therapist.id && o.outcome === "declined",
                  )}
                  best={i === 0}
                  selected={pick === m.therapist.id}
                  onPick={() => {
                    setPick(m.therapist.id);
                    setSlot(0);
                  }}
                />
              ))}
              {hidden.length > 0 && (
                <div className="rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
                  <div className="flex items-center gap-2.5">
                    <EyeOff className="size-4 flex-none" aria-hidden="true" />
                    <span className="flex-1">
                      {hidden.length} {discipline === "OT" ? "OTs" : SHORT[discipline] + "s"}{" "}
                      hidden: {hiddenWords}.
                    </span>
                    <button
                      type="button"
                      className="cursor-pointer font-semibold text-accent"
                      onClick={() => setWhy((w) => !w)}
                      aria-expanded={why}
                    >
                      {why ? "Hide" : "Show why"}
                    </button>
                  </div>
                  {why && (
                    <ul className="mt-2 space-y-1 pl-6">
                      {hidden.map((h) => (
                        <li key={h.therapist.id}>
                          <b className="text-ink-900">{h.therapist.name}</b> · based in{" "}
                          {h.therapist.base} · {h.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </Panel>
        </div>

        {chosen && !offerOut && (
          <aside className="sticky top-[calc(var(--topbar-h)+16px)] rounded-card border border-border bg-surface p-5">
            <h2 className="text-section font-semibold text-ink-900">
              Offer to {chosen.therapist.name}
            </h2>
            <dl className="mt-2 text-small">
              {[
                ["Patient", `${r.first} ${r.last}, ${r.age} · ${r.program}`],
                ["Service", `${discipline} · ${service?.freq.toLowerCase() ?? ""}`],
                ["First visit", "Assessment · 90 min"],
                ["Where", `Home · ${r.address.replace(/ \d{4}$/, "").replace(" Street", " St")}`],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-3 border-b border-border py-2.5">
                  <dt className="w-24 flex-none text-ink-500">{k}</dt>
                  <dd className="font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
              <div className="flex gap-3 border-b border-border py-2.5">
                <dt className="w-24 flex-none text-ink-500">Safety</dt>
                <dd
                  className={cn(
                    "font-semibold",
                    r.behaviours || r.risk ? "text-watch" : "text-ink-900",
                  )}
                >
                  {r.behaviours
                    ? `Behaviours of concern${r.present ? ` · ${r.present.toLowerCase()} present` : ""}`
                    : r.risk
                      ? "Known risk"
                      : "Nothing flagged"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 label-caps text-ink-700">Suggested first visit</p>
            <div
              role="radiogroup"
              aria-label="First visit time"
              className="mt-2 flex flex-wrap gap-2"
            >
              {times.map((t, i) => (
                <button
                  key={`${t.d}-${t.start}`}
                  type="button"
                  role="radio"
                  aria-checked={slot === i}
                  onClick={() => setSlot(i)}
                  className={cn(
                    "h-9 cursor-pointer rounded-control border px-3 text-small font-semibold",
                    slot === i
                      ? "border-accent-fill bg-accent-fill text-on-accent"
                      : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                  )}
                >
                  {dayShort(t.d)} {clock(t.start)}
                </button>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="label-caps text-ink-700">
                Note to {firstName(chosen.therapist.name)}
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={4}
                className={cn(inputClass, "mt-2 h-auto py-2")}
              />
            </label>
            <p className="mt-4 rounded-card bg-available-bg px-4 py-3 text-small font-medium text-available">
              {firstName(chosen.therapist.name)} has <b>1 business day</b> to accept. If they
              decline or don&apos;t answer, the offer comes back to you.
            </p>
            <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
              <ButtonLink href={`/care/referrals/${r.id}`}>Cancel</ButtonLink>
              <Button
                variant="primary"
                loading={busy}
                onClick={() => void send()}
                disabled={!times.length}
              >
                <Send className="size-4" aria-hidden="true" />
                Send offer to {firstName(chosen.therapist.name)}
              </Button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** Who was already asked, and what they said. They can still be asked again. */
function PastOffers({ state, r }: { state: FlowState; r: Referral }) {
  if (!r.pastOffers?.length) return null;
  return (
    <Panel title="Already asked">
      <ul className="divide-y divide-border text-small">
        {r.pastOffers.map((o, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
            <span className="font-semibold text-ink-900">
              {therapistOf(state, o.therapistId)?.name ?? "A therapist who has left"}
            </span>
            <span className="text-ink-500">
              {o.outcome === "declined" ? "Said no" : "Offer taken back"} {dayShort(o.endedD)}
            </span>
            {o.reply && <span className="text-ink-700">{o.reply}</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Num({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent-fill text-small font-bold text-on-accent">
        {n}
      </span>
      {children}
    </span>
  );
}

export function Candidate({
  m,
  best,
  selected,
  saidNo,
  onPick,
}: {
  m: MatchResult;
  saidNo?: boolean;
  best: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const t = m.therapist;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-card border p-4",
        selected ? "border-2 border-accent-fill bg-accent-tint/40" : "border-border",
      )}
    >
      <Initials name={t.name} size="lg" />
      <div className="min-w-60 flex-1">
        <p className="flex items-center gap-2 text-section font-semibold text-ink-900">
          {t.name}
          {best && (
            <span className="rounded-tag bg-accent-fill px-2 py-0.5 text-caption font-semibold text-on-accent">
              Best match
            </span>
          )}
          {saidNo && (
            <span className="rounded-tag border border-border-strong px-2 py-0.5 text-caption font-semibold text-ink-700">
              Said no before
            </span>
          )}
        </p>
        <p className="text-small text-ink-500">
          {t.discipline} · based in {t.base} · {m.minutes} min, {m.km} km
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {t.strengths.map((s) => (
            <span
              key={s}
              className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy"
            >
              {s}
            </span>
          ))}
          <span className="rounded-tag bg-sunken px-2.5 py-1 text-caption font-semibold text-ink-700">
            Room for {t.room} more
          </span>
        </div>
      </div>
      <div className="w-52 text-small">
        <p className="text-ink-500">First free after 3 pm</p>
        <p className="font-semibold text-ink-900">
          {m.firstFree
            ? `${dayShort(m.firstFree.d)} · ${clock(m.firstFree.start)}`
            : "Nothing in 6 weeks"}
        </p>
        <p className="text-ink-500">{m.then}</p>
      </div>
      {selected ? (
        <span className="inline-flex h-10 items-center rounded-control bg-accent-fill px-4 text-small font-semibold text-on-accent">
          Selected
        </span>
      ) : (
        <Button onClick={onPick}>Choose</Button>
      )}
    </div>
  );
}
