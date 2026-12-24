"use client";

import {
  ArrowLeft,
  Check,
  CalendarDays,
  ClipboardList,
  Clock,
  Home,
  Video,
  HeartPulse,
  Hourglass,
  Mail,
  MessageSquareQuote,
  MapPin,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Target,
  Undo2,
  UserRound,
  UsersRound,
  Wallet,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { AiChip } from "@/components/ai/provenance";
import {} from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { Avatar } from "@/components/ui/premium";
import { Select } from "@/components/ui/select";
import {} from "@/components/ui/sheet";
import { Sheet } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import {} from "@/components/ui/toast";
import { api, useResource, useSession } from "@/lib/live/client";
import { disciplines, type Discipline } from "@/lib/live/catalogue";
import { supportLine, type Gap } from "@/lib/live/referral";
import { ageLabel, relativeTime, shortDate, birthDate } from "@/lib/live/time";
import type { ReferralDetailDto } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import {} from "@/state/ai-switch";
import { ErrorNote, LiveBadge, Panel, Skeleton } from "./bits";
import { TextArea, Tick } from "./form-bits";
import { FirstVisitFlow } from "./first-visit-flow";
import { ReferralIntake } from "./intake/referral-intake";
import { ReferralStatusTag } from "./referral-queue";

const stages = [
  { label: "Received", statuses: ["Submitted"] },
  { label: "Intake review", statuses: ["Under Admin Review", "Needs Information"] },
  { label: "Clinical triage", statuses: ["Clinical Triage"] },
  { label: "Funding and consent", statuses: ["Funding Review"] },
  { label: "First visit", statuses: ["Accepted", "Closed"] },
];

type Invite = { mrn?: string; clientId?: string };

/** One referral's workspace: what was asked for, the checks, and the decision for its stage. */
export function ReferralDetail({
  id,
  inbox,
}: {
  id: string;
  /** Set when the Referrals inbox holds this referral: every decision is made there. */
  inbox?: string;
}) {
  const { data, error, loading, reload } = useResource<{ referral: ReferralDetailDto }>(
    `/api/care/referrals/${id}`,
    (event) =>
      event.type === "care" && (!event.payload.referralId || event.payload.referralId === id),
  );
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"waitlist" | "decline" | "withdraw" | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  // Arriving here from a notification or the work queue opens the intake modal straight away.
  const [intake, setIntake] = useState(!inbox);
  const ref = data?.referral;
  const tabs = [
    { id: "next", label: "Next step" },
    { id: "referral", label: "Referral as submitted" },
    {
      id: "documents",
      label: "Documents and requests",
      count:
        (ref?.documents.length ?? 0) + (ref?.infoRequests.filter((q) => !q.answeredAt).length ?? 0),
    },
    { id: "history", label: "History and audit" },
  ] as const;
  const [tab, setTab] = useTab(tabs);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      const result = await api<Invite>(`/api/care/referrals/${id}`, { body });
      if (result.clientId) setInvite(result);
      reload();
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "That didn't work. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  const r = data.referral;
  const d = r.data;
  const at = stages.findIndex((s) => s.statuses.includes(r.status));
  const open = !inbox && !["Accepted", "Declined", "Withdrawn", "Closed"].includes(r.status);
  const mine = session.user?.name === r.owner;
  const fv = r.firstVisit;
  const arranged = Boolean(
    fv?.welcome && fv.services.every((x) => x.request || x.status === "assigned"),
  );

  return (
    <>
      <PageHeader
        eyebrow={
          <ButtonLink href="/care/referrals" variant="ghost" size="sm">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Referrals and intake
          </ButtonLink>
        }
        title={r.name}
        description={
          <>
            <span className="font-mono">{r.reference}</span> · {ageLabel(r.dateOfBirth)} ·{" "}
            {r.suburb} · {r.funding} · sent {relativeTime(r.createdAt)} by {d.submitter.name} (
            {d.submitter.role.toLowerCase()})
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge />
            {inbox && (
              <ButtonLink size="sm" variant="primary" href={`/care/referrals/${inbox}`}>
                Open in Referrals
              </ButtonLink>
            )}
            <ReferralStatusTag status={r.status} />
            {open && !mine && (
              <Button size="sm" disabled={busy} onClick={() => act({ type: "take-ownership" })}>
                <UserRound className="size-3.5" aria-hidden="true" />
                {r.owner ? `Take over from ${r.owner.split(" ")[0]}` : "Take ownership"}
              </Button>
            )}
            {open && (
              <Button size="sm" variant="primary" onClick={() => setIntake(true)}>
                <ClipboardList className="size-3.5" aria-hidden="true" />
                Open intake
              </Button>
            )}
            {open && <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />}
            {open && r.status !== "Waitlisted" && (
              <Button size="sm" variant="secondary" onClick={() => setSheet("waitlist")}>
                <Hourglass className="size-3.5" aria-hidden="true" />
                Waitlist
              </Button>
            )}
            {open && (
              <>
                <Button
                  size="sm"
                  variant="danger-solid"
                  title="Medisense can't take this referral on"
                  onClick={() => setSheet("decline")}
                >
                  <XCircle className="size-3.5" aria-hidden="true" />
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="danger-solid"
                  title="The referrer or participant no longer wants the service"
                  onClick={() => setSheet("withdraw")}
                >
                  <Undo2 className="size-3.5" aria-hidden="true" />
                  Withdraw
                </Button>
              </>
            )}
          </div>
        }
      />

      {r.status !== "Declined" && r.status !== "Withdrawn" && r.status !== "Waitlisted" && (
        <ol
          aria-label="Referral stages"
          className="no-scrollbar mb-6 flex items-center overflow-x-auto rounded-card border border-border bg-surface px-5 py-4"
        >
          {stages.map((s, i) => {
            const done =
              i < at ||
              r.status === "Closed" ||
              (r.status === "Accepted" && (i < stages.length - 1 || arranged));
            const now = i === at && !done;
            return (
              <li
                key={s.label}
                aria-current={now ? "step" : undefined}
                className="flex min-w-max flex-1 items-center gap-2.5 last:flex-none"
              >
                <span
                  className={cn(
                    "flex size-6 flex-none items-center justify-center rounded-full text-caption font-semibold",
                    done
                      ? "bg-accent-fill text-on-accent"
                      : now
                        ? "border-2 border-accent-fill bg-surface text-accent"
                        : "border border-border-strong text-ink-500",
                  )}
                >
                  {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : i + 1}
                </span>
                <span className="flex flex-col leading-tight">
                  <span
                    className={cn(
                      "text-small",
                      now ? "font-semibold text-ink-900" : done ? "text-ink-900" : "text-ink-500",
                    )}
                  >
                    {s.label}
                  </span>
                  <span className="text-caption text-ink-500">
                    {done ? "Done" : now ? "In progress" : "Not started"}
                  </span>
                </span>
                {i < stages.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mx-4 h-px min-w-6 flex-1",
                      done ? "bg-accent-fill" : "bg-border",
                    )}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {actionError && (
        <p role="alert" className="mb-4 rounded-control bg-over-bg px-4 py-3 text-small text-over">
          {actionError}
        </p>
      )}

      <Tabs label="Referral" tabs={tabs} value={tab} onChange={setTab} />
      <TabPanel id="next" value={tab}>
        {inbox && r.status !== "Accepted" ? (
          <Panel title="Decided in Referrals">
            <p className="text-small text-ink-700">
              This is the referral as it was sent. Accept it, decline it or ask for more information
              in the Referrals inbox.
            </p>
          </Panel>
        ) : (
          <NextStep
            r={r}
            busy={busy}
            act={act}
            invite={invite}
            onChanged={reload}
            onOpenIntake={() => setIntake(true)}
          />
        )}
      </TabPanel>
      <TabPanel id="referral" value={tab}>
        <ReferralContent r={r} />
      </TabPanel>
      <TabPanel id="documents" value={tab}>
        <div className="grid gap-6 lg:grid-cols-2">
          <ReferralDocuments r={r} busy={busy} act={act} onChanged={reload} />
          {r.infoRequests.length > 0 && (
            <Panel title="Requests for information">
              <ol className="flex flex-col gap-4">
                {r.infoRequests.map((q) => (
                  <li key={q.id} className="text-small">
                    <p className="font-semibold">
                      {q.items.map((i) => i.label).join("; ") || "Question"}
                    </p>
                    {q.message && (
                      <p className="mt-1 whitespace-pre-line text-ink-700">{q.message}</p>
                    )}
                    <p className="mt-1 text-caption text-ink-500">
                      {q.requestedBy} · {relativeTime(q.at)}
                    </p>
                    {q.answeredAt ? (
                      <p className="mt-2 rounded-control bg-healthy-bg px-3 py-2 whitespace-pre-line">
                        {q.answer || "Answered with documents."}
                        <span className="mt-1 block text-caption text-ink-500">
                          Answered {relativeTime(q.answeredAt)}
                        </span>
                      </p>
                    ) : (
                      <Tag tone="monitor">Waiting for the submitter</Tag>
                    )}
                  </li>
                ))}
              </ol>
            </Panel>
          )}
        </div>
      </TabPanel>
      <TabPanel id="history" value={tab}>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Status history">
            <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
              {[...r.history].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`} className="relative text-small">
                  <i
                    aria-hidden="true"
                    className="absolute top-1.5 -left-5.5 size-2.5 rounded-full border-2 border-surface bg-accent-fill"
                  />
                  <span className="block font-semibold">{h.status}</span>
                  {h.note && <span className="block text-ink-700">{h.note}</span>}
                  <span className="text-caption text-ink-500">
                    {h.byName} · {relativeTime(h.at)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Audit trail">
            <ol className="flex flex-col gap-3">
              {r.activity.map((a) => (
                <li key={a.id} className="text-small">
                  <span className="block">{a.action}</span>
                  <span className="text-caption text-ink-500">
                    {a.actor} · {shortDate(a.at)}, {relativeTime(a.at)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </TabPanel>

      {intake && open && (
        <Sheet
          title="Referral intake"
          description="Check the details, make the clinical and funding decisions, and accept. Nothing is applied until you accept."
          size="lg"
          fluid
          onClose={() => {
            setIntake(false);
            reload();
          }}
        >
          <ReferralIntake id={id} onDone={reload} />
        </Sheet>
      )}

      {sheet && (
        <ReasonSheet
          kind={sheet}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={async (reason) => {
            if (await act({ type: sheet, reason })) setSheet(null);
          }}
        />
      )}
    </>
  );
}

type Act = (body: Record<string, unknown>) => Promise<boolean>;

function NextStep({
  r,
  busy,
  act,
  invite,
  onChanged,
  onOpenIntake,
}: {
  r: ReferralDetailDto;
  busy: boolean;
  act: Act;
  invite: Invite | null;
  onChanged: () => void;
  onOpenIntake: () => void;
}) {
  switch (r.status) {
    case "Submitted":
    case "Under Admin Review":
    case "Clinical Triage":
    case "Funding Review":
      return (
        <Panel title="Intake">
          <p className="mb-4 text-small text-ink-700">
            Checks, clinical review, funding and the decision to accept are all in the intake form.
            Nothing is applied until it is accepted there.
          </p>
          <Button variant="primary" onClick={onOpenIntake}>
            <ClipboardList className="size-4" aria-hidden="true" />
            Open intake
          </Button>
        </Panel>
      );
    case "Needs Information": {
      const open = r.infoRequests.find((q) => !q.answeredAt);
      return (
        <Panel title="Waiting for information">
          <p className="text-small text-ink-700">
            Asked {open ? relativeTime(open.at) : "earlier"}. The submitter answers through their
            private tracking link; the referral returns to this queue when they do.
          </p>
          {open && open.items.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1 text-small">
              {open.items.map((i) => (
                <li key={i.field}>· {i.label}</li>
              ))}
            </ul>
          )}
        </Panel>
      );
    }
    case "Waitlisted":
      return (
        <Panel title="On the waitlist">
          <p className="mb-4 text-small text-ink-700">
            {r.history.at(-1)?.note || "Waiting for capacity."} When a place opens, take it off the
            waitlist and it returns to the stage it left.
          </p>
          <Button variant="primary" disabled={busy} onClick={() => act({ type: "resume" })}>
            Take off the waitlist
          </Button>
        </Panel>
      );
    case "Accepted":
      if (r.firstVisit && r.clientId) {
        return (
          <FirstVisitFlow
            flow={r.firstVisit}
            mrn={invite?.mrn ?? r.mrn}
            clientId={r.clientId}
            busy={busy}
            onSend={() => void act({ type: "welcome" })}
            onChanged={onChanged}
            waitlisted={
              r.services.some((x) => x.decision !== "Accepted") ? (
                <Panel title="Services not started">
                  <ServiceOutcomes r={r} busy={busy} act={act} />
                </Panel>
              ) : undefined
            }
          />
        );
      }
      return (
        <Panel title="Accepted: ready for matching">
          {(invite?.mrn ?? r.mrn) && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-canvas px-4 py-3">
              <div>
                <p className="text-caption font-semibold tracking-wide text-ink-500 uppercase">
                  Medical record number
                </p>
                <p className="font-mono text-section font-semibold">{invite?.mrn ?? r.mrn}</p>
              </div>
              <p className="max-w-80 text-caption text-ink-700">
                Their sign-in is under Patient portal on the patient&apos;s record. The app is
                optional.
              </p>
            </div>
          )}
          <p className="mb-4 text-small text-ink-700">
            Each accepted support is now its own service request on the patient&apos;s record.
            Choose a therapist for each one by availability.
          </p>
          {r.services.length > 0 && <ServiceOutcomes r={r} busy={busy} act={act} />}
          {r.clientId && (
            <ButtonLink href={`/care/${r.clientId}`} variant="primary">
              Match therapists
            </ButtonLink>
          )}
        </Panel>
      );
    default:
      return (
        <Panel title={r.status}>
          <p className="text-small text-ink-700">
            {r.outcome
              ? `${r.outcome.reason}. ${r.outcome.byName}, ${shortDate(r.outcome.at)}.`
              : "No further action."}
          </p>
        </Panel>
      );
  }
}

/** Ask the submitter for what's missing; they answer on their private tracking link. */
export function RequestInfoSheet({
  r,
  busy,
  chosen,
  setChosen,
  onClose,
  onSend,
}: {
  r: ReferralDetailDto;
  busy: boolean;
  chosen: Gap[];
  setChosen: (update: (list: Gap[]) => Gap[]) => void;
  onClose: () => void;
  onSend: (message: string) => void;
}) {
  const [message, setMessage] = useState("");
  const options = [
    ...r.gapsList,
    ...chosen.filter((c) => !r.gapsList.some((g) => g.field === c.field)),
  ];
  return (
    <Sheet
      title="Request information"
      description={`${r.data.submitter.name} answers on their private tracking link. The referral waits in Needs information until they do.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="ml-auto"
            loading={busy}
            disabled={!chosen.length && !message.trim()}
            onClick={() => onSend(message)}
          >
            Send request{chosen.length ? ` · ${chosen.length}` : ""}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <p className="mb-2 label-caps">What to ask for</p>
          {options.length ? (
            <div className="flex flex-col gap-2">
              {options.map((g) => (
                <Tick
                  key={g.field}
                  checked={chosen.some((c) => c.field === g.field)}
                  onChange={(on) =>
                    setChosen((list) =>
                      on ? [...list, g] : list.filter((c) => c.field !== g.field),
                    )
                  }
                >
                  {g.label}
                  {g.field.startsWith("ai:") && (
                    <span className="ml-2 align-middle">
                      <AiChip>AI suggested</AiChip>
                    </span>
                  )}
                </Tick>
              ))}
            </div>
          ) : (
            <p className="text-small text-ink-500">
              Nothing is flagged as missing. Write what you need below.
            </p>
          )}
        </div>
        <TextArea
          label="Message"
          value={message}
          onChange={setMessage}
          rows={4}
          placeholder="Anything else you need, in plain words"
        />
      </div>
    </Sheet>
  );
}

/** One part of the referral: an icon tile, a title and its fields. */
function InfoCard({
  icon: Icon,
  title,
  wide = false,
  tone = "accent",
  children,
}: {
  icon: LucideIcon;
  title: string;
  wide?: boolean;
  tone?: keyof typeof tileTone;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-card border border-border bg-surface p-5",
        wide && "lg:col-span-2",
      )}
    >
      <header className="mb-4 flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 flex-none items-center justify-center rounded-control",
            tileTone[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
        <h3 className="text-section text-ink-900">{title}</h3>
      </header>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function Info({
  label,
  value,
  full = false,
  tone,
}: {
  label: string;
  value: ReactNode;
  full?: boolean;
  tone?: "over" | "healthy";
}) {
  if (value === "" || value === null || value === undefined) return null;
  return (
    <div className={cn("min-w-0", full && "sm:col-span-2")}>
      <dt className="label-caps text-ink-500">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-small break-words whitespace-pre-line",
          tone === "over"
            ? "font-semibold text-over"
            : tone === "healthy"
              ? "font-semibold text-healthy"
              : "text-ink-900",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** A phone and email pair, each on its own line with an icon. */
function ContactLines({ phone, email }: { phone?: string; email?: string }) {
  if (!phone && !email) return null;
  const chip =
    "inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-sunken px-3 py-1 text-caption font-semibold text-ink-900 hover:border-accent hover:text-accent";
  return (
    <span className="flex flex-wrap gap-2">
      {phone && (
        <a href={`tel:${phone.replace(/\s/g, "")}`} className={chip}>
          <Phone className="size-3.5 flex-none text-accent" aria-hidden="true" />
          {phone}
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} className={chip}>
          <Mail className="size-3.5 flex-none text-accent" aria-hidden="true" />
          <span className="truncate">{email}</span>
        </a>
      )}
    </span>
  );
}

/** A yes/no answer as a coloured tag: "Yes" is the one to notice. */
function YesNo({ value, details }: { value: string; details?: string }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <Tag tone={value === "Yes" ? "over" : value === "No" ? "healthy" : "watch"}>{value}</Tag>
      {details && <span className="text-small text-ink-700">{details}</span>}
    </span>
  );
}

const tileTone = {
  accent: "bg-accent-tint text-accent",
  available: "bg-available-bg text-available",
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
} as const;

const outlineChip =
  "rounded-tag border border-border-strong px-2 py-0.5 text-caption font-semibold text-ink-700";

/** The referral exactly as submitted. Intake decisions never change it. */
export function ReferralContent({ r }: { r: ReferralDetailDto }) {
  const d = r.data;
  const addr = (a: { street: string; suburb: string; state: string; postcode: string }) =>
    [a.street, a.suburb, a.state, a.postcode].filter(Boolean).join(", ");
  const person = (c: { name: string; email: string; phone: string }, role?: string) =>
    c.name || c.phone || c.email ? (
      <span className="flex items-start gap-3 rounded-control border border-border bg-sunken/60 p-3">
        <Avatar name={c.name || "?"} size={36} />
        <span className="flex min-w-0 flex-col gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink-900">{c.name || "No name given"}</span>
            {role && <Tag tone="available">{role}</Tag>}
          </span>
          <ContactLines phone={c.phone} email={c.email} />
        </span>
      </span>
    ) : (
      ""
    );
  const name = `${d.participant.firstName} ${d.participant.lastName}`.trim();
  const risky = d.clinical.knownRisk === "Yes" || d.clinical.behaviours === "Yes";
  const hasBooking = Boolean(d.booking.name || d.booking.phone || d.booking.email);
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center gap-5 rounded-card border border-border bg-surface p-5">
        <Avatar name={name} size={64} kind="patient" />
        <div className="min-w-0 flex-1">
          <p className="label-caps text-ink-500">Participant</p>
          <h3 className="type-display text-h2 text-ink-900">{name}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-700">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5 text-ink-500" aria-hidden="true" />
              {birthDate(d.participant.dateOfBirth)} · {ageLabel(d.participant.dateOfBirth)}
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="size-3.5 text-ink-500" aria-hidden="true" />
              {addr(d.participant.address)}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Tag tone="available">{d.funding.source}</Tag>
            {d.supports.map((x) => (
              <span key={x.support} className={outlineChip}>
                {x.support}
              </span>
            ))}
            <span className={outlineChip}>{d.location.type}</span>
          </div>
        </div>
        <div className="rounded-control bg-sunken px-4 py-3 text-small">
          <p className="label-caps text-ink-500">Submitted by</p>
          <p className="mt-1 font-semibold text-ink-900">{d.submitter.name}</p>
          <p className="text-caption text-ink-500">
            {d.submitter.role}
            {d.submitter.organisation ? ` · ${d.submitter.organisation}` : ""}
          </p>
          <p
            className={cn(
              "mt-2 flex items-center gap-1.5 text-caption font-semibold",
              d.submitter.authorityConfirmed ? "text-healthy" : "text-watch",
            )}
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {d.submitter.authorityConfirmed ? "Authority declared" : "Authority not declared"}
          </p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <InfoCard icon={UserRound} title="Participant" tone="available">
          <Info label="Full name" value={name} />
          <Info
            label="Date of birth"
            value={
              <span className="flex flex-wrap items-center gap-2">
                {birthDate(d.participant.dateOfBirth)}
                <span className={outlineChip}>{ageLabel(d.participant.dateOfBirth)}</span>
              </span>
            }
          />
          <Info label="Address" value={addr(d.participant.address)} full />
          <Info
            label="Contact"
            value={<ContactLines phone={d.participant.phone} email={d.participant.email} />}
            full
          />
        </InfoCard>

        <InfoCard icon={Send} title="Submitted by">
          <Info label="Name" value={d.submitter.name} />
          <Info label="Role" value={<Tag tone="available">{d.submitter.role}</Tag>} />
          <Info label="Organisation" value={d.submitter.organisation} />
          <Info
            label="Authority"
            value={
              <Tag tone={d.submitter.authorityConfirmed ? "healthy" : "over"}>
                {d.submitter.authorityConfirmed ? "Declared" : "Not declared"}
              </Tag>
            }
          />
          <Info
            label="Contact"
            value={<ContactLines phone={d.submitter.phone} email={d.submitter.email} />}
            full
          />
        </InfoCard>

        <InfoCard icon={Wallet} title="Funding" tone="healthy">
          <Info label="Source" value={<Tag tone="healthy">{d.funding.source}</Tag>} />
          {d.funding.source === "NDIS" ? (
            <>
              <Info
                label="NDIS number"
                value={
                  d.funding.ndisNumber ? (
                    <span className="rounded-tag bg-sunken px-2 py-0.5 font-mono text-small">
                      {d.funding.ndisNumber}
                    </span>
                  ) : (
                    ""
                  )
                }
              />
              <Info
                label="Plan type"
                value={
                  d.funding.planType ? (
                    <span className={outlineChip}>{d.funding.planType}</span>
                  ) : (
                    ""
                  )
                }
              />
              <Info
                label="Plan end date"
                value={d.funding.planEndDate ? shortDate(`${d.funding.planEndDate}T00:00:00Z`) : ""}
              />
              <Info
                label="Funding periods"
                value={
                  d.funding.fundingPeriods ? (
                    <span className={outlineChip}>{d.funding.fundingPeriods}</span>
                  ) : (
                    ""
                  )
                }
              />
              <Info label="Periods" value={periodsLine(d.funding.periods ?? [])} full />
              <Info
                label="Plan manager"
                value={[d.funding.planManagerCompany, d.funding.planManagerEmail]
                  .filter(Boolean)
                  .join(" · ")}
                full
              />
            </>
          ) : (
            <Info
              label="Details"
              value={
                d.funding.otherDetails ? (
                  <span className="block rounded-control bg-sunken px-3 py-2">
                    {d.funding.otherDetails}
                  </span>
                ) : (
                  ""
                )
              }
              full
            />
          )}
        </InfoCard>

        <InfoCard icon={MapPin} title="Service location" tone="watch">
          <Info
            label="Location"
            value={
              <Tag tone="available">
                {d.location.type === "Telehealth" ? (
                  <Video className="size-3" aria-hidden="true" />
                ) : (
                  <Home className="size-3" aria-hidden="true" />
                )}
                {d.location.type}
              </Tag>
            }
          />
          <Info
            label="Address"
            value={
              d.location.type === "Telehealth"
                ? ""
                : d.location.sameAsHome
                  ? "Same as current address"
                  : addr(d.location.address)
            }
          />
          <Info
            label="Location contact"
            value={person({
              name: d.location.contactName,
              phone: d.location.contactPhone,
              email: d.location.contactEmail,
            })}
            full
          />
          <Info label="Access notes" value={d.location.contactNotes} full />
        </InfoCard>

        <InfoCard icon={UsersRound} title="Contacts" wide tone="available">
          <Info label="Support coordinator" value={person(d.supportCoordinator)} />
          <Info label="Agreement signatory" value={person(d.signatory, d.signatory.role)} />
          <Info
            label="Booking contact"
            value={
              hasBooking ? (
                <span className="flex flex-col gap-2">
                  {person(d.booking, d.booking.role)}
                  <span className="flex flex-wrap gap-2">
                    <span className={outlineChip}>Prefers {d.booking.method.toLowerCase()}</span>
                    {d.booking.preferredTime && (
                      <span className={outlineChip}>
                        <Clock className="mr-1 inline size-3" aria-hidden="true" />
                        {d.booking.preferredTime}
                      </span>
                    )}
                  </span>
                </span>
              ) : (
                ""
              )
            }
          />
        </InfoCard>

        <InfoCard icon={ClipboardList} title="Supports requested" wide>
          <div className="grid gap-3 sm:col-span-2 md:grid-cols-2">
            {d.supports.map((x) => (
              <div key={x.support} className="rounded-control border border-border bg-sunken p-4">
                <p className="font-semibold text-ink-900">{x.support}</p>
                <span className="mt-2 flex flex-wrap gap-2">
                  {supportLine(x)
                    .split(" · ")
                    .slice(1)
                    .map((bit) => (
                      <Tag key={bit} tone="available">
                        {bit}
                      </Tag>
                    ))}
                </span>
                {x.details && <p className="mt-2 text-small text-ink-700">{x.details}</p>}
              </div>
            ))}
          </div>
        </InfoCard>

        <InfoCard
          icon={risky ? ShieldAlert : HeartPulse}
          title="Health and safety (as reported)"
          tone={risky ? "over" : "healthy"}
        >
          <Info
            label="Diagnosis"
            value={
              <span className="block rounded-control border-l-4 border-accent bg-sunken px-3 py-2 font-semibold">
                {d.clinical.diagnosis || "Not given"}
              </span>
            }
            full
          />
          <Info
            label="Behaviours of concern"
            value={<YesNo value={d.clinical.behaviours} details={d.clinical.behavioursDetails} />}
          />
          <Info
            label="Known risk"
            value={<YesNo value={d.clinical.knownRisk} details={d.clinical.riskDetails} />}
          />
          <Info
            label="Person present"
            value={
              d.clinical.personPresent ? (
                <YesNo value="Yes" details={d.clinical.personPresentDetails} />
              ) : (
                <Tag tone="healthy">Not required</Tag>
              )
            }
            full
          />
        </InfoCard>

        <InfoCard icon={Target} title="Goals and comments" tone="watch">
          <Info
            label="Goals"
            value={
              <span className="flex gap-3 rounded-control border border-watch/30 bg-watch-bg px-4 py-3">
                <Target className="mt-0.5 size-4 flex-none text-watch" aria-hidden="true" />
                <span>{d.goals || "Not given"}</span>
              </span>
            }
            full
          />
          <Info
            label="Comments"
            value={
              d.comments ? (
                <span className="flex gap-3 rounded-control border border-border bg-sunken px-4 py-3 italic">
                  <MessageSquareQuote
                    className="mt-0.5 size-4 flex-none text-ink-500"
                    aria-hidden="true"
                  />
                  <span>{d.comments}</span>
                </span>
              ) : (
                ""
              )
            }
            full
          />
        </InfoCard>
      </div>
    </div>
  );
}

const reasonCopy = {
  waitlist: { title: "Waitlist this referral", label: "Why is it waitlisted?", button: "Waitlist" },
  decline: {
    title: "Decline this referral",
    label: "Reason (shared with the submitter by phone)",
    button: "Decline",
  },
  withdraw: { title: "Withdraw this referral", label: "Why is it withdrawn?", button: "Withdraw" },
};

export function ReasonSheet({
  kind,
  busy,
  onClose,
  onSubmit,
}: {
  kind: "waitlist" | "decline" | "withdraw";
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const copy = reasonCopy[kind];
  return (
    <Sheet
      title={copy.title}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || !reason.trim()}
            onClick={() => onSubmit(reason)}
          >
            {copy.button}
          </Button>
        </div>
      }
    >
      <TextArea
        label={copy.label}
        required
        value={reason}
        onChange={setReason}
        rows={4}
        maxLength={1000}
      />
    </Sheet>
  );
}

/** "1 Jul 2026 to 30 Sep 2026; 1 Oct 2026 to 31 Dec 2026". */
function periodsLine(periods: { start: string; end: string }[]) {
  return periods
    .filter((p) => p.start || p.end)
    .map(
      (p) =>
        `${p.start ? shortDate(`${p.start}T00:00:00Z`) : "?"} to ${p.end ? shortDate(`${p.end}T00:00:00Z`) : "?"}`,
    )
    .join("; ");
}

const decisionTone = { Accepted: "healthy", Waitlisted: "watch", Declined: "over" } as const;

/** After acceptance: what happened to each requested service, and starting a waitlisted one. */
function ServiceOutcomes({ r, busy, act }: { r: ReferralDetailDto; busy: boolean; act: Act }) {
  const [who, setWho] = useState<Record<number, Discipline>>({});
  return (
    <ul className="mb-4 flex flex-col divide-y divide-border rounded-card border border-border">
      {r.services.map((x) => {
        const support = r.data.supports[x.index];
        const isOther = support?.support === "Other";
        return (
          <li key={x.index} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-small font-semibold">{x.support}</p>
              {x.reason && <p className="text-caption text-ink-500">{x.reason}</p>}
            </div>
            <Tag tone={decisionTone[x.decision]}>
              {x.decision === "Accepted" ? "Service request created" : x.decision}
            </Tag>
            {x.decision === "Waitlisted" && (
              <div className="flex items-center gap-2">
                {isOther && (
                  <Select
                    aria-label="Who delivers it"
                    value={who[x.index] ?? ""}
                    onChange={(e) =>
                      setWho((w) => ({ ...w, [x.index]: e.target.value as Discipline }))
                    }
                  >
                    <option value="">Who delivers it…</option>
                    {disciplines.map((dsc) => (
                      <option key={dsc}>{dsc}</option>
                    ))}
                  </Select>
                )}
                <Button
                  size="sm"
                  disabled={busy || (isOther && !who[x.index])}
                  onClick={() =>
                    act({ type: "start-service", index: x.index, discipline: who[x.index] })
                  }
                >
                  Start now
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const documentTone = {
  "Pending review": "monitor",
  Accepted: "healthy",
  Rejected: "over",
  Superseded: "neutral",
} as const;

/** Referral documents with their review state: accept, reject with a reason, or replace. */
export function ReferralDocuments({
  r,
  busy,
  act,
  onChanged,
}: {
  r: ReferralDetailDto;
  busy: boolean;
  act: Act;
  onChanged: () => void;
}) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const current = r.documents.filter((d) => d.status !== "Superseded");
  const earlier = r.documents.filter((d) => d.status === "Superseded");

  async function replace(id: string, file: File) {
    setUploading(id);
    setFail(null);
    try {
      const body = new FormData();
      body.append("files", file);
      body.append("kinds", "Other");
      body.append("answer", id);
      const res = await fetch(`/api/care/referrals/${r.id}/documents`, { method: "POST", body });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "The file couldn't be uploaded.");
      }
      onChanged();
    } catch (e) {
      setFail(e instanceof Error ? e.message : "The file couldn't be uploaded.");
    } finally {
      setUploading(null);
    }
  }

  return (
    <Panel title="Documents">
      {current.length === 0 ? (
        <p className="text-small text-ink-500">No documents attached.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {current.map((d) => (
            <li key={d.id} className="rounded-control border border-border p-3">
              <div className="flex flex-wrap items-start gap-3">
                <a
                  href={`/api/documents/${d.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 hover:no-underline"
                >
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {d.name}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {d.kind} · version {d.version ?? 1} · {Math.max(1, Math.round(d.size / 1024))}{" "}
                    KB · {d.uploadedBy}, {relativeTime(d.at)}
                  </span>
                </a>
                <Tag tone={documentTone[d.status ?? "Pending review"]}>
                  {d.status ?? "Pending review"}
                </Tag>
              </div>
              {d.review && (
                <p className="mt-2 text-caption text-ink-700">
                  {d.status} by {d.review.byName}, {relativeTime(d.review.at)}
                  {d.review.reason && `: ${d.review.reason}`}
                </p>
              )}
              {rejecting === d.id ? (
                <div className="mt-3 flex flex-col gap-2">
                  <TextArea
                    label="Why it's rejected"
                    required
                    rows={2}
                    value={reason}
                    onChange={setReason}
                    placeholder="For example, the plan pages are from the previous plan"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy || !reason.trim()}
                      onClick={async () => {
                        const ok = await act({
                          type: "document-review",
                          documentId: d.id,
                          decision: "Rejected",
                          reason,
                        });
                        if (ok) {
                          setRejecting(null);
                          setReason("");
                        }
                      }}
                    >
                      Reject document
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.status !== "Accepted" && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        act({
                          type: "document-review",
                          documentId: d.id,
                          decision: "Accepted",
                          reason: "",
                        })
                      }
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                      Accept
                    </Button>
                  )}
                  {d.status !== "Rejected" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setRejecting(d.id);
                        setReason("");
                      }}
                    >
                      Reject
                    </Button>
                  )}
                  <label
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-border-strong px-3 text-caption font-semibold hover:bg-canvas",
                      uploading === d.id && "pointer-events-none opacity-60",
                    )}
                  >
                    {uploading === d.id ? "Uploading…" : "Replace with new version"}
                    <input
                      type="file"
                      className="sr-only"
                      accept=".pdf,.jpg,.jpeg,.png,.docx"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void replace(d.id, file);
                      }}
                    />
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {fail && (
        <p role="alert" className="mt-3 text-small text-over">
          {fail}
        </p>
      )}
      {earlier.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-small font-semibold text-ink-700">
            Earlier versions ({earlier.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {earlier.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-caption text-ink-500">
                <a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer">
                  {d.name}
                </a>
                · version {d.version ?? 1} · replaced
                {d.review ? ` · was ${d.review.reason ? "rejected" : "reviewed"}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}
