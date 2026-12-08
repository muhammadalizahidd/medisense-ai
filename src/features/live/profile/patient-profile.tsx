"use client";

import {
  ClipboardList,
  FileText,
  HeartPulse,
  Phone,
  Plus,
  ShieldAlert,
  Target,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow, useResource, useSession } from "@/lib/live/client";
import { pendingSummary, type IntakeSettingsDto } from "@/lib/live/intake";
import type { EpisodeRow, ReportRow } from "@/lib/live/progress";
import { birthDate, relativeTime, shortDate } from "@/lib/live/time";
import type { ClientDetailDto } from "@/lib/live/types";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { EmptyNote, ErrorNote, Panel, Skeleton, Stars } from "../bits";
import { DischargeSheet } from "../care-sheets";
import { AppAccess, AssessmentsTab, DocumentList, NeedPanel } from "../client-detail";
import { ClinicalPanel } from "../clinical-panel";
import { useConversations } from "../conversations";
import { AddServiceSheet } from "../intake/add-service-sheet";
import { ClinicalReviewPanel } from "../intake/clinical-review-panel";
import { CompleteIntakeSheet } from "../intake/pending-intake";
import {
  ConsentTab,
  ContactsTab,
  ProfileTab,
  StatusControl,
  useParticipant,
} from "../participant-profile";
import { PatientBrief } from "../patient-brief";
import { PatientHistory } from "../patient-history";
import { PatientQuickActions, PlansTab, usePatientWork } from "../patient-actions";
import { BookVisitPanel } from "../quick-book";
import { ServiceLimits } from "../therapist-funding";
import { VisitList } from "../visit-list";
import {
  AssessButton,
  Cover,
  Figure,
  OPEN_ASSESSMENT,
  ProgressTab,
  StartAssessments,
  UpcomingRow,
  type Base,
} from "./care-parts";

/**
 * One patient, opened the same way from everywhere. Clinicians and office staff see the same
 * profile; what differs is the set of tabs. Funding, matching, contacts, consent and app access are
 * office work and only show there. `base` picks the shell (`/care` or `/therapist`) and the
 * links that stay inside it.
 */
export function PatientProfile({ clientId, base }: { clientId: string; base: Base }) {
  const office = base === "/care";
  const { user } = useSession();
  const canBook = canOpenPage(
    "/care/schedule",
    user?.role === "admin" ? pageAccessFor(user) : null,
  );
  const now = useNow() ?? 0;
  const router = useRouter();
  const embedded = useSyncExternalStore(
    () => () => undefined,
    () => office && window.self !== window.top,
    () => false,
  );
  const { data, error, loading, reload } = useResource<{ client: ClientDetailDto }>(
    office ? `/api/care/clients/${clientId}` : `/api/care/patients/${clientId}`,
    (event) =>
      event.type === "care" && (!event.payload.clientId || event.payload.clientId === clientId),
  );
  const progress = useResource<{ episodes: EpisodeRow[]; reports: ReportRow[] }>(
    "/api/care/progress",
    (e) => e.type === "care",
  );
  const chats = useConversations();
  const conversationId = chats.data?.conversations.find((c) => c.clientId === clientId)?.id ?? null;
  const participant = useParticipant(clientId, reload, office);
  const profile = participant.data?.profile;
  const work = usePatientWork(clientId);
  const me = user?.name;
  const [discharging, setDischarging] = useState(false);
  const [booking, setBooking] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [intaking, setIntaking] = useState(false);
  const intakeRules = useResource<IntakeSettingsDto>(intaking ? "/api/care/intake/settings" : null);

  const p = data?.client;
  const visits = p?.appointments ?? [];
  const toClose = visits.filter(
    (v) =>
      (v.status === "booked" && new Date(v.start).getTime() < now && !v.checkIn) ||
      (v.status === "completed" &&
        (!v.note || v.note.status === "Draft" || v.note.status === "Pending Signature")),
  );
  const assessments = work.assessments.get(clientId) ?? [];
  const plans = work.plans.get(clientId) ?? [];
  const episodes = (progress.data?.episodes ?? []).filter(
    (e) => p?.mrn && e.participantId === p.mrn,
  );
  const reports = (progress.data?.reports ?? []).filter((r) => p?.mrn && r.participantId === p.mrn);
  const waiting = p?.needs.filter((n) => n.status === "needs-therapist").length;
  const missing = profile?.completeness.missing.length;
  const contactAlerts = profile?.contacts.filter(
    (x) => x.state === "Unverified" || x.state === "Expired",
  ).length;
  const tabs = [
    { id: "overview", label: "Overview" },
    ...(office
      ? [
          {
            id: "services",
            label: "Services and matching",
            count: waiting || undefined,
            alert: true,
          },
        ]
      : []),
    { id: "visits", label: "Visits and notes", count: toClose.length || undefined, alert: true },
    { id: "assessments", label: "Assessments", count: assessments.length || undefined },
    { id: "plans", label: "Plan", count: plans.length || undefined },
    { id: "progress", label: "Progress and reports", count: reports.length || undefined },
    { id: "clinical", label: "Clinical record" },
    ...(office
      ? [
          { id: "profile", label: "Profile", count: missing || undefined, alert: true },
          { id: "contacts", label: "Contacts", count: contactAlerts || undefined, alert: true },
          { id: "consent", label: "Consent" },
        ]
      : []),
    { id: "details", label: office ? "Documents and app" : "Details", count: p?.documents.length },
    ...(office ? [{ id: "history", label: "History" }] : []),
  ];
  const [tab, setTab] = useTab(tabs);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !p) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-64" />
        <Skeleton className="h-12" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  // Inside a phone app the full profile is too much: a short summary and ways into Work instead.
  if (embedded) return <PatientBrief client={p} work={work} now={now} />;

  const upcoming = visits.filter(
    (v) => v.status === "booked" && new Date(v.start).getTime() >= now,
  );
  const past = visits
    .filter((v) => !(v.status === "booked" && new Date(v.start).getTime() >= now))
    .reverse();
  const lastSeen = past.find((v) => v.status === "completed") ?? null;
  const next = upcoming[0] ?? null;
  const ratings = visits.flatMap((v) => (v.feedback ? [v.feedback.rating] : []));
  const average = ratings.length ? ratings.reduce((s, r) => s + r, 0) / ratings.length : null;

  /* What's left to do for this patient, each with the one place it gets done. */
  const todo: {
    key: string;
    icon: typeof FileText;
    title: string;
    meta: string;
    tone: TagTone;
    tag: string;
    go: () => void;
    action: string;
  }[] = [
    ...toClose.map((v) => ({
      key: `v-${v.id}`,
      icon: FileText,
      title:
        v.status === "booked"
          ? `Close off the visit on ${shortDate(v.start)}`
          : `Finish the note for ${shortDate(v.start)}`,
      meta:
        v.status === "booked"
          ? "Mark it attended, did not attend or cancelled"
          : `${v.note?.status ?? "Not started"} · ${relativeTime(v.start)}`,
      tone: "watch" as TagTone,
      tag: v.status === "booked" ? "Visit" : "Note",
      action: "Open",
      go: () => setTab("visits"),
    })),
    ...assessments
      .filter((a) => OPEN_ASSESSMENT.includes(a.status))
      .map((a) => ({
        key: `a-${a.id}`,
        icon: ClipboardList,
        title: `${a.purpose || "Assessment"}: ${a.support}`,
        meta: `${a.status} · ${a.progress}% done`,
        tone: "available" as TagTone,
        tag: "Assessment",
        action: "Continue",
        go: () => router.push(`${base}/assessments/${a.id}`),
      })),
    ...plans
      .filter((pl) => pl.reviewOverdue)
      .map((pl) => ({
        key: `p-${pl.ref}`,
        icon: Target,
        title: `Review the plan for ${pl.support}`,
        meta: `Review was due ${shortDate(pl.reviewDate)}`,
        tone: "over" as TagTone,
        tag: "Plan",
        action: "Review",
        go: () => setTab("plans"),
      })),
  ];

  const openAssess = assessments.find((a) => OPEN_ASSESSMENT.includes(a.status));
  const startNeeds = p.needs.filter(
    (n) =>
      n.status === "assigned" &&
      (!me || n.therapistName === me) &&
      !assessments.some((x) => x.support === n.support),
  );

  return (
    <>
      <Cover
        p={p}
        base={base}
        now={now}
        next={next}
        lastSeen={lastSeen}
        conversationId={conversationId}
        onDischarge={() => setDischarging(true)}
        assess={
          !office && work.ready && (openAssess || startNeeds[0]) ? (
            <AssessButton clientId={p.id} open={openAssess} need={startNeeds[0]} />
          ) : null
        }
        extra={
          office ? (
            <>
              {p.intakePending.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIntaking(true)}
                  title={`Still to complete: ${pendingSummary(p.intakePending).toLowerCase()}`}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-tag bg-watch-bg px-2.5 text-caption font-semibold text-watch hover:underline"
                >
                  <span className="size-1.5 rounded-full bg-watch-dot" aria-hidden="true" />
                  Intake: {p.intakePending.length} to complete
                </button>
              )}
              <ButtonLink href={`/care/funding/${p.id}`} size="sm" variant="soft">
                Funding and agreements
              </ButtonLink>
              {profile && (
                <StatusControl profile={profile} busy={participant.busy} act={participant.act} />
              )}
            </>
          ) : null
        }
      />

      {p.discharged && (
        <p
          role="status"
          className="mb-6 rounded-card border border-border bg-canvas px-5 py-4 text-small"
        >
          <strong>Discharged</strong> {shortDate(p.discharged.at)} by {p.discharged.byName}:{" "}
          {p.discharged.reason}.
          {p.discharged.outcomes && (
            <span className="mt-1 block whitespace-pre-line text-ink-700">
              Outcomes: {p.discharged.outcomes}
              {p.discharged.handover ? `\nHandover: ${p.discharged.handover}` : ""}
            </span>
          )}
        </p>
      )}
      {p.precautions && (
        <p
          role="note"
          className="mb-6 flex gap-3 rounded-card border border-over bg-over-bg px-5 py-4 text-small"
        >
          <ShieldAlert className="mt-0.5 size-5 flex-none text-over" aria-hidden="true" />
          <span>
            <strong className="block font-bold text-over">Precaution</strong>
            <span className="whitespace-pre-line text-ink-900">{p.precautions}</span>
          </span>
        </p>
      )}
      {office && <ClinicalReviewPanel client={p} onChanged={reload} />}
      {office && (
        <PatientQuickActions clientId={p.id} work={work} onBook={() => setBooking(true)} />
      )}

      <Tabs label="Patient" tabs={tabs} value={tab} onChange={setTab} />

      <TabPanel id="overview" value={tab}>
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">
            <section
              aria-label="Needs doing"
              className="overflow-hidden rounded-card border border-border bg-surface"
            >
              <header className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-4">
                <h2 className="text-section font-semibold text-ink-900">Needs doing</h2>
                <span className="text-caption text-ink-500">
                  {todo.length ? `${todo.length} open` : "Nothing open"}
                </span>
              </header>
              {todo.length === 0 ? (
                <p className="px-5 py-8 text-center text-small text-ink-500">
                  Everything for {p.name.split(" ")[0]} is up to date.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {todo.map((t) => (
                    <li key={t.key} className="flex items-center gap-3 px-5 py-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-8 flex-none items-center justify-center rounded-control",
                          t.tone === "over"
                            ? "bg-over-bg text-over"
                            : t.tone === "watch"
                              ? "bg-watch-bg text-watch"
                              : "bg-accent-tint text-accent",
                        )}
                      >
                        <t.icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-small font-semibold text-ink-900">
                          {t.title}
                        </span>
                        <span className="block truncate text-caption text-ink-500">{t.meta}</span>
                      </span>
                      <Tag tone={t.tone}>{t.tag}</Tag>
                      <Button size="sm" onClick={t.go}>
                        {t.action}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Panel
              title="Coming up"
              action={
                upcoming.length > 3 ? (
                  <button
                    type="button"
                    onClick={() => setTab("visits")}
                    className="cursor-pointer text-small font-semibold text-accent"
                  >
                    All {upcoming.length} visits
                  </button>
                ) : undefined
              }
            >
              {upcoming.length === 0 ? (
                <p className="text-small text-ink-500">No upcoming visits booked.</p>
              ) : (
                <ul className="-my-1 flex flex-col divide-y divide-border">
                  {upcoming.slice(0, 3).map((v) => (
                    <UpcomingRow key={v.id} v={v} base={base} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <aside className="flex min-w-0 flex-col gap-6 xl:col-span-4" aria-label="At a glance">
            <section className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border">
              <Figure
                label="Attended"
                value={visits.filter((v) => v.status === "completed").length}
              />
              <Figure
                label="Did not attend"
                value={visits.filter((v) => v.status === "no-show").length}
                tone={visits.some((v) => v.status === "no-show") ? "over" : undefined}
              />
              <Figure
                label="Cancelled"
                value={
                  visits.filter((v) => v.status === "cancelled" || v.status === "late-cancelled")
                    .length
                }
              />
              <Figure
                label="Their rating"
                value={average ? average.toFixed(1) : "–"}
                caption={average ? <Stars value={average} /> : "Not rated yet"}
              />
            </section>

            <Panel title="Services">
              <ul className="flex flex-col gap-3">
                {p.needs.map((n) => (
                  <li key={n.id} className="flex items-start gap-3">
                    <span className="flex size-9 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
                      <HeartPulse className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-small font-semibold text-ink-900">{n.support}</p>
                      <p className="text-caption text-ink-500">
                        {n.frequency}, {n.location.toLowerCase()}
                        {n.therapistName ? ` with ${n.therapistName}` : ""}
                      </p>
                    </div>
                    <Tag tone={n.status === "assigned" ? "healthy" : "watch"}>
                      {n.status === "assigned" ? "Active" : n.status.replace("-", " ")}
                    </Tag>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel title="Contact">
              <dl className="flex flex-col gap-3 text-small">
                <div>
                  <dt className="text-caption text-ink-500">Phone</dt>
                  <dd className="font-semibold text-ink-900">{p.phone ?? "Not given"}</dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-500">Emergency contact</dt>
                  <dd className="flex items-center gap-2 font-semibold text-ink-900">
                    {p.emergencyContact ? (
                      <>
                        <Phone className="size-3.5 flex-none text-ink-500" aria-hidden="true" />
                        {p.emergencyContact.name} ({p.emergencyContact.relationship}),{" "}
                        {p.emergencyContact.phone}
                      </>
                    ) : (
                      "Not given yet"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-500">Patient app</dt>
                  <dd className="font-semibold text-ink-900">{p.account}</dd>
                </div>
              </dl>
            </Panel>
          </aside>
        </div>
      </TabPanel>

      {office && (
        <TabPanel id="services" value={tab}>
          {!p.discharged && canBook && (
            <div className="mb-4 flex justify-end">
              <Button size="sm" onClick={() => setAddingService(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Add a service
              </Button>
            </div>
          )}
          {p.needs.length === 0 && (
            <EmptyNote title="No services yet.">Add one to start matching a therapist.</EmptyNote>
          )}
          {p.needs.map((need) => (
            <NeedPanel
              key={need.id}
              clientId={p.id}
              need={need}
              assignments={p.assignments}
              onChange={reload}
              busy={participant.busy}
              act={participant.act}
            />
          ))}
        </TabPanel>
      )}

      <TabPanel id="visits" value={tab}>
        <div className="flex flex-col gap-6">
          <Panel
            title="Coming up"
            action={
              <span className="flex items-center gap-2">
                {visits.some((a) => a.cancellation?.chargeable) && (
                  <Tag tone="over">
                    {visits.filter((a) => a.cancellation?.chargeable).length} may be charged
                  </Tag>
                )}
                <Tag tone="available">{upcoming.length} booked</Tag>
              </span>
            }
          >
            <VisitList
              visits={upcoming}
              show="therapist"
              onChanged={reload}
              emptyText="No upcoming visits."
            />
          </Panel>
          <Panel
            title="Past visits and notes"
            action={<Tag tone="neutral">{past.length} past</Tag>}
          >
            <VisitList
              visits={past}
              show="therapist"
              onChanged={reload}
              emptyText="No past visits yet. Completed, missed and cancelled visits appear here with their notes."
            />
          </Panel>
        </div>
      </TabPanel>

      <TabPanel id="assessments" value={tab}>
        <div className="flex flex-col gap-4">
          {!office && work.ready && (
            <StartAssessments clientId={p.id} name={p.name} needs={startNeeds} />
          )}
          {work.error ? (
            <ErrorNote message={work.error} onRetry={work.reload} />
          ) : (
            <AssessmentsTab rows={work.ready ? assessments : null} base={`${base}/assessments`} />
          )}
        </div>
      </TabPanel>

      <TabPanel id="plans" value={tab}>
        {work.error ? (
          <ErrorNote message={work.error} onRetry={work.reload} />
        ) : (
          <PlansTab rows={work.ready ? plans : null} base={`${base}/plans`} />
        )}
      </TabPanel>

      <TabPanel id="progress" value={tab}>
        <ProgressTab
          base={base}
          episodes={episodes}
          reports={reports}
          loading={!progress.data}
          error={progress.error}
          onRetry={progress.reload}
        />
      </TabPanel>

      <TabPanel id="clinical" value={tab}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-4">
            <p className="text-small text-ink-700">
              History, conditions, medicines, risks, consent and the access log live in the full
              clinical record.
            </p>
            <ButtonLink href={`${base}/records/${p.id}`} size="sm">
              Open full clinical record
            </ButtonLink>
          </div>
          <ClinicalPanel
            clientId={p.id}
            needs={p.needs}
            mode={office ? "admin" : "therapist"}
            myName={me}
          />
        </div>
      </TabPanel>

      {office &&
        (["profile", "contacts", "consent"] as const).map((id) => (
          <TabPanel key={id} id={id} value={tab}>
            {!profile ? (
              participant.error ? (
                <ErrorNote message={participant.error} onRetry={participant.reload} />
              ) : (
                <Skeleton className="h-96" />
              )
            ) : id === "profile" ? (
              <ProfileTab
                profile={profile}
                client={p}
                busy={participant.busy}
                act={participant.act}
              />
            ) : id === "contacts" ? (
              <ContactsTab
                profile={profile}
                clientId={p.id}
                busy={participant.busy}
                act={participant.act}
              />
            ) : (
              <ConsentTab profile={profile} busy={participant.busy} act={participant.act} />
            )}
          </TabPanel>
        ))}

      <TabPanel id="details" value={tab}>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Details">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-small">
              <dt className="text-ink-500">Phone</dt>
              <dd>{p.phone ?? "Not given"}</dd>
              <dt className="text-ink-500">Email</dt>
              <dd className="break-all">{p.email}</dd>
              {office && (
                <>
                  <dt className="text-ink-500">Born</dt>
                  <dd>{p.dateOfBirth ? birthDate(p.dateOfBirth) : "Not given"}</dd>
                </>
              )}
              <dt className="text-ink-500">Funding</dt>
              <dd>{p.funding}</dd>
              <dt className="text-ink-500">Therapy</dt>
              <dd>
                {p.needs
                  .map(
                    (n) =>
                      `${n.support}, ${n.frequency.toLowerCase()} (${n.location.toLowerCase()})`,
                  )
                  .join("; ")}
              </dd>
            </dl>
            {p.notes && (
              <p className="mt-4 border-t border-border pt-3 text-small whitespace-pre-line text-ink-700">
                {p.notes}
              </p>
            )}
          </Panel>
          <div className="flex flex-col gap-6">
            {office ? (
              <AppAccess clientId={p.id} account={p.account} name={p.name} mrn={p.mrn} />
            ) : (
              <ServiceLimits clientId={p.id} />
            )}
            <Panel title="Documents">
              {p.documents.length ? (
                <DocumentList documents={p.documents} />
              ) : (
                <p className="text-small text-ink-500">No documents on file.</p>
              )}
              {office && p.referrals.length > 0 && (
                <p className="mt-3 border-t border-border pt-3 text-caption text-ink-500">
                  From referral{p.referrals.length > 1 ? "s" : ""}{" "}
                  {p.referrals.map((r, i) => (
                    <span key={r.id}>
                      {i > 0 && ", "}
                      <Link href={`/care/referrals/${r.id}`} className="font-semibold text-accent">
                        {r.reference}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </Panel>
            {!office && (
              <Panel title="History">
                {p.activity.length === 0 ? (
                  <p className="text-small text-ink-500">Nothing yet.</p>
                ) : (
                  <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
                    {p.activity.slice(0, 12).map((a) => (
                      <li key={a.id} className="relative text-small">
                        <i
                          aria-hidden="true"
                          className="absolute top-1.5 -left-5.5 size-2.5 rounded-full border-2 border-surface bg-accent-fill"
                        />
                        <span className="block">{a.action}</span>
                        <span className="text-caption text-ink-500">
                          {a.actor}, {relativeTime(a.at)}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            )}
          </div>
        </div>
      </TabPanel>

      {office && (
        <TabPanel id="history" value={tab}>
          <PatientHistory client={p} profile={profile} />
        </TabPanel>
      )}

      {discharging && (
        <DischargeSheet
          clientId={p.id}
          name={p.name}
          upcoming={upcoming.length}
          onClose={() => setDischarging(false)}
          onDone={reload}
        />
      )}
      {intaking && intakeRules.data && (
        <CompleteIntakeSheet
          patient={{ clientId: p.id, name: p.name, pending: p.intakePending }}
          canClinical={intakeRules.data.canClinical}
          onClose={() => setIntaking(false)}
          onDone={() => {
            setIntaking(false);
            reload();
          }}
        />
      )}
      {addingService && (
        <AddServiceSheet
          clientId={p.id}
          name={p.name}
          onClose={() => setAddingService(false)}
          onDone={reload}
        />
      )}
      {booking && (
        <Sheet
          title={`Book a visit for ${p.name}`}
          description="At a real free time. Add anything new about them while you book."
          onClose={() => setBooking(false)}
          size="lg"
          fluid
        >
          <BookVisitPanel
            patient={{ id: p.id, name: p.name, mrn: p.mrn ?? null }}
            onDone={reload}
          />
        </Sheet>
      )}
    </>
  );
}
