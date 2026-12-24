"use client";

import {
  Building2,
  ChevronDown,
  CircleCheck,
  CircleHelp,
  CircleX,
  Copy,
  Globe,
  Hourglass,
  Inbox,
  Link2,
  Mail,
  MailSearch,
  MessageSquareText,
  Phone,
  Plus,
  Printer,
  UserRoundSearch,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  emailsWaiting,
  nextAction,
  referralCounts,
  referralFlags,
  referralWait,
} from "@/lib/admin-flow/derive";
import { answersFrom } from "@/lib/admin-flow/email-reading";
import { ageFrom, isProgram, missingFrom } from "@/lib/admin-flow/referral-fields";
import { clock, dayShort } from "@/lib/admin-flow/time";
import {
  CHANNELS,
  PROGRAMS,
  type Channel,
  type FlowState,
  type IntakeEmail,
  type Referral,
  type Stage,
} from "@/lib/admin-flow/types";
import { AddEmail } from "./add-email";
import { PhoneCall } from "./phone-call";
import { TellThem, waitingToHear } from "./tell-them";
import { act, useQueryParam } from "./use-flow";
import { originLabel } from "./request-origin";
import {
  ChannelBadge,
  CheckPill,
  Chip,
  FlowHeader,
  FlowProgram,
  FlowScreen,
  Footnote,
  GroupRow,
  Initials,
  StageCard,
  td,
  th,
} from "./ui";

type StageFilter = "open" | "to-check" | Stage;

const groups: {
  stage: Stage;
  label: string;
  tone: "available" | "watch" | "healthy" | "neutral";
}[] = [
  { stage: "needs-review", label: "Needs review", tone: "available" },
  { stage: "needs-info", label: "Needs info · we are waiting on someone", tone: "watch" },
  { stage: "ready", label: "Ready to match", tone: "healthy" },
  { stage: "waitlisted", label: "Waitlisted", tone: "neutral" },
  { stage: "declined", label: "Declined this month", tone: "neutral" },
];

const shortChannel: Record<Channel, string> = {
  "Website form": "Website",
  "Phone call": "Phone",
  Email: "Email",
  Fax: "Fax",
  "My Aged Care": "My Aged Care",
  "From our team": "Our team",
};

const ORIGINS = ["referral", "family", "self"] as const;
type Origin = (typeof ORIGINS)[number];
const originOf = (r: Referral): Origin => r.request?.origin ?? "referral";

export function ReferralsInbox() {
  return <FlowScreen>{(state, actor) => <InboxView state={state} me={actor.name} />}</FlowScreen>;
}

function InboxView({ state, me }: { state: FlowState; me: string }) {
  const [picked, setStage] = useState<StageFilter | null>(null);
  // The Dashboard links here with a stage already chosen.
  const linked = useQueryParam("stage");
  const stage: StageFilter =
    picked ??
    (linked === "to-check" ? linked : groups.find((g) => g.stage === linked)?.stage) ??
    "open";
  const [adding, setAdding] = useState<"call" | "email" | null>(null);
  const [channel, setChannel] = useState<Channel | "all">("all");
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState("all");
  const [owner, setOwner] = useState("all");
  const [origin, setOrigin] = useState<Origin | "all">("all");
  const counts = referralCounts(state);
  const emails = (stage === "open" || stage === "to-check" ? emailsWaiting(state) : [])
    .filter((e) => channel === "all" || e.via === channel)
    .filter(
      () => program === "all" && owner === "all" && (origin === "all" || origin === "referral"),
    )
    .filter((e) => {
      const a = answersFrom(e.fields);
      return `${a.first} ${a.last} ${e.from.name} ${e.subject}`
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    });

  const inStage = (r: Referral) =>
    stage === "open" ? r.stage === "needs-review" || r.stage === "needs-info" : r.stage === stage;
  const stageRows = state.referrals.filter(inStage);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stageRows
      .filter((r) => channel === "all" || r.channel === channel)
      .filter((r) => program === "all" || r.program === program)
      .filter((r) => origin === "all" || originOf(r) === origin)
      .filter((r) => (owner === "all" ? true : owner === "none" ? !r.owner : r.owner === owner))
      .filter(
        (r) =>
          !q ||
          `${r.first} ${r.last}`.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.referrer.phone?.replace(/\s/g, "").includes(q.replace(/\s/g, "")),
      )
      .sort((a, b) => a.receivedD - b.receivedD || a.receivedMin - b.receivedMin);
  }, [stageRows, channel, program, owner, origin, query]);

  const owners = [...new Set(state.referrals.map((r) => r.owner).filter((o): o is string => !!o))];
  const last30 = [...state.referrals, ...state.pastReferrals].filter(
    (r) => r.receivedD >= -30,
  ).length;
  const shown = groups.filter((g) => rows.some((r) => r.stage === g.stage));

  return (
    <div className="space-y-5">
      <FlowHeader
        title="Referrals"
        sub="Every new referral lands here first, however it came in. It becomes a patient only after it is accepted."
        actions={
          <>
            <Button
              onClick={() => {
                const link = `${window.location.origin}/refer`;
                void navigator.clipboard?.writeText(link);
                toast("Website form link copied", { detail: link });
              }}
            >
              <Link2 className="size-4" aria-hidden="true" />
              Copy website form link
            </Button>
            <ButtonLink href="/care/referrals/messages">
              <MessageSquareText className="size-4" aria-hidden="true" />
              Messages
            </ButtonLink>
            <Button onClick={() => setAdding("call")}>
              <Phone className="size-4" aria-hidden="true" />
              Log a phone call
            </Button>
            <AddMenu onEmail={() => setAdding("email")} />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-card border border-border bg-surface px-5 py-3.5 text-small">
        <span className="label-caps text-ink-900">How referrals reach us</span>
        <Reach icon={Globe}>Website form</Reach>
        <Reach icon={Mail}>referrals@medisense.com.au</Reach>
        <Reach icon={Phone}>07 3000 4100</Reach>
        <Reach icon={Printer}>Fax 07 3000 4101</Reach>
        <Reach icon={Building2}>My Aged Care</Reach>
        <span className="ml-auto text-ink-500">Last 30 days: {last30} referrals</span>
      </div>

      <TellThem referrals={waitingToHear(state)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StageCard
          icon={MailSearch}
          label="To check"
          value={counts.toCheck}
          sub="read from email"
          tone="watch"
          active={stage === "to-check"}
          onClick={() => setStage(stage === "to-check" ? "open" : "to-check")}
        />
        <StageCard
          icon={Inbox}
          label="Needs review"
          value={counts.review}
          sub={`${counts.reviewNoOwner} with no owner`}
          tone="available"
          active={stage === "needs-review"}
          onClick={() => setStage(stage === "needs-review" ? "open" : "needs-review")}
        />
        <StageCard
          icon={CircleHelp}
          label="Needs info"
          value={counts.info}
          sub="waiting on GP, insurer"
          tone="watch"
          active={stage === "needs-info"}
          onClick={() => setStage(stage === "needs-info" ? "open" : "needs-info")}
        />
        <StageCard
          icon={UserRoundSearch}
          label="Ready to match"
          value={counts.ready}
          sub={`oldest waiting ${counts.readyOldestDays} days`}
          tone="healthy"
          active={stage === "ready"}
          onClick={() => setStage(stage === "ready" ? "open" : "ready")}
        />
        <StageCard
          icon={Hourglass}
          label="Waitlisted"
          value={counts.waitlisted}
          sub="no therapist in area"
          tone="neutral"
          active={stage === "waitlisted"}
          onClick={() => setStage(stage === "waitlisted" ? "open" : "waitlisted")}
        />
        <StageCard
          icon={CircleX}
          label="Declined · this month"
          value={counts.declined}
          sub="reason recorded"
          tone="neutral"
          active={stage === "declined"}
          onClick={() => setStage(stage === "declined" ? "open" : "declined")}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Search name or number"
          placeholder="Search name or number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-10 w-72"
        />
        <Chip active={channel === "all"} onClick={() => setChannel("all")} count={stageRows.length}>
          {stage === "open" ? "All open" : "All"}
        </Chip>
        {CHANNELS.map((c) => {
          const n = stageRows.filter((r) => r.channel === c).length;
          if (n === 0 && channel !== c) return null;
          return (
            <Chip key={c} active={channel === c} onClick={() => setChannel(c)} count={n}>
              {shortChannel[c]}
            </Chip>
          );
        })}
        <div className="ml-auto flex gap-2">
          <Select
            value={origin}
            onChange={(e) => setOrigin(ORIGINS.find((x) => x === e.target.value) ?? "all")}
            chip
            prefix="From"
          >
            <option value="all">Anywhere</option>
            {ORIGINS.map((o) => (
              <option key={o} value={o}>
                {originLabel[o]}
              </option>
            ))}
          </Select>
          <Select
            value={program}
            onChange={(e) => setProgram(e.target.value)}
            chip
            prefix="Program"
          >
            <option value="all">All</option>
            {PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select value={owner} onChange={(e) => setOwner(e.target.value)} chip prefix="Owner">
            <option value="all">Anyone</option>
            <option value="none">No owner</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-260 border-collapse text-small [&_td]:px-3 [&_th]:px-3">
          <thead>
            <tr>
              <th className={th}>Person referred</th>
              <th className={th}>Program</th>
              <th className={th}>Came in by</th>
              <th className={th}>Received</th>
              <th className={th}>Checks</th>
              <th className={th}>Owner</th>
              <th className={th}>
                <span className="sr-only">Next action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {emails.length > 0 && (
              <GroupRow
                label="To check · filled in from email, a person confirms it"
                count={emails.length}
                tone="watch"
                cols={7}
              />
            )}
            {emails.map((e) => (
              <EmailRow key={e.id} e={e} />
            ))}
            {shown.map((g) => {
              const list = rows.filter((r) => r.stage === g.stage);
              return [
                <GroupRow
                  key={g.stage}
                  label={g.label}
                  count={list.length}
                  tone={g.tone}
                  cols={7}
                />,
                ...list.map((r) => <Row key={r.id} r={r} me={me} />),
              ];
            })}
            {rows.length + emails.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-ink-500">
                  No referrals match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Footnote
        left={`Showing ${rows.length + emails.length} ${stage === "open" ? "open " : ""}referrals · sorted by oldest first within each group`}
        right="Rule: every referral needs an owner within 1 business day"
      />
      {adding === "call" && <PhoneCall state={state} onClose={() => setAdding(null)} />}
      {adding === "email" && <AddEmail onClose={() => setAdding(null)} />}
    </div>
  );
}

function Reach({ icon: Icon, children }: { icon: typeof Globe; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-ink-900">
      <Icon className="size-4 text-accent" aria-hidden="true" />
      {children}
    </span>
  );
}

function received(r: Referral) {
  const wait = referralWait(r);
  if (r.receivedD === 0)
    return { when: `Today ${clock(r.receivedMin)}`, note: r.waitNote ?? "New" };
  const note =
    r.waitNote ??
    (!r.owner
      ? `${wait} business day${wait === 1 ? "" : "s"} · no owner`
      : `${wait} day${wait === 1 ? "" : "s"}${wait === 1 ? ` · ${clock(r.receivedMin)}` : ""}`);
  return { when: dayShort(r.receivedD), note };
}

/** An email nobody has checked yet: not a referral until someone confirms it. */
function EmailRow({ e }: { e: IntakeEmail }) {
  const a = answersFrom(e.fields);
  const missing = missingFrom(a, e.via).length;
  const name = [a.first, a.last].filter(Boolean).join(" ");
  const href = `/care/referrals/email?id=${encodeURIComponent(e.id)}`;
  return (
    <tr className="border-t border-border hover:bg-sunken/50">
      <td className={td}>
        <Link href={href} className="block text-body font-semibold text-ink-900">
          {name || "Name not found"}
        </Link>
        <span className="text-ink-500">
          {[ageFrom(a.dob), a.suburb].filter((x) => x !== null && x !== "").join(" · ") ||
            e.subject}
        </span>
      </td>
      <td className={td}>
        {isProgram(a.program) ? (
          <FlowProgram program={a.program} />
        ) : (
          <span className="text-ink-500">Not found</span>
        )}
      </td>
      <td className={td}>
        <span className="flex items-start gap-3">
          <ChannelBadge channel={e.via} />
          <span>
            <span className="block font-semibold text-ink-900">{e.via}</span>
            <span className="text-ink-500">{e.from.name || e.from.email}</span>
          </span>
        </span>
      </td>
      <td className={td}>
        <span className="block font-semibold text-ink-900">
          {e.receivedD === 0 ? "Today" : dayShort(e.receivedD)} {clock(e.receivedMin)}
        </span>
        <span className="text-ink-500">Not checked yet</span>
      </td>
      <td className={td}>
        <CheckPill
          pill={
            missing
              ? { label: `${missing} missing`, tone: "over" }
              : { label: "Nothing missing", tone: "healthy" }
          }
        />
      </td>
      <td className={cn(td, "text-ink-500")}>Whoever checks it</td>
      <td className={cn(td, "sticky right-0 bg-surface pl-3 text-right")}>
        <ButtonLink variant="primary" href={href}>
          Check
        </ButtonLink>
      </td>
    </tr>
  );
}

function Row({ r, me }: { r: Referral; me: string }) {
  const [busy, setBusy] = useState(false);
  const { when, note } = received(r);
  const flags = referralFlags(r);
  const late = flags.includes("No owner") || flags.includes("Waiting too long");
  const action = r.stage === "needs-review" || r.stage === "needs-info" ? nextAction(r) : null;
  const run = async (type: string) => {
    setBusy(true);
    await act({ type, id: r.id, owner: me });
    setBusy(false);
  };
  const [cameHow, ...rest] = r.cameBy.split(" · ");
  return (
    <tr className="border-t border-border hover:bg-sunken/50">
      <td className={td}>
        <Link
          href={`/care/referrals/${r.id}`}
          className="block text-body font-semibold text-ink-900"
        >
          {r.first} {r.last}
        </Link>
        <span className="text-ink-500">
          {r.age} · {r.suburb}
        </span>
      </td>
      <td className={td}>
        <FlowProgram program={r.program} />
      </td>
      <td className={td}>
        <span className="flex items-start gap-3">
          <ChannelBadge channel={r.channel} />
          <span>
            <span className="block font-semibold text-ink-900">
              {r.request ? originLabel[r.request.origin] : r.channel}
            </span>
            <span className="text-ink-500">
              {r.request ? `Sent by ${r.request.by}` : [cameHow, ...rest].join(" · ")}
            </span>
          </span>
        </span>
      </td>
      <td className={td}>
        <span className="block font-semibold text-ink-900">{when}</span>
        <span className={cn(late && !r.owner ? "font-semibold text-over" : "text-ink-500")}>
          {note}
        </span>
      </td>
      <td className={td}>
        <span className="flex flex-col items-start gap-1.5">
          {r.pills.map((p) => (
            <CheckPill
              key={p.label}
              pill={p}
              icon={
                p.tone === "healthy"
                  ? CircleCheck
                  : p.tone === "over"
                    ? p.label.includes("duplicate")
                      ? Copy
                      : X
                    : undefined
              }
            />
          ))}
        </span>
      </td>
      <td className={td}>
        {r.owner ? (
          <span className="flex items-center gap-2 font-medium text-ink-900">
            <Initials name={r.owner} />
            {r.owner}
          </span>
        ) : (
          <span className="flex items-center gap-2 font-semibold text-over">
            <span className="inline-flex size-8 items-center justify-center rounded-full border border-dashed border-over">
              ?
            </span>
            No owner
          </span>
        )}
      </td>
      <td className={cn(td, "sticky right-0 bg-surface pl-3 text-right")}>
        {action === "Assign to me" && (
          <Button variant="primary" loading={busy} onClick={() => void run("referral.assign")}>
            Assign to me
          </Button>
        )}
        {action === "Check duplicate" && (
          <ButtonLink href={`/care/referrals/${r.id}/duplicate`}>Check duplicate</ButtonLink>
        )}
        {(action === "Chase GP" || action === "Chase insurer") && (
          <Button loading={busy} onClick={() => void run("referral.chase")}>
            {action}
          </Button>
        )}
        {action === "Review" && (
          <ButtonLink variant="primary" href={`/care/referrals/${r.id}`}>
            Review
          </ButtonLink>
        )}
        {r.stage === "ready" && (
          <ButtonLink variant="primary" href={`/care/referrals/${r.id}/match`}>
            Match
          </ButtonLink>
        )}
        {(r.stage === "waitlisted" || r.stage === "declined" || r.stage === "matched") && (
          <ButtonLink href={`/care/referrals/${r.id}`}>Open</ButtonLink>
        )}
      </td>
    </tr>
  );
}

function AddMenu({ onEmail }: { onEmail: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <div className="flex">
        <ButtonLink variant="primary" href="/care/referrals/new" className="rounded-r-none">
          <Plus className="size-4" aria-hidden="true" />
          Add referral
        </ButtonLink>
        <Button
          variant="primary"
          size="icon"
          aria-label="Choose how it came in"
          aria-expanded={open}
          className="rounded-l-none border-l border-l-on-accent/30"
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {open && (
        <ul className="absolute right-0 z-30 mt-1 w-56 rounded-card border border-border bg-surface p-1 shadow-overlay">
          <li>
            <button
              type="button"
              className="block w-full cursor-pointer rounded-control px-3 py-2 text-left text-small text-ink-900 hover:bg-sunken"
              onClick={() => {
                setOpen(false);
                onEmail();
              }}
            >
              Paste an email or fax
            </button>
          </li>
          {CHANNELS.filter((c) => c !== "Website form").map((c) => (
            <li key={c}>
              <Link
                href={`/care/referrals/new?channel=${encodeURIComponent(c)}`}
                className="block rounded-control px-3 py-2 text-small text-ink-900 hover:bg-sunken hover:no-underline"
                onClick={() => setOpen(false)}
              >
                {c}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
