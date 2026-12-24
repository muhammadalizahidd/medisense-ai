"use client";

import {
  ArrowRight,
  Bell,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  FileText,
  Hourglass,
  Mail,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { firstName, matchFor, patientOf, therapistOf } from "@/lib/admin-flow/derive";
import { addBusinessDays, clock, dayShort, dayYear, dayMonth } from "@/lib/admin-flow/time";
import {
  CLINICAL_LEAD,
  SERVICE_NAME,
  type Decision,
  type FlowState,
  type Referral,
  type Stage,
} from "@/lib/admin-flow/types";
import type { AcceptedLogin, LoginAsk } from "@/lib/live/family-rules";
import { LoginDetails, PortalAccessFields, type PortalAccess } from "./portal-access";
import { RequestOrigin } from "./request-origin";
import { TellThem } from "./tell-them";
import { act } from "./use-flow";
import { FlowProgram, FlowScreen, Panel } from "./ui";
import { must } from "@/lib/admin-flow/time";

export const stageLabel: Record<Stage, string> = {
  "needs-review": "Needs review",
  "needs-info": "Needs info",
  ready: "Ready to match",
  waitlisted: "Waitlisted",
  declined: "Declined",
  matched: "Matched",
};
export const stageTone = {
  "needs-review": "available",
  "needs-info": "watch",
  ready: "healthy",
  waitlisted: "neutral",
  declined: "neutral",
  matched: "healthy",
} as const;

const WAITLIST_REASONS = [
  "No therapist free in the area",
  "Family asked to start later",
  "Funding not confirmed for this service",
];
const DECLINE_REASONS = [
  "Outside our service area",
  "Service not funded",
  "Needs a service we don't provide",
  "Family withdrew",
  "Duplicate of an existing referral",
];

export function FlowReferralDetail({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state, actor) => {
        const r = state.referrals.find((x) => x.id === id);
        if (!r)
          return (
            <p className="text-body text-ink-700">
              This referral isn&apos;t in the inbox any more.{" "}
              <Link href="/care/referrals">Back to Referrals</Link>
            </p>
          );
        return <Detail state={state} r={r} canCheck={!!actor.canTriage} />;
      }}
    </FlowScreen>
  );
}

type Choice = { decision?: Decision; reason: string; reviewD: number };

function Detail({ state, r, canCheck }: { state: FlowState; r: Referral; canCheck: boolean }) {
  const [dialog, setDialog] = useState<"info" | "decline" | null>(null);
  const [full, setFull] = useState(false);
  const [login, setLogin] = useState<AcceptedLogin | null>(null);
  const deciding = r.stage === "needs-review" || r.stage === "needs-info";
  const passed = r.checks.filter((c) => c.ok === true).length;
  const needsClinical = Boolean(r.behaviours || r.risk);
  const step =
    r.stage === "needs-info" ? 1 : r.stage === "ready" ? 3 : r.stage === "matched" ? 4 : 2;
  const firstVisit = r.patientId
    ? state.visits.find((v) => v.patientId === r.patientId && v.status === "booked")
    : undefined;

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/referrals" className="font-semibold text-accent">
          Referrals
        </Link>
        <span className="text-ink-500"> › {r.id}</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-h1-compact font-bold text-ink-900">
              {r.first} {r.last}
            </h1>
            <FlowProgram program={r.program} />
            <Tag tone={stageTone[r.stage]}>{stageLabel[r.stage]}</Tag>
          </div>
          <p className="mt-1.5 text-body text-ink-700">
            {r.age} yrs · {r.suburb} · referred by {r.referrer.name}
            {r.referrer.type && r.referrer.type !== "Self"
              ? `, ${r.referrer.type.toLowerCase()}`
              : ""}{" "}
            · by {r.channel.toLowerCase()} {dayShort(r.receivedD)} {clock(r.receivedMin)} · owner{" "}
            {r.owner ?? "none yet"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.liveId && (
            <ButtonLink variant="ghost" href={`/care/referrals/${r.liveId}?record=1`}>
              Files and history
            </ButtonLink>
          )}
          <ButtonLink href={`/care/referrals/new?edit=${r.id}`}>
            <Pencil className="size-4" aria-hidden="true" />
            Edit referral
          </ButtonLink>
          {deciding && (
            <>
              {(!needsClinical || r.clinicalCheck) &&
                !!r.services.length &&
                !r.pills.some((p) => p.label === "Possible duplicate") && (
                  <ButtonLink variant="primary" href={`/care/referrals/new?accept=${r.id}`}>
                    <Check className="size-4" aria-hidden="true" />
                    Accept and match
                  </ButtonLink>
                )}
              <Button onClick={() => setDialog("info")}>
                <CircleHelp className="size-4" aria-hidden="true" />
                Ask for more info
              </Button>
              <Button
                variant="danger"
                className="border-border-strong"
                onClick={() => setDialog("decline")}
              >
                <CircleX className="size-4" aria-hidden="true" />
                Decline
              </Button>
            </>
          )}
          {r.stage === "ready" && (
            <ButtonLink variant="primary" href={`/care/referrals/${r.id}/match`}>
              Match a therapist
              <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          )}
        </div>
      </header>

      {r.stage === "declined" && r.told?.state === "waiting" && <TellThem referrals={[r]} />}
      <RequestOrigin state={state} r={r} />

      <ol className="grid grid-cols-5 gap-3">
        {[
          ["Received", `${dayShort(r.receivedD).slice(0, 3)} ${clock(r.receivedMin)}`],
          [
            "Checks",
            step > 1 ? `all ${r.checks.length} passed` : `${passed} of ${r.checks.length}`,
          ],
          ["Decision", step === 2 ? "you are here" : step > 2 ? "done" : "after checks"],
          [
            "Ready to match",
            step === 3 ? "find a therapist" : step > 3 ? "offer sent" : "find a therapist",
          ],
          [
            "First visit",
            firstVisit ? `${dayShort(firstVisit.d)} ${clock(firstVisit.start)}` : "booked by admin",
          ],
        ].map(([label, sub], i) => (
          <li key={label}>
            <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
              <span
                className="block h-full rounded-full bg-accent-fill"
                style={{ width: i < step ? "100%" : i === step ? "45%" : "0%" }}
              />
            </span>
            <span
              className={cn(
                "mt-2 block text-small font-semibold",
                i <= step ? "text-ink-900" : "text-ink-500",
              )}
            >
              {label}
            </span>
            <span className="text-caption text-ink-500">{sub}</span>
          </li>
        ))}
      </ol>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <Panel title={<Numbered n={1}>Summary</Numbered>}>
            <dl className="grid gap-x-8 md:grid-cols-2">
              <Fact label="Date of birth">
                {r.dob} · {r.age} yrs
              </Fact>
              <Fact label="Diagnosis">{r.diagnosis}</Fact>
              <Fact label="Address">{r.address}</Fact>
              <Fact label={r.program === "NDIS" ? "NDIS plan" : "Funding"}>
                {r.planLine ?? r.program}
              </Fact>
              <Fact label="Visits at">{r.visitsAt}</Fact>
              <Fact label="Plan type">{r.planType ?? "Not needed"}</Fact>
              <Fact label="Signs agreement">{r.signatory}</Fact>
              <Fact label="Books visits">{r.booksVisits}</Fact>
              <Fact label="Safety">
                {r.behaviours ? (
                  <span className="font-semibold text-watch">
                    Behaviours of concern{r.present ? ` · ${r.present.toLowerCase()} present` : ""}
                  </span>
                ) : (
                  "No behaviours of concern"
                )}
              </Fact>
              <Fact label="Risk to therapist">{r.risk ?? "No"}</Fact>
            </dl>
            <button
              type="button"
              onClick={() => setFull((f) => !f)}
              className="mt-4 inline-flex cursor-pointer items-center gap-1 text-small font-semibold text-accent"
              aria-expanded={full}
            >
              {full ? "Hide the full referral" : "See full referral (all 9 sections)"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
            {full && <FullReferral r={r} />}
          </Panel>

          <Panel
            title={<Numbered n={2}>Decision for each service</Numbered>}
            aside={
              <span className="text-small font-semibold text-ink-500">
                {r.services.length} services
              </span>
            }
          >
            {needsClinical &&
              (r.clinicalCheck ? (
                <div className="mb-4 flex gap-3 rounded-card bg-healthy-bg p-4 text-small text-ink-900">
                  <ShieldCheck
                    className="mt-0.5 size-5 flex-none text-healthy"
                    aria-hidden="true"
                  />
                  <div>
                    <p>
                      <span className="font-semibold text-healthy">Clinical check done</span> by{" "}
                      {r.clinicalCheck.by}, clinical lead, {clock(r.clinicalCheck.min)}: &ldquo;
                      {r.clinicalCheck.note}&rdquo;
                    </p>
                    <p className="mt-1 text-caption text-ink-500">
                      Needed because {r.behaviours ? "behaviours of concern" : "a known risk"} is
                      Yes.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mb-4 flex gap-3 rounded-card bg-watch-bg p-4 text-small text-ink-900">
                  <ShieldAlert className="mt-0.5 size-5 flex-none text-watch" aria-hidden="true" />
                  <p>
                    <span className="font-semibold text-watch">Clinical check needed</span> before a
                    decision, because {r.behaviours ? "behaviours of concern" : "a known risk"} is
                    Yes. It is with {CLINICAL_LEAD}, clinical lead.
                  </p>
                </div>
              ))}
            {deciding && needsClinical && !r.clinicalCheck && canCheck && <ClinicalCheck r={r} />}
            {deciding ? (
              <Decide
                state={state}
                r={r}
                blocked={needsClinical && !r.clinicalCheck}
                onAccepted={setLogin}
              />
            ) : (
              <Decided state={state} r={r} />
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel
            title="Checks"
            aside={
              <Tag tone={passed === r.checks.length ? "healthy" : "watch"}>
                {passed} of {r.checks.length}
              </Tag>
            }
          >
            <ul className="space-y-2.5">
              {r.checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2.5 text-small text-ink-900">
                  {c.ok === true ? (
                    <CircleCheck
                      className="size-5 flex-none fill-healthy text-surface"
                      aria-label="Passed"
                    />
                  ) : c.ok === "pending" ? (
                    <Hourglass className="size-5 flex-none text-watch" aria-label="Pending" />
                  ) : (
                    <CircleX className="size-5 flex-none text-over" aria-label="Missing" />
                  )}
                  <span className={cn(c.ok !== true && "font-semibold")}>{c.label}</span>
                </li>
              ))}
            </ul>
          </Panel>
          {r.pills.some((p) => p.label === "Possible duplicate") && (
            <div className="rounded-card border border-over bg-over-bg p-4 text-small text-ink-900">
              <p className="font-semibold text-over">Possible duplicate</p>
              <p className="mt-1">Someone with the same details is already here.</p>
              <ButtonLink size="sm" className="mt-3" href={`/care/referrals/${r.id}/duplicate`}>
                Compare them
              </ButtonLink>
            </div>
          )}
          <Panel title="Activity">
            <ol className="relative space-y-3 border-l border-border pl-5">
              {r.activity.map((a, i) => (
                <li key={i} className="relative text-small">
                  <span
                    className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-accent-fill"
                    aria-hidden="true"
                  />
                  <span className="block font-medium text-ink-900">{a.text}</span>
                  <span className="text-caption text-ink-500">
                    {a.d === 0 ? "" : `${dayShort(a.d)} `}
                    {clock(a.min)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Documents">
            {r.documents.length === 0 ? (
              <p className="text-small text-ink-500">No documents saved yet.</p>
            ) : (
              <ul className="space-y-3">
                {r.documents.map((d, i) => (
                  <li key={`${d.name}-${i}`} className="flex items-center gap-2.5 text-small">
                    {d.kind === "email" ? (
                      <Mail className="size-4 flex-none text-accent" aria-hidden="true" />
                    ) : (
                      <FileText className="size-4 flex-none text-accent" aria-hidden="true" />
                    )}
                    <span className="flex-1 font-semibold text-ink-900">{d.name}</span>
                    <span className="text-caption text-ink-500">{d.meta}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>

      {login && <LoginDetails login={login} onClose={() => setLogin(null)} />}
      {dialog === "info" && <AskInfo r={r} onClose={() => setDialog(null)} />}
      {dialog === "decline" && <DeclineReferral r={r} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** The clinical lead reads the risk and says what must be in place. Admin can't record this. */
function ClinicalCheck({ r }: { r: Referral }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="mb-4 rounded-card border border-border p-4">
      <p className="text-small text-ink-900">
        <span className="font-semibold">To check:</span>{" "}
        {[r.behaviours, r.risk].filter(Boolean).join(" · ")}
      </p>
      <label className="mt-3 block text-caption font-semibold text-ink-700">
        What you checked, and what must be in place
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
        />
      </label>
      <div className="mt-3 flex justify-end">
        <Button
          variant="primary"
          loading={busy}
          disabled={!note.trim()}
          onClick={async () => {
            setBusy(true);
            await act({ type: "referral.clinicalCheck", id: r.id, note });
            setBusy(false);
          }}
        >
          Record clinical check
        </Button>
      </div>
    </div>
  );
}

function Numbered({ n, children }: { n: number; children: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent-fill text-small font-bold text-on-accent">
        {n}
      </span>
      {children}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 border-b border-border py-2.5 text-small">
      <dt className="w-36 flex-none text-ink-500">{label}</dt>
      <dd className="min-w-0 font-semibold text-ink-900">{children}</dd>
    </div>
  );
}

function FullReferral({ r }: { r: Referral }) {
  const sections: [string, [string, string | undefined | null][]][] = [
    [
      "1. How it came in",
      [
        ["Channel", r.channel],
        ["Received", `${dayShort(r.receivedD)} ${clock(r.receivedMin)}`],
        ["Referrer", `${r.referrer.name}${r.referrer.org ? ` · ${r.referrer.org}` : ""}`],
        ["Referrer type", r.referrer.type],
        ["Email", r.referrer.email],
        ["Phone", r.referrer.phone],
      ],
    ],
    [
      "2. Participant",
      [
        ["Name", `${r.first} ${r.last}`],
        ["Date of birth", r.dob],
        ["Address", r.address],
      ],
    ],
    [
      "3. Funding",
      [
        ["Program", r.program],
        ["Plan", r.planLine],
        ["Plan type", r.planType],
      ],
    ],
    [
      "4. Support coordinator",
      [["Coordinator", r.coordinator ? `${r.coordinator.name} · ${r.coordinator.phone}` : "None"]],
    ],
    ["5. Service agreement signatory", [["Signs", r.signatory]]],
    [
      "6. Booking contact",
      [
        ["Books visits", r.booksVisits],
        ["Phone", r.bookingContact.phone],
      ],
    ],
    ["7. Where visits happen", [["Places", r.visitsAt]]],
    [
      "8. Health and safety",
      [
        ["Diagnosis", r.diagnosis],
        ["Behaviours of concern", r.behaviours ?? "No"],
        ["Known risk", r.risk ?? "No"],
        ["Must be present", r.present ?? "No one"],
      ],
    ],
    [
      "9. Supports requested",
      [
        ...r.services.map((s): [string, string] => [
          SERVICE_NAME[s.discipline],
          `${s.freq} · ${s.urgency}`,
        ]),
        ["NDIS goals", r.goals],
        ["Comments", r.comments],
      ],
    ],
  ];
  return (
    <div className="mt-4 grid gap-4 rounded-card bg-sunken p-4 md:grid-cols-2">
      {sections.map(([title, rows]) => (
        <section key={title}>
          <h3 className="text-small font-semibold text-ink-900">{title}</h3>
          <dl className="mt-1 space-y-0.5 text-small">
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="w-36 flex-none text-ink-500">{k}</dt>
                  <dd className="text-ink-900">{v}</dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** Fridays from four weeks out, as waitlist review dates. */
function reviewDates() {
  const out: number[] = [];
  for (let d = 28; d <= 70; d += 1) {
    if (dayShort(d).startsWith("Fri") && addBusinessDays(d - 1, 1) === d) out.push(d);
  }
  return out.slice(0, 5);
}

function Decide({
  state,
  r,
  blocked,
  onAccepted,
}: {
  state: FlowState;
  r: Referral;
  blocked: boolean;
  onAccepted: (login: AcceptedLogin) => void;
}) {
  const dates = reviewDates();
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      r.services.map((s) => [
        s.discipline,
        { decision: s.decision, reason: s.reason ?? "", reviewD: s.reviewD ?? dates[0] ?? 28 },
      ]),
    ),
  );
  const [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [access, setAccess] = useState<PortalAccess>({
    email: r.request ? (r.form?.email ?? "") : (r.bookingContact.email ?? ""),
    account: null,
    accountEmail: "",
    relationship: r.request?.relationship ?? "",
    adultConsent: false,
  });
  const [ask, setAsk] = useState<LoginAsk | null>(null);
  const set = (discipline: string, patch: Partial<Choice>) =>
    setChoices((c) => ({ ...c, [discipline]: { ...must(c[discipline], "choice"), ...patch } }));

  const message = useMemo(() => draftMessage(r, choices), [r, choices]);
  const text = edited ?? message;
  const ready = r.services.every((s) => {
    const c = choices[s.discipline];
    if (!c?.decision) return false;
    if (c.decision !== "accept" && !c.reason) return false;
    return true;
  });

  // Sample referrals make no real patient, and a known patient keeps the sign-in they have.
  const needsLogin =
    !!(r.liveId || r.entered) &&
    !r.liveClientId &&
    r.services.some((s) => choices[s.discipline]?.decision === "accept");
  const adult = r.age >= 18 || !r.dob;
  const answered =
    !needsLogin ||
    (r.request
      ? r.request.origin === "self" || !adult || access.adultConsent
      : !ask ||
        access.account === "connect" ||
        (access.account === "family" &&
          !!access.relationship &&
          (!ask.adult || access.adultConsent)));

  const submit = async (send: boolean) => {
    setBusy(send ? "send" : "save");
    const answer = await act({
      type: "referral.decide",
      id: r.id,
      send,
      message: text,
      decisions: r.services.map((s) => ({
        discipline: s.discipline,
        decision: choices[s.discipline]?.decision,
        reason: choices[s.discipline]?.reason || undefined,
        reviewD:
          choices[s.discipline]?.decision === "waitlist"
            ? choices[s.discipline]?.reviewD
            : undefined,
      })),
      ...(needsLogin ? access : {}),
    });
    setBusy(null);
    if (answer && answer.ask) {
      const { email, choices: options } = answer.ask;
      setAsk(answer.ask);
      setAccess((x) => ({
        ...x,
        email,
        accountEmail: email,
        account: options.length === 1 ? (options[0] ?? null) : null,
      }));
    } else if (answer && answer.login) onAccepted(answer.login);
  };

  return (
    <div className="space-y-3">
      {r.services.map((s) => {
        const c = must(choices[s.discipline], "choice");
        const cover = matchFor(state, r, s.discipline).shown.length;
        return (
          <div key={s.discipline} className="rounded-card border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-section font-semibold text-ink-900">
                  {SERVICE_NAME[s.discipline]}
                </h3>
                <p className="text-small text-ink-500">
                  {s.freq} · {s.places} · {s.urgency}
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label={`Decision for ${SERVICE_NAME[s.discipline]}`}
                className="flex gap-2"
              >
                {(
                  [
                    ["accept", "Accept", Check],
                    ["waitlist", "Waitlist", Hourglass],
                    ["decline", "Decline", X],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={c.decision === value}
                    disabled={blocked}
                    onClick={() =>
                      set(s.discipline, {
                        decision: value,
                        reason: value === c.decision ? c.reason : "",
                      })
                    }
                    className={cn(
                      "inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border px-4 text-small font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      c.decision === value
                        ? value === "accept"
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : value === "waitlist"
                            ? "border-watch-dot bg-watch-bg text-watch"
                            : "border-over bg-over-bg text-over"
                        : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {c.decision === "accept" && (
              <p className="mt-3 flex items-center gap-2 text-small text-ink-900">
                <ArrowRight className="size-4 text-accent" aria-hidden="true" />
                <span>
                  Goes to <b>Ready to match</b>. {cover}{" "}
                  {s.discipline === "OT"
                    ? "OTs"
                    : `${SERVICE_NAME[s.discipline].toLowerCase()} therapists`}{" "}
                  cover {r.suburb}
                  {cover > 0 ? " and have room for a new patient." : ". Consider the waitlist."}
                </span>
              </p>
            )}
            {c.decision === "waitlist" && (
              <>
                <div className="mt-3 grid gap-3 md:grid-cols-[1fr_220px]">
                  <label className="text-caption font-semibold text-ink-700">
                    Waitlist reason
                    <Select
                      className="mt-1"
                      value={c.reason}
                      onChange={(e) => set(s.discipline, { reason: e.target.value })}
                    >
                      <option value="">Choose a reason</option>
                      {WAITLIST_REASONS.map((x) => (
                        <option key={x} value={x}>
                          {x.replace(
                            "therapist",
                            `${s.discipline === "Speech" ? "speech " : ""}therapist`,
                          )}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="text-caption font-semibold text-ink-700">
                    Review again on
                    <Select
                      className="mt-1"
                      value={c.reviewD}
                      onChange={(e) => set(s.discipline, { reviewD: Number(e.target.value) })}
                    >
                      {dates.map((d) => (
                        <option key={d} value={d}>
                          {dayYear(d)}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <p className="mt-3 flex items-center gap-2 text-small text-ink-900">
                  <Bell className="size-4 text-watch" aria-hidden="true" />
                  <span>
                    Goes to <b>Waitlisted</b>. A task reminds the owner on {dayMonth(c.reviewD)}.
                  </span>
                </p>
              </>
            )}
            {c.decision === "decline" && (
              <label className="mt-3 block text-caption font-semibold text-ink-700">
                Decline reason (required)
                <Select
                  className="mt-1"
                  value={c.reason}
                  onChange={(e) => set(s.discipline, { reason: e.target.value })}
                >
                  <option value="">Choose a reason</option>
                  {DECLINE_REASONS.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
        );
      })}

      {needsLogin && (
        <PortalAccessFields
          name={r.first}
          requested={r.request && { ...r.request, adult }}
          value={access}
          ask={ask}
          onChange={(patch) => {
            if (patch.email !== undefined) setAsk(null);
            setAccess((x) => ({
              ...x,
              ...(patch.email !== undefined ? { account: null, accountEmail: "" } : {}),
              ...patch,
            }));
          }}
        />
      )}

      <div className="border-t border-dashed border-border-strong pt-4">
        <p className="label-caps text-ink-700">Tell the family and referrer</p>
        <div className="mt-2 rounded-card border border-border bg-sunken p-4">
          <p className="text-small font-semibold text-ink-900">
            Text to {firstName(r.bookingContact.name)} · email copy to {firstName(r.referrer.name)}
          </p>
          <textarea
            aria-label="Message to the family"
            value={text}
            onChange={(e) => setEdited(e.target.value)}
            rows={3}
            className="mt-1 w-full resize-y border-0 bg-transparent text-small text-ink-900 outline-none"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!ready && (
          <span className="mr-auto text-small text-ink-500">
            {blocked
              ? "Waiting for the clinical check."
              : "Choose a decision for each service. Waitlist and Decline need a reason."}
          </span>
        )}
        {ready && !answered && (
          <span className="mr-auto text-small text-ink-500">Say who the email belongs to.</span>
        )}
        <Button
          disabled={!ready || blocked || !answered}
          loading={busy === "save"}
          onClick={() => void submit(false)}
        >
          Save without sending
        </Button>
        <Button
          variant="primary"
          disabled={!ready || blocked || !answered}
          loading={busy === "send"}
          onClick={() => void submit(true)}
        >
          Confirm decision and send
        </Button>
      </div>
    </div>
  );
}

function draftMessage(r: Referral, choices: Record<string, Choice>) {
  const who = firstName(r.bookingContact.name);
  const name = r.age < 18 ? `${r.first}'s` : "your";
  // Anyone holding the phone can read a text, so it never names the therapy.
  const by = (d: Decision) => r.services.filter((s) => choices[s.discipline]?.decision === d);
  const some = (xs: unknown[]) => (xs.length === r.services.length ? "" : " for part of it");
  const accepted = by("accept");
  const wait = by("waitlist");
  const declined = by("decline");
  const parts = [`Hi ${who},`];
  if (accepted.length)
    parts.push(
      `we have accepted ${name} referral${some(accepted)} and will call you this week to book the first visit.`,
    );
  if (wait.length) {
    const first = r.services.find((s) => choices[s.discipline]?.decision === "waitlist");
    const d = first ? choices[first.discipline]?.reviewD : undefined;
    const line = `${accepted.length ? "The rest" : "It"} is on our waitlist.${d ? ` We will update you by ${dayMonth(d)}.` : ""}`;
    parts.push(accepted.length ? line : `about ${name} referral: ${line}`);
  }
  if (declined.length)
    parts.push(
      `We are not able to offer ${some(declined) ? "everything asked for" : "this"} at this time, and ${firstName(r.referrer.name)} has the reason.`,
    );
  if (!accepted.length && !wait.length && !declined.length) parts.push("…");
  parts.push("Medisense");
  return parts.join(" ");
}

function Decided({ state, r }: { state: FlowState; r: Referral }) {
  const patient = patientOf(state, r.patientId);
  const therapist = therapistOf(state, patient?.therapistId ?? r.offer?.therapistId);
  return (
    <div className="space-y-3">
      {r.services.map((s) => (
        <div
          key={s.discipline}
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border p-4"
        >
          <div>
            <h3 className="text-section font-semibold text-ink-900">
              {SERVICE_NAME[s.discipline]}
            </h3>
            <p className="text-small text-ink-500">
              {s.freq} · {s.places} · {s.urgency}
              {s.reason ? ` · ${s.reason}` : ""}
              {s.reviewD !== undefined ? ` · review ${dayShort(s.reviewD)}` : ""}
            </p>
          </div>
          <Tag
            tone={
              s.decision === "accept" ? "healthy" : s.decision === "waitlist" ? "watch" : "neutral"
            }
          >
            {s.decision === "accept"
              ? "Accepted"
              : s.decision === "waitlist"
                ? "Waitlisted"
                : s.decision === "decline"
                  ? "Declined"
                  : "Not decided"}
          </Tag>
        </div>
      ))}
      {r.declineReason && (
        <p className="text-small text-ink-700">
          Declined: {r.declineReason}
          {r.told?.state === "portal" && ". They were told in their portal."}
          {r.told?.state === "done" && `. ${r.told.how} by ${r.told.by}.`}
        </p>
      )}
      {patient && (
        <p className="text-small text-ink-700">
          {patient.name} is a patient now with status{" "}
          <b>{patient.status === "needs-therapist" ? "Needs a therapist" : patient.status}</b>
          {therapist
            ? ` · ${r.offer && !patient.therapistId ? "offer with" : "therapist"} ${therapist.name}`
            : ""}
          .
        </p>
      )}
    </div>
  );
}

function AskInfo({ r, onClose }: { r: Referral; onClose: () => void }) {
  const missing = r.checks.filter((c) => c.ok !== true).map((c) => c.label);
  const [text, setText] = useState(
    missing.length
      ? `Please send: ${missing.join(", ")}.`
      : "Please send the current funding confirmation.",
  );
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Ask for more info"
      description={`Goes to ${r.referrer.name} and moves the referral to Needs info.`}
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!text.trim()}
            onClick={async () => {
              setBusy(true);
              if (await act({ type: "referral.askInfo", id: r.id, text })) onClose();
              setBusy(false);
            }}
          >
            Send request
          </Button>
        </>
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        What do you need?
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className={cn(inputClass, "mt-1 h-auto py-2")}
        />
      </label>
    </Dialog>
  );
}

/** What the person reads. Plain and kind, and never more than the reason needs. */
const DECLINE_WORDS: Record<string, string> = {
  "Outside our service area": "We don't have therapists in your area at the moment.",
  "Service not funded": "The funding we were given doesn't cover this service.",
  "Needs a service we don't provide": "This needs a service we don't provide.",
  "Family withdrew": "We've closed this request, as you asked.",
  "Duplicate of an existing referral": "We already have a request for this person.",
};

function DeclineReferral({ r, onClose }: { r: Referral; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const message = edited ?? DECLINE_WORDS[reason] ?? "";
  return (
    <Dialog
      title={`Decline ${r.first} ${r.last}?`}
      description="They are told in their portal. If they have no account, you'll be asked to tell them yourself. They can send a new request at any time."
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Keep referral</Button>
          <Button
            variant="danger-solid"
            loading={busy}
            disabled={!reason || !message.trim()}
            onClick={async () => {
              setBusy(true);
              if (await act({ type: "referral.decline", id: r.id, reason, message })) onClose();
              setBusy(false);
            }}
          >
            Decline referral
          </Button>
        </>
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        Reason (required)
        <Select className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {DECLINE_REASONS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </Select>
      </label>
      <label className="mt-4 block text-caption font-semibold text-ink-700">
        What they will read
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setEdited(e.target.value)}
          className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
        />
      </label>
    </Dialog>
  );
}
