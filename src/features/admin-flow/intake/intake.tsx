"use client";

import {
  ArrowLeft,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardList,
  FileText,
  History,
  Link as LinkIcon,
  ListChecks,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  PhoneCall as Answered,
  Plus,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  UserRoundSearch,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { toneTile } from "@/components/ui/page-title";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { leadOf, nextAction, therapistOf, unmatched } from "@/lib/admin-flow/derive";
import { journeyOf } from "@/lib/admin-flow/journey";
import { clock, dayShort } from "@/lib/admin-flow/time";
import { CHANNELS, type FlowState, type Referral } from "@/lib/admin-flow/types";
import { cn } from "@/lib/cn";
import type { AcceptedLogin } from "@/lib/live/family-rules";
import { ReferralDetail } from "@/features/live/referral-detail";
import { useResource } from "@/lib/live/client";
import type { PendingIntakeDto } from "@/lib/live/intake";
import { AddEmail } from "../add-email";
import { PhoneCall } from "../phone-call";
import { LoginDetails } from "../portal-access";
import { RequestOrigin } from "../request-origin";
import { TellThem } from "../tell-them";
import { act } from "../use-flow";
import { Empty, FlowProgram, Initials, FlowScreen, Panel } from "../ui";
import { Board } from "./board";
import {
  AskInfo,
  ClinicalCheck,
  Decide,
  Decided,
  DeclineReferral,
  RecordAnswer,
  stageTone,
} from "./decide";
import { Duplicates } from "./duplicates";
import { EmailDraft, EmailOriginal } from "./email";
import { IntakeForm } from "./form";
import {
  PATH,
  PersonPicker,
  spaceOf,
  stageName,
  STAGES,
  START,
  type Space,
  type StageId,
} from "./list";
import { Match } from "./match";
import { JourneyTrack } from "./journey-track";
import { Menu } from "./menu";
import { Workspaces } from "./workspaces";

/** Changes the address without loading the page again; the search params follow it. */
function go(patch: Record<string, string | null>, replace = false) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  window.history[replace ? "replaceState" : "pushState"](null, "", url);
}
const open = (who: string | null) =>
  go({ who, view: null, family: null, channel: null, for: null });

/**
 * Two workspaces over the same people. Intake decides who becomes a patient; Matching finds a
 * therapist for whoever was approved. Each opens on its counts and a list, and one person's case
 * opens on its own.
 */
export function Intake({ space = "intake" }: { space?: Space }) {
  return (
    <FlowScreen>
      {(state, actor) => (
        <View state={state} me={actor.name} canCheck={!!actor.canTriage} space={space} />
      )}
    </FlowScreen>
  );
}

function View({
  state,
  me,
  canCheck,
  space,
}: {
  state: FlowState;
  me: string;
  canCheck: boolean;
  space: Space;
}) {
  // Held here because approving moves the person on, and the password is only ever shown once.
  const [login, setLogin] = useState<AcceptedLogin | null>(null);
  const router = useRouter();
  const params = useSearchParams();
  const who = params.get("who");
  const linked = params.get("stage");
  const stage: StageId =
    STAGES.find((s) => s.id === linked && s.space === space)?.id ??
    (linked === "decided" && space === "intake" ? "declined" : START[space]);
  const adding = params.get("add");
  const setDialog = (add: "call" | "email" | null) => go({ add }, true);
  const pending = useResource<{ patients: PendingIntakeDto[] }>(
    space === "intake" ? "/api/care/patients/intake" : null,
    (e) => e.type === "care",
  );
  const r = state.referrals.find((x) => x.id === who);
  const email = state.intakeEmails?.find((e) => e.id === who && e.status === "waiting");
  const approved = (details: AcceptedLogin, id: string | null) => {
    setLogin(details);
    go({ who: id }, true);
  };
  const back = { label: `Back to ${space}`, onClick: () => open(null) };
  const picker = who && (
    <PersonPicker
      state={state}
      stage={stage}
      selected={who}
      onPick={(p) => {
        const to = p.r ? spaceOf(p.r) : "intake";
        if (to === space) open(p.id);
        else router.push(`${PATH[to]}?who=${encodeURIComponent(p.id)}`);
      }}
    />
  );

  return (
    <>
      {!who ? (
        <div className="space-y-4">
          <Workspaces
            state={state}
            space={space}
            actions={
              space === "intake" && (
                <>
                  <Menu
                    label="More"
                    items={[
                      { label: "Log a phone call", icon: Phone, onClick: () => setDialog("call") },
                      {
                        label: "Paste an email or fax",
                        icon: Mail,
                        onClick: () => setDialog("email"),
                      },
                      { label: "Copy the website form link", icon: LinkIcon, onClick: copyLink },
                      {
                        label: "Messages to referrers",
                        icon: MessageSquare,
                        onClick: () => router.push("/care/referrals/messages"),
                      },
                    ]}
                    note="Referrals reach us by the website form, referrals@medisense.com.au, 07 3000 4100, fax 07 3000 4101 and My Aged Care."
                  />
                  <Button variant="primary" onClick={() => open("new")}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add patient
                  </Button>
                </>
              )
            }
          />
          <Board
            state={state}
            space={space}
            stage={stage}
            toFinish={pending.data?.patients.length}
            onStage={(id) => go({ stage: id === START[space] ? null : id })}
          />
        </div>
      ) : who === "new" && space === "intake" ? (
        <div className="@container/person mx-auto w-full max-w-5xl space-y-4">
          <CaseHeader
            back={back}
            leading={<HeadIcon icon={UserPlus} />}
            title={params.get("family") ? "Add a family member" : "Add a patient"}
          />
          <IntakeForm
            // Another way of adding someone starts a fresh form.
            key={params.toString()}
            state={state}
            me={me}
            family={params.get("family")}
            channel={CHANNELS.find((c) => c === params.get("channel")) ?? null}
            existing={params.get("for") === "existing"}
            onSaved={open}
            onLogin={approved}
            onCancel={() => open(null)}
          />
        </div>
      ) : email && space === "intake" ? (
        <div key={email.id} className="@container/person space-y-4">
          <CaseHeader
            back={back}
            leading={<HeadIcon icon={Mail} />}
            title={`${email.via} to check`}
            actions={picker}
          />
          <div className="grid items-start gap-5 @4xl/person:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <EmailOriginal e={email} />
            <div className="@container">
              <EmailDraft state={state} e={email} onSaved={open} />
            </div>
          </div>
        </div>
      ) : r && params.get("view") === "record" && r.liveId ? (
        <div className="space-y-4">
          <Button onClick={() => go({ view: null })}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to {r.first}
          </Button>
          <ReferralDetail id={r.liveId} inbox={r.id} />
        </div>
      ) : r ? (
        <div
          key={r.id}
          className={
            space === "intake"
              ? "@container/person mx-auto w-full max-w-5xl space-y-4"
              : "@container/person space-y-4"
          }
        >
          <PersonHeader r={r} back={back} picker={picker} />
          <JourneyTrack {...journeyOf(state, r)} />
          {space === "matching" ? (
            <MatchCase state={state} r={r} />
          ) : (
            <IntakeCase
              state={state}
              r={r}
              me={me}
              canCheck={canCheck}
              onLogin={(details) => approved(details, r.id)}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <CaseHeader back={back} title="Not found" actions={picker} />
          <Empty>
            This person isn&apos;t here any more. Someone may have joined them to another record.
          </Empty>
        </div>
      )}
      {adding === "call" && <PhoneCall state={state} onClose={() => setDialog(null)} />}
      {adding === "email" && <AddEmail onClose={() => setDialog(null)} />}
      {login && <LoginDetails login={login} onClose={() => setLogin(null)} />}
    </>
  );
}

function copyLink() {
  const link = `${window.location.origin}/refer`;
  void navigator.clipboard?.writeText(link);
  toast("Website form link copied", { detail: link });
}

/** One person's page: a way back, who it is, and what can be done from here. */
function CaseHeader({
  back,
  leading,
  title,
  tags,
  meta,
  actions,
}: {
  back: { label: string; onClick: () => void };
  leading?: ReactNode;
  title: ReactNode;
  tags?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header>
      <button
        type="button"
        onClick={back.onClick}
        className="mb-2 inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-small font-semibold text-accent"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {back.label}
      </button>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3.5">
          {leading}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-h1-compact font-bold text-ink-900">{title}</h1>
              {tags}
            </div>
            {meta && <p className="mt-1 text-small text-ink-700">{meta}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

function HeadIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-11 flex-none items-center justify-center rounded-control",
        toneTile.teal,
      )}
    >
      <Icon className="size-5.5" />
    </span>
  );
}

function PersonHeader({
  r,
  back,
  picker,
}: {
  r: Referral;
  back: { label: string; onClick: () => void };
  picker: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const next = r.stage === "needs-info" ? nextAction(r) : null;
  return (
    <CaseHeader
      back={back}
      leading={<Initials name={`${r.first} ${r.last}`} size="lg" />}
      title={`${r.first} ${r.last}`}
      tags={
        <>
          <FlowProgram program={r.program} />
          <Tag tone={stageTone[r.stage]}>{stageName(r)}</Tag>
        </>
      }
      meta={
        <>
          {[
            r.age ? `${r.age} yrs` : null,
            r.suburb,
            `${r.channel}, ${dayShort(r.receivedD)} ${clock(r.receivedMin)}`,
          ]
            .filter(Boolean)
            .join(" · ")}{" "}
          · <span className="font-mono">{r.id}</span>
        </>
      }
      actions={
        <>
          {(next === "Chase GP" || next === "Chase insurer") && (
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                await act({ type: "referral.chase", id: r.id });
                setBusy(false);
              }}
            >
              {next}
            </Button>
          )}
          {r.liveId && <Button onClick={() => go({ view: "record" })}>Files and history</Button>}
          {picker}
        </>
      }
    />
  );
}

/** Finding a therapist, for someone Intake has approved. */
function MatchCase({ state, r }: { state: FlowState; r: Referral }) {
  if (spaceOf(r) !== "matching")
    return (
      <Empty>
        {r.first} hasn&apos;t been approved, so there is nobody to match yet.
        <ButtonLink href={`${PATH.intake}?who=${r.id}`} className="mx-auto mt-4 w-fit">
          Open in Intake
        </ButtonLink>
      </Empty>
    );
  const said = r.stage === "matched" && r.offer?.status === "accepted";
  return (
    <>
      {!said && <Match key={`${r.id}-${unmatched(r).length}`} state={state} r={r} />}
      <Panel
        icon={ClipboardList}
        tone="blue"
        title="Their details"
        aside={
          <ButtonLink href={`${PATH.intake}?who=${r.id}`} size="sm">
            See or correct
          </ButtonLink>
        }
      >
        <Facts r={r} />
      </Panel>
    </>
  );
}

/** Checking and deciding on one person. Their own duplicate, risk and gaps show here only. */
function IntakeCase({
  state,
  r,
  me,
  canCheck,
  onLogin,
}: {
  state: FlowState;
  r: Referral;
  me: string;
  canCheck: boolean;
  onLogin: (login: AcceptedLogin) => void;
}) {
  const [dialog, setDialog] = useState<"info" | "answer" | "decline" | null>(null);
  // A decision for each service is its own short list; everything else is on the form.
  const [each, setEach] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const undecided = r.stage === "needs-review" || r.stage === "needs-info";
  const open = undecided || r.stage === "waitlisted";
  const approved = spaceOf(r) === "matching";
  const duplicate = r.pills.some((p) => p.label === "Possible duplicate");
  const risk = !!(r.behaviours || r.risk);
  const checkIsWaiting = risk && !r.clinicalCheck;
  const panels = (
    <>
      {r.documents.length > 0 && (
        <Panel icon={Paperclip} tone="orange" title="Files">
          <ul className="space-y-2.5 text-small">
            {r.documents.map((d, i) => (
              <li key={d.id ?? `${d.name}-${i}`} className="flex gap-2.5">
                {d.kind === "email" ? (
                  <Mail className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
                ) : (
                  <FileText className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
                )}
                <span className="min-w-0">
                  {d.id ? (
                    <a
                      href={`/api/care/intake/files/${d.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate font-semibold text-accent"
                    >
                      {d.name}
                    </a>
                  ) : (
                    <span className="block truncate font-semibold text-ink-900">{d.name}</span>
                  )}
                  <span className="text-caption text-ink-500">{d.meta}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {r.activity.length > 0 && (
        <Panel icon={History} tone="violet" title="Activity">
          <ol className="space-y-3 text-small">
            {[...r.activity].reverse().map((x, i) => (
              <li key={i}>
                <span className="block text-ink-900">{x.text}</span>
                <span className="text-caption text-ink-500">
                  {x.d === 0 ? "Today" : dayShort(x.d)} · {clock(x.min)}
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </>
  );
  const aside = <div className="grid items-start gap-5 @3xl/person:grid-cols-2">{panels}</div>;
  const form = (
    <IntakeForm
      state={state}
      me={me}
      editing={r}
      blocked={
        duplicate
          ? "Answer the possible duplicate above first."
          : checkIsWaiting
            ? `${leadOf(state)} checks the reported risk before ${r.first} can be approved.`
            : null
      }
      decisions={
        open
          ? [
              ...(r.stage === "needs-info"
                ? [
                    {
                      label: "Record the answer",
                      icon: Answered,
                      onClick: () => setDialog("answer"),
                    },
                  ]
                : undecided
                  ? [{ label: "Ask for info", icon: CircleHelp, onClick: () => setDialog("info") }]
                  : []),
              ...(r.services.length > 0
                ? [
                    {
                      label: r.services.length > 1 ? "Decide each service" : "Waitlist",
                      icon: ListChecks,
                      onClick: () => setEach(true),
                    },
                  ]
                : []),
              {
                label: "Decline",
                icon: CircleX,
                danger: true,
                onClick: () => setDialog("decline"),
              },
            ]
          : undefined
      }
      aside={aside}
      onSaved={() => undefined}
      onLogin={onLogin}
    />
  );

  return (
    <>
      {r.stage === "declined" && r.told?.state === "waiting" && <TellThem referrals={[r]} />}
      <RequestOrigin state={state} r={r} />
      {open && duplicate && (
        <Panel icon={UsersRound} tone="orange" title="Is this someone we already know?">
          <div className="@container">
            <Duplicates state={state} r={r} onOpen={(id) => go({ who: id })} />
          </div>
        </Panel>
      )}
      {open && risk && <Clinical state={state} r={r} canCheck={canCheck} />}

      {open ? (
        each ? (
          <>
            <Panel
              icon={ListChecks}
              title="Decide each service"
              aside={
                <button
                  type="button"
                  className="cursor-pointer text-small font-semibold text-accent"
                  onClick={() => setEach(false)}
                >
                  Back to the form
                </button>
              }
            >
              <div className="@container">
                <Decide
                  state={state}
                  r={r}
                  blocked={checkIsWaiting || duplicate}
                  onAccepted={onLogin}
                />
              </div>
            </Panel>
            {aside}
          </>
        ) : (
          form
        )
      ) : (
        <>
          {approved && (
            <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-border bg-surface p-5">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-section font-semibold text-ink-900">{r.first} is approved</h2>
                <p className="mt-0.5 text-small text-ink-700">
                  {r.stage === "ready"
                    ? "Next, find them a therapist."
                    : r.offer?.status === "accepted"
                      ? `${therapistOf(state, r.offer.therapistId)?.name ?? "Their therapist"} said yes.`
                      : `Offered to ${therapistOf(state, r.offer?.therapistId)?.name ?? "a therapist"}.`}
                </p>
              </div>
              {r.liveClientId && (
                <ButtonLink href={`/care/${r.liveClientId}`}>Open patient record</ButtonLink>
              )}
              <ButtonLink
                href={`${PATH.matching}?who=${r.id}`}
                variant={r.stage === "ready" ? "primary" : "secondary"}
              >
                <UserRoundSearch className="size-4" aria-hidden="true" />
                {r.stage === "ready" ? "Match a therapist" : "Open in Matching"}
              </ButtonLink>
            </section>
          )}
          <div className="grid items-start gap-5 @3xl/person:grid-cols-2">
            <div className="space-y-4">
              <Panel icon={CircleCheck} tone="green" title="What was decided">
                <Decided state={state} r={r} />
              </Panel>
              {!correcting && panels}
            </div>
            <Panel
              icon={ClipboardList}
              tone="blue"
              title="Their details"
              aside={
                <button
                  type="button"
                  aria-expanded={correcting}
                  className="cursor-pointer text-small font-semibold text-accent"
                  onClick={() => setCorrecting((x) => !x)}
                >
                  {correcting ? "Hide" : "See or correct"}
                </button>
              }
            >
              <Facts r={r} />
            </Panel>
          </div>
          {correcting && form}
        </>
      )}

      {dialog === "info" && <AskInfo r={r} onClose={() => setDialog(null)} />}
      {dialog === "answer" && <RecordAnswer r={r} onClose={() => setDialog(null)} />}
      {dialog === "decline" && <DeclineReferral r={r} onClose={() => setDialog(null)} />}
    </>
  );
}

function Facts({ r }: { r: Referral }) {
  const rows: [string, string][] = [
    ["Date of birth", r.dob ? `${r.dob} · ${r.age} yrs` : "Not given"],
    ["Diagnosis", r.diagnosis || "Not given"],
    ["Address", r.address.replace(/^, /, "")],
    ["Funding", r.planLine ?? r.program],
    ["Visits at", r.visitsAt],
    [
      "Books visits",
      [r.bookingContact.name, r.bookingContact.phone].filter(Boolean).join(" · ") || "Not given",
    ],
    ["Behaviours of concern", r.behaviours ?? "No"],
    ["Risk to therapist", r.risk ?? "No"],
  ];
  return (
    <dl className="@container text-small">
      <div className="grid gap-x-8 @lg:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="border-b border-border py-2.5">
            <dt className="text-caption text-ink-500">{k}</dt>
            <dd className="font-medium text-ink-900">{v}</dd>
          </div>
        ))}
      </div>
    </dl>
  );
}

/** The clinical lead's check: done, waiting for them, or theirs to record right here. */
function Clinical({ state, r, canCheck }: { state: FlowState; r: Referral; canCheck: boolean }) {
  if (r.clinicalCheck)
    return (
      <div className="flex gap-3 rounded-card bg-healthy-bg p-4 text-small text-ink-900">
        <ShieldCheck className="mt-0.5 size-5 flex-none text-healthy" aria-hidden="true" />
        <p>
          <span className="font-semibold text-healthy">Clinical check done</span> by{" "}
          {r.clinicalCheck.by}: &ldquo;{r.clinicalCheck.note}&rdquo;
        </p>
      </div>
    );
  return (
    <div>
      <div className="flex gap-3 rounded-card bg-watch-bg p-4 text-small text-ink-900">
        <ShieldAlert className="mt-0.5 size-5 flex-none text-watch" aria-hidden="true" />
        <p>
          <span className="font-semibold text-watch">Clinical check needed</span> because{" "}
          {r.behaviours ? "behaviours of concern are" : "a known risk is"} reported. It is with{" "}
          {leadOf(state)}, clinical lead. You can still ask for information or decline.
        </p>
      </div>
      {canCheck && (
        <div className="mt-4">
          <ClinicalCheck r={r} />
        </div>
      )}
    </div>
  );
}
