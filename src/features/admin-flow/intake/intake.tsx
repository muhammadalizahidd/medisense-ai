"use client";

import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleHelp,
  CircleX,
  FileText,
  ListChecks,
  Mail,
  Phone,
  PhoneCall as Answered,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { leadOf, nextAction, therapistOf, unmatched } from "@/lib/admin-flow/derive";
import { clock, dayShort } from "@/lib/admin-flow/time";
import { CHANNELS, type FlowState, type Referral } from "@/lib/admin-flow/types";
import type { AcceptedLogin } from "@/lib/live/family-rules";
import { PendingIntake } from "@/features/live/intake/pending-intake";
import { ReferralDetail } from "@/features/live/referral-detail";
import { useResource } from "@/lib/live/client";
import type { PendingIntakeDto } from "@/lib/live/intake";
import { AddEmail } from "../add-email";
import { PhoneCall } from "../phone-call";
import { LoginDetails } from "../portal-access";
import { RequestOrigin } from "../request-origin";
import { TellThem, waitingToHear } from "../tell-them";
import { act } from "../use-flow";
import { Empty, FlowHeader, FlowProgram, FlowScreen, Panel } from "../ui";
import {
  AskInfo,
  ClinicalCheck,
  Decide,
  Decided,
  DeclineReferral,
  RecordAnswer,
  stageLabel,
  stageTone,
} from "./decide";
import { Duplicates } from "./duplicates";
import { EmailDraft, EmailOriginal } from "./email";
import { IntakeForm } from "./form";
import { IntakeList, peopleIn, STAGES, StageTabs, type StageId } from "./list";
import { Match } from "./match";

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
 * Everyone on their way to becoming a patient, on one page: the people waiting on the left, and
 * the form that adds, checks and approves them beside it.
 */
export function Intake() {
  return (
    <FlowScreen>
      {(state, actor) => <View state={state} me={actor.name} canCheck={!!actor.canTriage} />}
    </FlowScreen>
  );
}

const isStage = (v: string | null): v is StageId => STAGES.some((s) => s.id === v);

function View({ state, me, canCheck }: { state: FlowState; me: string; canCheck: boolean }) {
  const params = useSearchParams();
  const who = params.get("who");
  const linked = params.get("stage");
  const stage: StageId = isStage(linked)
    ? linked
    : linked === "declined" || linked === "matched"
      ? "decided"
      : "waiting";
  const adding = params.get("add");
  const dialog = adding === "call" || adding === "email" ? adding : null;
  const pending = useResource<{ patients: PendingIntakeDto[] }>(
    "/api/care/patients/intake",
    (e) => e.type === "care",
  );
  const finishing = stage === "finish" && !who;
  const setDialog = (add: "call" | "email" | null) => go({ add }, true);
  // Where there's room for both, the first person is open beside the list.
  const selected = who ?? peopleIn(state, stage)[0]?.id ?? null;
  const r = state.referrals.find((x) => x.id === selected);
  const email = state.intakeEmails?.find((e) => e.id === selected && e.status === "waiting");
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (who) pane.current?.scrollIntoView({ block: "nearest" });
  }, [who]);
  const saved = (id: string | null) => open(id);

  return (
    <div className="space-y-5">
      <div className={cn(who && "max-lg:hidden")}>
        <FlowHeader
          title="Intake"
          sub="Referrals, requests from accounts and people you add yourself. Approving someone makes them a patient."
          actions={
            <>
              <MoreMenu onEmail={() => setDialog("email")} />
              <Button onClick={() => setDialog("call")}>
                <Phone className="size-4" aria-hidden="true" />
                Log a phone call
              </Button>
              <Button variant="primary" onClick={() => open("new")}>
                <Plus className="size-4" aria-hidden="true" />
                Add patient
              </Button>
            </>
          }
        />
      </div>
      <div className={cn("space-y-4", who && "max-lg:hidden")}>
        <TellThem referrals={waitingToHear(state)} />
        <StageTabs
          state={state}
          stage={stage}
          toFinish={pending.data?.patients.length}
          onStage={(s) => go({ stage: s, who: null })}
        />
      </div>

      {finishing && <PendingIntake />}
      <div
        className={cn(
          "grid items-start gap-5 lg:grid-cols-[288px_minmax(0,1fr)]",
          finishing && "hidden",
        )}
      >
        <div className={cn(who && "max-lg:hidden")}>
          <IntakeList
            state={state}
            stage={stage}
            selected={who === "new" ? null : selected}
            onPick={open}
          />
        </div>
        <div
          ref={pane}
          className={cn(
            "@container/person min-w-0 scroll-mt-[calc(var(--topbar-h)+16px)]",
            !who && "max-lg:hidden",
          )}
        >
          <button
            type="button"
            className="mb-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-small font-semibold text-accent lg:hidden"
            onClick={() => open(null)}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to the list
          </button>
          {who === "new" ? (
            <NewPerson
              // Another way of adding someone starts a fresh form.
              key={params.toString()}
              state={state}
              me={me}
              family={params.get("family")}
              channel={params.get("channel")}
              existing={params.get("for") === "existing"}
              onSaved={saved}
            />
          ) : email ? (
            <div
              key={email.id}
              className="grid items-start gap-5 @4xl/person:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
            >
              <EmailOriginal e={email} />
              <div className="@container">
                <EmailDraft state={state} e={email} onSaved={saved} />
              </div>
            </div>
          ) : r ? (
            params.get("view") === "record" && r.liveId ? (
              <div className="space-y-4">
                <Button onClick={() => go({ view: null })}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back to {r.first}&apos;s form
                </Button>
                <ReferralDetail id={r.liveId} inbox={r.id} />
              </div>
            ) : (
              <PersonView key={r.id} state={state} r={r} me={me} canCheck={canCheck} />
            )
          ) : (
            <Empty>
              {who
                ? "This person isn't at intake any more. Someone may have joined them to another record."
                : STAGES.find((s) => s.id === stage)?.empty}{" "}
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent"
                onClick={() => open("new")}
              >
                Add a patient
              </button>
            </Empty>
          )}
        </div>
      </div>
      {dialog === "call" && <PhoneCall state={state} onClose={() => setDialog(null)} />}
      {dialog === "email" && <AddEmail onClose={() => setDialog(null)} />}
    </div>
  );
}

function NewPerson({
  state,
  me,
  family,
  channel,
  existing,
  onSaved,
}: {
  state: FlowState;
  me: string;
  family: string | null;
  channel: string | null;
  existing: boolean;
  onSaved: (id: string | null) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-h2 font-bold text-ink-900">
          {family ? "Add a family member" : "Add a patient"}
        </h2>
        <p className="mt-1 text-small text-ink-700">
          They become a patient as soon as you add them. If a risk is reported, the clinical lead
          checks it first.
        </p>
      </div>
      <IntakeForm
        state={state}
        me={me}
        family={family}
        channel={CHANNELS.find((c) => c === channel) ?? null}
        existing={existing}
        onSaved={onSaved}
        onCancel={() => open(null)}
      />
    </div>
  );
}

function PersonView({
  state,
  r,
  me,
  canCheck,
}: {
  state: FlowState;
  r: Referral;
  me: string;
  canCheck: boolean;
}) {
  const [dialog, setDialog] = useState<"info" | "answer" | "decline" | null>(null);
  const [each, setEach] = useState(false);
  const [login, setLogin] = useState<AcceptedLogin | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const undecided = r.stage === "needs-review" || r.stage === "needs-info";
  const open = undecided || r.stage === "waitlisted";
  const duplicate = r.pills.some((p) => p.label === "Possible duplicate");
  const risk = !!(r.behaviours || r.risk);
  const matching = r.stage === "ready" || (r.stage === "matched" && r.offer?.status !== "accepted");
  const next = undecided ? nextAction(r) : null;
  const run = async (type: string) => {
    setBusy(true);
    await act({ type, id: r.id, owner: me });
    setBusy(false);
  };
  const checkIsWaiting = risk && !r.clinicalCheck;
  const decide = (
    <Panel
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
        <Decide state={state} r={r} blocked={checkIsWaiting || duplicate} onAccepted={setLogin} />
      </div>
    </Panel>
  );
  const aside = (
    <>
      {r.documents.length > 0 && (
        <Panel title="Files">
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
      <Panel title="Activity">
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
    </>
  );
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
        open && (
          <>
            <Button
              variant="danger"
              className="border-border-strong"
              onClick={() => setDialog("decline")}
            >
              <CircleX className="size-4" aria-hidden="true" />
              Decline
            </Button>
            {undecided &&
              (r.stage === "needs-info" ? (
                <Button onClick={() => setDialog("answer")}>
                  <Answered className="size-4" aria-hidden="true" />
                  Record the answer
                </Button>
              ) : (
                <Button onClick={() => setDialog("info")}>
                  <CircleHelp className="size-4" aria-hidden="true" />
                  Ask for info
                </Button>
              ))}
            {r.services.length > 0 && (
              <Button onClick={() => setEach(true)}>
                <ListChecks className="size-4" aria-hidden="true" />
                {r.services.length > 1 ? "Decide each service" : "Waitlist"}
              </Button>
            )}
          </>
        )
      }
      aside={aside}
      onSaved={() => undefined}
    />
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-h2 font-bold text-ink-900">
              {r.first} {r.last}
            </h2>
            <FlowProgram program={r.program} />
            <Tag tone={stageTone[r.stage]}>
              {r.stage === "ready"
                ? "Needs a therapist"
                : r.stage === "matched" && r.offer?.status !== "accepted"
                  ? "With a therapist"
                  : stageLabel[r.stage]}
            </Tag>
          </div>
          <p className="mt-1 text-small text-ink-700">
            {[
              r.age ? `${r.age} yrs` : null,
              r.suburb,
              r.referrer.name && `from ${r.referrer.name}`,
              `by ${r.channel.toLowerCase()} ${dayShort(r.receivedD)} ${clock(r.receivedMin)}`,
              `owner ${r.owner ?? "none yet"}`,
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            · <span className="font-mono">{r.id}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!r.owner && (
            <Button loading={busy} onClick={() => void run("referral.assign")}>
              Assign to me
            </Button>
          )}
          {(next === "Chase GP" || next === "Chase insurer") && (
            <Button loading={busy} onClick={() => void run("referral.chase")}>
              {next}
            </Button>
          )}
          {r.liveId && (
            <Button variant="ghost" onClick={() => go({ view: "record" })}>
              Files and history
            </Button>
          )}
          {r.liveClientId && !open && (
            <ButtonLink href={`/care/${r.liveClientId}`}>Open patient record</ButtonLink>
          )}
        </div>
      </header>

      {r.stage === "declined" && r.told?.state === "waiting" && <TellThem referrals={[r]} />}
      <RequestOrigin state={state} r={r} />
      {open && duplicate && (
        <Panel title="Is this someone we already know?">
          <div className="@container">
            <Duplicates state={state} r={r} onOpen={(id) => go({ who: id })} />
          </div>
        </Panel>
      )}
      {open && risk && <Clinical state={state} r={r} canCheck={canCheck} />}

      {open ? (
        each ? (
          <div className="grid items-start gap-5 @3xl/person:grid-cols-[minmax(0,1fr)_260px]">
            {decide}
            <div className="space-y-5">{aside}</div>
          </div>
        ) : (
          form
        )
      ) : (
        <>
          {r.stage === "matched" && r.offer?.status === "accepted" && (
            <p className="flex items-center gap-2.5 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
              <Check className="size-4 flex-none" aria-hidden="true" />
              {therapistOf(state, r.offer.therapistId)?.name ?? "The therapist"} said yes.
            </p>
          )}
          {matching && <Match key={`${r.id}-${unmatched(r).length}`} state={state} r={r} />}
          <div className="grid items-start gap-5 @3xl/person:grid-cols-[minmax(0,1fr)_260px]">
            <div className="space-y-5">
              <Panel title="What was decided">
                <Decided state={state} r={r} />
              </Panel>
              <Panel
                title="Their details"
                aside={
                  <button
                    type="button"
                    aria-expanded={sent}
                    className="cursor-pointer text-small font-semibold text-accent"
                    onClick={() => setSent((x) => !x)}
                  >
                    {sent ? "Hide" : "See or correct"}
                  </button>
                }
              >
                <Facts r={r} />
              </Panel>
            </div>
            {!sent && <div className="space-y-5">{aside}</div>}
          </div>
          {sent && form}
        </>
      )}

      {dialog === "info" && <AskInfo r={r} onClose={() => setDialog(null)} />}
      {dialog === "answer" && <RecordAnswer r={r} onClose={() => setDialog(null)} />}
      {dialog === "decline" && <DeclineReferral r={r} onClose={() => setDialog(null)} />}
      {login && <LoginDetails login={login} onClose={() => setLogin(null)} />}
    </div>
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
      `${r.bookingContact.name || "Not given"} · ${r.bookingContact.phone || "no phone"}`,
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

function MoreMenu({ onEmail }: { onEmail: () => void }) {
  const [show, setShow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    const away = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)
      )
        setShow(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, [show]);
  const row =
    "flex min-h-10 w-full cursor-pointer items-center rounded-control px-3 text-left text-small text-ink-900 hover:bg-sunken hover:no-underline";
  return (
    <div className="relative" ref={box}>
      <Button aria-expanded={show} onClick={() => setShow((x) => !x)}>
        More
        <ChevronDown className="size-4" aria-hidden="true" />
      </Button>
      {show && (
        <div className="absolute top-full z-30 mt-1 w-72 rounded-card border border-border bg-surface p-1 shadow-overlay sm:right-0">
          <button
            type="button"
            className={row}
            onClick={() => {
              setShow(false);
              onEmail();
            }}
          >
            Paste an email or fax
          </button>
          <button
            type="button"
            className={row}
            onClick={() => {
              setShow(false);
              const link = `${window.location.origin}/refer`;
              void navigator.clipboard?.writeText(link);
              toast("Website form link copied", { detail: link });
            }}
          >
            Copy the website form link
          </button>
          <Link href="/care/referrals/messages" className={row}>
            Messages to referrers
          </Link>
          <div className="mt-1 border-t border-border px-3 py-2.5 text-caption leading-relaxed text-ink-500">
            Referrals reach us by the website form, referrals@medisense.com.au, 07 3000 4100, fax 07
            3000 4101 and My Aged Care.
          </div>
        </div>
      )}
    </div>
  );
}
