"use client";

import {
  ArrowRight,
  Bone,
  CalendarCheck,
  Contact,
  Eye,
  FileInput,
  Hand,
  HeartPulse,
  ListChecks,
  MessageSquare,
  MessagesSquare,
  Pencil,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { shortDate, timeOfDay, todayInput } from "@/lib/live/time";
import type { PlanFullDto, PlanRow, PlanSessionRow } from "@/lib/live/tplan";
import type { AppointmentDto, ClientDetailDto, MessageDto, NeedDto } from "@/lib/live/types";
import { Chip } from "../../unified/bits";
import { visitHref } from "../care-parts";
import { goalCounts, shortDay, weekDay } from "../therapy-bits";
import { Box, Facts, consentRows, firstName, isMine, settingOf, shortTherapy } from "./shared";

const HELD = ["Completed", "Partially Completed"];

function TherapyGlyph({ discipline }: { discipline: string }) {
  if (/occupational/i.test(discipline)) return <Hand className="size-5" />;
  if (/physio/i.test(discipline)) return <Bone className="size-5" />;
  if (/speech/i.test(discipline)) return <MessageSquare className="size-5" />;
  return <HeartPulse className="size-5" />;
}

type Step = { label: string; fill: number; late?: boolean };

function Bar({ steps }: { steps: Step[] }) {
  const at = steps.findIndex((s) => s.fill < 100 || s.late);
  return (
    <ol aria-label="Where this therapy is" className="mt-4 grid grid-cols-5 gap-2">
      {steps.map((s, i) => (
        <li key={s.label} aria-current={i === at ? "step" : undefined} className="min-w-0">
          <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-track">
            <span
              className={cn(
                "block h-full rounded-full",
                s.late ? "bg-watch-dot" : "bg-accent-fill",
              )}
              style={{ width: `${s.fill}%` }}
            />
          </span>
          <span
            className={cn(
              "mt-1.5 block truncate text-caption",
              s.late ? "font-bold text-watch" : "text-ink-500",
            )}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Tile({ label, value, over }: { label: string; value: string; over?: boolean }) {
  return (
    <div className={cn("rounded-control px-3.5 py-2.5", over ? "bg-over-bg" : "bg-sunken")}>
      <dt className={cn("label-caps", over ? "text-over" : "text-ink-500")}>{label}</dt>
      <dd className={cn("mt-0.5 text-small", over ? "text-over" : "text-ink-900")}>{value}</dd>
    </div>
  );
}

function CardHead({
  discipline,
  title,
  sub,
  right,
}: {
  discipline: string;
  title: string;
  sub: string;
  right: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-10 flex-none items-center justify-center rounded-control bg-accent-tint text-accent"
      >
        <TherapyGlyph discipline={discipline} />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <h3 className="text-section font-bold text-ink-900">{title}</h3>
        <p className="text-small text-ink-500">{sub}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{right}</div>
    </header>
  );
}

function TherapyCard({
  p,
  need,
  mine,
  plan,
  assessment,
  visits,
  now,
  waitingOn,
  openTherapy,
}: {
  p: ClientDetailDto;
  need: NeedDto;
  mine: boolean;
  plan: PlanRow | undefined;
  assessment: AssessRow | undefined;
  visits: AppointmentDto[];
  now: number;
  waitingOn: string;
  openTherapy: () => void;
}) {
  const full = useResource<{ plan: PlanFullDto }>(
    mine && plan?.id ? `/api/care/plans/${plan.id}` : null,
    (e) => e.type === "care",
  );
  const rows = useResource<{ sessions: PlanSessionRow[] }>(
    mine && plan?.id ? `/api/care/plans/${plan.id}/sessions` : null,
    (e) => e.type === "care",
  );
  const box = cn(
    "rounded-card bg-surface p-5",
    mine ? "border-2 border-accent-fill" : "border border-border",
  );

  if (need.status !== "assigned")
    return (
      <article className={box}>
        <CardHead
          discipline={need.discipline}
          title={`${need.support} · referral waiting`}
          sub={waitingOn}
          right={<Chip>Admin</Chip>}
        />
      </article>
    );

  const theirs = visits.filter((v) => v.discipline === need.discipline);
  const sessions = rows.data?.sessions ?? [];
  const held = sessions.length
    ? sessions.filter((s) => HELD.includes(s.attendance)).length
    : theirs.filter((v) => v.status === "completed").length;
  const planned = plan?.planned || sessions.length;
  const signed = Boolean(assessment?.signedAt);
  const assessOnly = !plan && Boolean(assessment);
  const next = theirs.find((v) => v.status === "booked" && new Date(v.end).getTime() >= now);
  const overdue = Boolean(plan?.reviewOverdue);
  const who = [
    mine ? `${need.therapistName} (you)` : need.therapistName,
    need.location === "Home" ? "Home visit" : need.location,
  ];

  const right = mine ? (
    <>
      <Chip tone="healthy">
        <Pencil className="size-3" aria-hidden="true" /> Yours
      </Chip>
      <Button variant="primary" onClick={openTherapy}>
        Open {shortTherapy(need.discipline) === "OT" ? "OT " : ""}care
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </>
  ) : (
    <>
      {assessment && !signed && <Chip tone="watch">Report to sign</Chip>}
      <Chip>
        <Eye className="size-3" aria-hidden="true" /> View only
      </Chip>
      {!assessOnly && (
        <Button variant="secondary" onClick={openTherapy}>
          Open
        </Button>
      )}
    </>
  );

  if (assessOnly && !mine)
    return (
      <article className={box}>
        <CardHead
          discipline={need.discipline}
          title={`${need.support} · assessment only`}
          sub={[...who, assessment?.signedAt ? `assessed ${weekDay(assessment.signedAt)}` : ""]
            .filter(Boolean)
            .join(" · ")}
          right={right}
        />
      </article>
    );

  const steps: Step[] = [
    {
      label: mine ? `Assessment${signed ? " · signed" : ""}` : "Assessment",
      fill: signed ? 100 : assessment ? 40 : 0,
    },
    {
      label: mine && plan ? `Plan · v${plan.version} ${plan.state.toLowerCase()}` : "Plan",
      fill: plan ? (plan.state === "Draft" ? 40 : 100) : 0,
    },
    {
      label: mine && planned ? `Sessions · ${held} of ${planned}` : "Sessions",
      fill: planned ? Math.min(100, Math.round((held / planned) * 100)) : 0,
    },
    { label: overdue ? "Review · overdue" : "Review", fill: overdue ? 100 : 0, late: overdue },
    { label: "Discharge", fill: p.discharged ? 100 : 0 },
  ];
  // The sessions bar is under way, not the next step, once a review is overdue.
  if (overdue && steps[2]) steps[2].fill = 100;

  const goals = full.data ? goalCounts(full.data.plan.goals, sessions, planned) : null;

  return (
    <article className={box}>
      <CardHead
        discipline={need.discipline}
        title={need.support}
        sub={[
          ...who,
          need.frequency.toLowerCase(),
          mine && plan ? `plan ${plan.ref} v${plan.version}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        right={right}
      />
      <Bar steps={steps} />
      {mine && (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            label="Goals"
            value={
              !plan
                ? "No plan yet"
                : `${goals?.met ?? plan.achieved} of ${goals?.total ?? plan.goals} met${goals?.slow ? ` · ${goals.slow} slow` : ""}`
            }
          />
          <Tile label="Sessions" value={planned ? `${held} of ${planned} held` : `${held} held`} />
          <Tile
            label="Next visit"
            value={
              next
                ? `${shortDate(next.start)} · ${timeOfDay(next.start)} · ${settingOf(next, p)}`
                : "None booked"
            }
          />
          <Tile
            label="Plan review"
            over={overdue}
            value={
              !plan?.reviewDate
                ? "Not set"
                : overdue
                  ? `Overdue · was ${shortDay(plan.reviewDate)}`
                  : shortDay(plan.reviewDate)
            }
          />
        </dl>
      )}
    </article>
  );
}

/** The plan being followed, ahead of earlier and finished versions. */
function currentPlan(plans: PlanRow[], needId: string) {
  const mine = plans.filter((x) => x.needId === needId);
  return (
    mine.find((x) => ["Active", "Under Review", "Paused"].includes(x.state)) ??
    mine.find((x) => x.state === "Draft") ??
    mine[0]
  );
}

/** A signed assessment stands until the next one is signed. */
function currentAssessment(rows: AssessRow[], needId: string) {
  const mine = rows.filter((a) => a.needId === needId && a.status !== "Cancelled");
  return mine.find((a) => a.signedAt) ?? mine[0];
}

type Item = {
  key: string;
  mark: string;
  tone: "over" | "watch" | "neutral";
  title: string;
  sub: string;
  action: ReactNode;
};

/** The therapist's overview: each therapy, only their own work, and who and when. */
export function TherapistOverview({
  p,
  summary,
  me,
  plans,
  assessments,
  visits,
  now,
  conversationId,
  unread,
  openTab,
  openTherapy,
  onBookReview,
  onReviewRequest,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto | undefined;
  me: string | undefined;
  plans: PlanRow[];
  assessments: AssessRow[];
  visits: AppointmentDto[];
  now: number;
  conversationId: string | null;
  unread: number;
  openTab: (t: "visits") => void;
  openTherapy: (needId: string) => void;
  onBookReview: () => void;
  onReviewRequest: (appointmentId: string, start: string) => void;
}) {
  const messages = useResource<{ messages: MessageDto[] }>(
    conversationId ? `/api/conversations/${conversationId}/messages` : null,
    (e) => e.type === "message",
  );
  const base = "/therapist" as const;
  const myNeeds = p.needs.filter((n) => isMine(n.therapistName, me));
  const ordered = [...p.needs].sort(
    (a, b) =>
      Number(isMine(b.therapistName, me)) - Number(isMine(a.therapistName, me)) ||
      Number(b.status === "assigned") - Number(a.status === "assigned"),
  );
  const myVisits = visits.filter((v) => v.therapistName === me);
  const next = myVisits.find((v) => v.status === "booked" && new Date(v.end).getTime() >= now);
  const nextRequest = summary?.changeRequests.find((r) => r.appointmentId === next?.id);
  const toClose = myVisits.filter((v) => v.status === "booked" && new Date(v.end).getTime() < now);
  const noNote = myVisits.filter(
    (v) => v.status === "completed" && (!v.note || v.note.status === "Draft"),
  );
  const myPlans = plans.filter((x) => myNeeds.some((n) => n.id === x.needId));
  const waitingOn = (n: NeedDto) => {
    const referral = summary?.referrals.at(-1);
    if (n.status === "needs-therapist") return "Admin is matching a therapist";
    if (p.intakePending.length)
      return `Admin is completing intake: ${p.intakePending.length} to do`;
    return referral
      ? `Admin · referral ${referral.reference} is ${referral.status.toLowerCase()}`
      : "Waiting with admin";
  };

  const items: Item[] = [
    ...myPlans
      .filter((x) => x.reviewOverdue)
      .map((x) => ({
        key: `review-${x.ref}`,
        mark: "!",
        tone: "over" as const,
        title: "Plan review overdue",
        sub: `was due ${weekDay(x.reviewDate)} · ${x.ref}`,
        action: (
          <Button variant="primary" onClick={onBookReview}>
            Book review
          </Button>
        ),
      })),
    ...(summary?.changeRequests ?? []).map((r) => ({
      key: `change-${r.appointmentId}`,
      mark: "1",
      tone: "watch" as const,
      title: "Change request",
      sub: `${r.by} · ${weekDay(r.start)}, ${timeOfDay(r.start)} · ${r.reason}`,
      action: (
        <Button variant="secondary" onClick={() => onReviewRequest(r.appointmentId, r.start)}>
          Review
        </Button>
      ),
    })),
    ...(summary?.tasks ?? []).map((t) => {
      const today = t.dueAt ? todayInput(new Date(t.dueAt)) === todayInput() : false;
      return {
        key: t.id,
        mark: "1",
        tone: t.overdue ? ("over" as const) : today ? ("watch" as const) : ("neutral" as const),
        title: `Task · ${t.title}`,
        sub: !t.dueAt
          ? "no due date"
          : t.overdue
            ? `overdue · was due ${weekDay(t.dueAt)}`
            : today
              ? "today"
              : `due ${weekDay(t.dueAt)}`,
        action: (
          <ButtonLink href={`${base}/tasks/${t.id}`} variant="secondary">
            Open
          </ButtonLink>
        ),
      };
    }),
    ...assessments
      .filter((a) => a.status === "Pending Signature" && !a.signedAt && a.clinician === me)
      .map((a) => ({
        key: a.id,
        mark: "1",
        tone: "watch" as const,
        title: "Assessment report to sign",
        sub: a.ref,
        action: (
          <ButtonLink href={`${base}/assessments/${a.id}`} variant="secondary">
            Open
          </ButtonLink>
        ),
      })),
    ...(toClose.length
      ? [
          {
            key: "close",
            mark: String(toClose.length),
            tone: "watch" as const,
            title: "Visits to close off",
            sub: "Mark attended, did not attend or cancelled",
            action: (
              <Button variant="secondary" onClick={() => openTab("visits")}>
                Close off
              </Button>
            ),
          },
        ]
      : []),
    ...(noNote.length
      ? [
          {
            key: "notes",
            mark: String(noNote.length),
            tone: "watch" as const,
            title: "Session notes to write",
            sub: `oldest ${weekDay(noNote[0]?.start)}`,
            action: (
              <ButtonLink href={`${base}/documentation`} variant="secondary">
                Write notes
              </ButtonLink>
            ),
          },
        ]
      : []),
    ...(p.funding === "NDIS" && myPlans.some((x) => x.reviewOverdue)
      ? [
          {
            key: "report",
            mark: "1",
            tone: "neutral" as const,
            title: "NDIS progress report",
            sub: "starts after the plan review",
            action: <Chip>Waiting</Chip>,
          },
        ]
      : []),
  ];

  const latest = messages.data?.messages.at(-1);
  const attendance = myVisits.length
    ? [
        { name: "Attended", value: myVisits.filter((v) => v.status === "completed").length },
        { name: "Did not attend", value: myVisits.filter((v) => v.status === "no-show").length },
        {
          name: "Booked ahead",
          value: myVisits.filter((v) => v.status === "booked" && new Date(v.end).getTime() >= now)
            .length,
        },
      ]
    : [];
  const myShort = shortTherapy(myNeeds[0]?.discipline ?? "");
  const team = p.needs.filter((n) => n.therapistName);
  const consent = consentRows(summary, [
    "general-care",
    "telehealth",
    "recording",
    "ai-scribe",
    "share-coordinator",
  ]);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="text-h2 font-bold text-ink-900">
          {p.needs.length === 1 ? "Therapy" : "Therapies"}{" "}
          <span className="text-small font-normal text-ink-500">
            {p.needs.length}
            {p.needs.length > 1 ? " · your therapy can be edited, the others are view only" : ""}
          </span>
        </h2>
        {ordered.length === 0 && (
          <p className="rounded-card border border-dashed border-border-strong bg-surface px-6 py-10 text-center text-small text-ink-500">
            No therapy yet. Admin adds it and matches a therapist.
          </p>
        )}
        {ordered.map((n) => (
          <TherapyCard
            key={n.id}
            p={p}
            need={n}
            mine={isMine(n.therapistName, me)}
            plan={currentPlan(plans, n.id)}
            assessment={currentAssessment(assessments, n.id)}
            visits={visits}
            now={now}
            waitingOn={waitingOn(n)}
            openTherapy={() => openTherapy(n.id)}
          />
        ))}

        <Box
          title={`Needs doing · your ${myShort ? `${myShort} ` : ""}work`}
          icon={<ListChecks className="size-4" aria-hidden="true" />}
          aside={
            <span className="text-caption text-ink-500">
              {items.length} item{items.length === 1 ? "" : "s"}
            </span>
          }
        >
          {items.length === 0 ? (
            <p className="text-small text-ink-500">Nothing is waiting on you.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((it) => (
                <li key={it.key} className="flex items-center gap-4 py-3">
                  <span
                    className={cn(
                      "flex size-9 flex-none items-center justify-center rounded-control text-small font-bold",
                      it.tone === "over"
                        ? "bg-over-bg text-over"
                        : it.tone === "watch"
                          ? "bg-watch-bg text-watch"
                          : "bg-sunken text-ink-700",
                    )}
                  >
                    {it.mark}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body text-ink-900">{it.title}</p>
                    <p className="text-small text-ink-500">{it.sub}</p>
                  </div>
                  {it.action}
                </li>
              ))}
            </ul>
          )}
        </Box>
      </div>

      <aside className="flex min-w-0 flex-col gap-3" aria-label="Patient summary">
        <section className="rounded-card bg-accent-fill p-5 text-on-accent">
          <h2 className="text-section font-bold">Next visit</h2>
          {next ? (
            <>
              <p className="mt-1 text-small">
                {shortDate(next.start)} · {timeOfDay(next.start)} · {shortTherapy(next.discipline)}
                {next.series ? ` session ${next.series.index} of ${next.series.total}` : ""}
              </p>
              <p className="text-small">
                {settingOf(next, p)}
                {nextRequest ? " · change requested" : ""}
              </p>
              <ButtonLink href={visitHref(base, next.id)} variant="secondary" className="mt-3">
                Open visit <ArrowRight className="size-4" aria-hidden="true" />
              </ButtonLink>
            </>
          ) : (
            <>
              <p className="mt-1 text-small">None booked yet. Admin books visits.</p>
              <Button variant="secondary" className="mt-3" onClick={onBookReview}>
                Ask admin to book
              </Button>
            </>
          )}
        </section>

        <Box
          title="Messages"
          icon={<MessagesSquare className="size-4" aria-hidden="true" />}
          aside={unread > 0 ? <Chip tone="over">{unread} unread</Chip> : undefined}
        >
          {latest ? (
            <p className="text-small">
              <b className="text-ink-900">{firstName(latest.senderName)}</b>
              <span className="text-ink-500">
                {" "}
                · {shortDate(latest.createdAt)} {timeOfDay(latest.createdAt)}
              </span>
              <span className="line-clamp-2 block text-ink-700">“{latest.body}”</span>
            </p>
          ) : (
            <p className="text-small text-ink-500">No messages yet.</p>
          )}
          <Link
            href={conversationId ? `/messages?c=${conversationId}` : "/messages"}
            className="mt-3 inline-flex items-center gap-1 text-small font-bold text-accent hover:underline"
          >
            Open messages <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Box>

        <Box title="Care team" icon={<Users className="size-4" aria-hidden="true" />}>
          {team.length ? (
            <Facts
              rows={team.map((n) => ({
                name: n.discipline,
                value: isMine(n.therapistName, me) ? `${n.therapistName} (you)` : n.therapistName,
              }))}
            />
          ) : (
            <p className="text-small text-ink-500">No therapist matched yet.</p>
          )}
        </Box>

        <Box title="Contacts" icon={<Contact className="size-4" aria-hidden="true" />}>
          {summary?.contacts.length ? (
            <Facts
              rows={summary.contacts.slice(0, 4).map((c) => ({
                name: `${c.name} · ${(c.relationship || c.role).toLowerCase()}`,
                value:
                  c.state === "Expired" ? "Authority expired" : (c.responsibilities[0] ?? c.state),
                tone: c.state === "Expired" ? "over" : "healthy",
              }))}
            />
          ) : (
            <p className="text-small text-ink-500">No contacts on file.</p>
          )}
        </Box>

        <Box title="Consent" icon={<ShieldCheck className="size-4" aria-hidden="true" />}>
          {consent.length ? (
            <Facts rows={consent} />
          ) : (
            <p className="text-small text-ink-500">None recorded.</p>
          )}
        </Box>

        <Box
          title={`${myShort ? `${myShort} ` : ""}attendance`}
          icon={<CalendarCheck className="size-4" aria-hidden="true" />}
        >
          {attendance.length ? (
            <Facts rows={attendance} />
          ) : (
            <p className="flex items-center gap-2 text-small text-ink-500">
              <FileInput className="size-4" aria-hidden="true" /> No visits yet.
            </p>
          )}
        </Box>
      </aside>
    </div>
  );
}
