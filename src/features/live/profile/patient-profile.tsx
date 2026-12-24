"use client";

import {
  CalendarPlus,
  HeartPulse,
  Info,
  ListPlus,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { TabPanel } from "@/components/ui/tabs";
import { Segmented } from "@/components/ui/segmented";
import { Tag } from "@/components/ui/tag";
import { useNow, useResource, useSession } from "@/lib/live/client";
import { pendingSummary, type IntakeSettingsDto } from "@/lib/live/intake";
import { ageLabel, birthDate, shortDate } from "@/lib/live/time";
import type { ClientDetailDto } from "@/lib/live/types";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { EmptyNote, ErrorNote, Panel, Skeleton } from "../bits";
import { DischargeSheet } from "../care-sheets";
import { DocumentList, NeedPanel } from "../client-detail";
import { PortalPanel } from "./portal-panel";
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
import { usePatientWork } from "../patient-actions";
import { BookVisitPanel } from "../quick-book";
import { ServiceLimits } from "../therapist-funding";
import { VisitList } from "../visit-list";
import { Chip, FigureTile } from "../unified/bits";
import { CareLine, visitHref, type Base } from "./care-parts";
import { ProfileHeader, ProfileTabs } from "./profile-header";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { Therapies } from "./therapies";
import { TherapistDocuments } from "./therapist/documents";
import { TherapistOverview } from "./therapist/overview";
import { TherapistDetails, TherapistHistory } from "./therapist/records";
import {
  AskAdminSheet,
  ClinicalSheet,
  RequestSheet,
  TaskSheet,
  UploadSheet,
  firstName,
  isMine,
  mainContact,
} from "./therapist/shared";
import { TherapistVisits } from "./therapist/visits";
import { treatmentsOf } from "./treatments";

type TabId = "overview" | "therapies" | "visits" | "documents" | "details" | "history";

/** Links from earlier layouts still land in the right place. */
const legacy: Record<string, { tab: TabId; section?: Section }> = {
  treatments: { tab: "therapies" },
  assessments: { tab: "therapies" },
  plans: { tab: "therapies" },
  progress: { tab: "therapies" },
  clinical: { tab: "documents" },
  profile: { tab: "details", section: "basic" },
  contacts: { tab: "details", section: "contacts" },
  consent: { tab: "details", section: "consent" },
  services: { tab: "details", section: "services" },
  activity: { tab: "history" },
};

type Section = "basic" | "contacts" | "consent" | "services";

/**
 * One patient, opened the same way from everywhere: what needs attention, their therapies, visits,
 * documents and details. Office staff can also edit the details. `base` picks the shell (`/care`
 * or `/therapist`) and the links that stay inside it.
 */
export function PatientProfile({ clientId, base }: { clientId: string; base: Base }) {
  const office = base === "/care";
  const { user } = useSession();
  const canBook = canOpenPage(
    "/care/schedule",
    user?.role === "admin" ? pageAccessFor(user) : null,
  );
  const now = useNow() ?? 0;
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
  const chats = useConversations();
  const conversationId = chats.data?.conversations.find((c) => c.clientId === clientId)?.id ?? null;
  const participant = useParticipant(clientId, reload, office);
  const summary = useResource<{ summary: PatientSummaryDto }>(
    office ? null : `/api/care/patients/${clientId}/summary`,
    (event) =>
      event.type === "care" && (!event.payload.clientId || event.payload.clientId === clientId),
  );
  const profile = participant.data?.profile;
  const work = usePatientWork(clientId);
  const me = user?.name;
  const [discharging, setDischarging] = useState(false);
  const [booking, setBooking] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [intaking, setIntaking] = useState(false);
  const [visitFilter, setVisitFilter] = useState<"all" | "upcoming" | "closeoff" | "past">("all");
  const [sheet, setSheet] = useState<
    | { kind: "task" }
    | { kind: "admin"; about: "details" | "review" }
    | { kind: "clinical"; review: boolean }
    | { kind: "upload" }
    | { kind: "request"; id: string; start: string }
    | null
  >(null);
  const [therapyKey, setTherapyKey] = useState<string | null>(null);
  const intakeRules = useResource<IntakeSettingsDto>(intaking ? "/api/care/intake/settings" : null);

  const p = data?.client;
  const visits = p?.appointments ?? [];
  const assessments = work.assessments.get(clientId) ?? [];
  const plans = work.plans.get(clientId) ?? [];
  const list = treatmentsOf(assessments, plans);
  const missing = profile?.completeness.missing.length;
  const contactAlerts = profile?.contacts.filter(
    (x) => x.state === "Unverified" || x.state === "Expired",
  ).length;
  const waiting = p?.needs.filter((n) => n.status === "needs-therapist").length;
  const [tab, setTab] = useState<TabId>("overview");
  const [section, setSection] = useState<Section>("basic");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab") ?? "";
    const old = legacy[wanted];
    const found = ["overview", "therapies", "visits", "documents", "details", "history"].find(
      (x) => x === wanted,
    ) as TabId | undefined;
    const next = old?.tab ?? found;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    if (next) setTab(next);
    if (old?.section) setSection(old.section);
  }, []);
  const openTab = (next: TabId) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };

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
  const closeOff = visits.filter((v) => v.status === "booked" && new Date(v.start).getTime() < now);
  const lastSeen = past.find((v) => v.status === "completed") ?? null;
  const next = upcoming[0] ?? null;

  const info = summary.data?.summary;
  const contact = mainContact(info);
  const myNeed = p.needs.find((n) => isMine(n.therapistName, me));
  const myNext = upcoming.find((v) => v.therapistName === me) ?? next;
  const phone = contact?.phone || p.phone;
  const refresh = () => {
    reload();
    summary.reload();
    work.reload();
  };
  const askReview = () => setSheet({ kind: "admin", about: "review" });
  const reviewRequest = (id: string, start: string) => setSheet({ kind: "request", id, start });
  const openTherapy = (needId: string) => {
    setTherapyKey(needId);
    openTab("therapies");
  };

  const tabs = [
    { id: "overview" as const, label: "Overview" },
    { id: "therapies" as const, label: "Therapies", count: p.needs.length },
    { id: "visits" as const, label: "Visits", count: visits.length },
    {
      id: "documents" as const,
      label: "Documents & reports",
      count: p.documents.length + assessments.filter((x) => x.signedAt).length,
    },
    {
      id: "details" as const,
      label: "Details",
      count: office
        ? (missing ?? 0) + (contactAlerts ?? 0) + (waiting ?? 0) || undefined
        : undefined,
      alert: true,
    },
    { id: "history" as const, label: "History" },
  ];
  const age = now ? ageLabel(p.dateOfBirth, new Date(now)) : null;
  const risks = assessments.filter((x) => x.status !== "Cancelled").map((x) => x.risk);
  const flagged = risks.some((x) => x === "Concern" || x === "Escalated");
  const unreviewed = p.clinicalReview?.state === "pending" || !risks.includes("Reviewed");
  const therapies = p.needs.length;

  const sections: { id: Section; label: string }[] = [
    { id: "basic", label: "Basic details" },
    { id: "contacts", label: "Contacts" },
    ...(office ? [{ id: "consent" as const, label: "Consent" }] : []),
    { id: "services", label: "Funding and services" },
  ];
  const profileState = !profile ? (
    participant.error ? (
      <ErrorNote message={participant.error} onRetry={participant.reload} />
    ) : (
      <Skeleton className="h-96" />
    )
  ) : null;

  const notices = p.precautions && (
    <p
      role="note"
      className="mb-3.5 flex gap-3 rounded-card border border-over bg-over-bg px-5 py-4 text-small"
    >
      <ShieldAlert className="mt-0.5 size-5 flex-none text-over" aria-hidden="true" />
      <span>
        <strong className="block font-bold text-over">Precaution</strong>
        <span className="whitespace-pre-line text-ink-900">{p.precautions}</span>
      </span>
    </p>
  );
  const intake = office && p.intakePending.length > 0;
  const visitNote = p.notes.split(/\n/)[0]?.trim() ?? "";
  const visitNoteShort = visitNote.length > 2 && visitNote.length <= 48 ? visitNote : "";

  const therapistHeader = (
    <ProfileHeader
      name={p.name}
      photo={p.photoUrl}
      back="/therapist/patients"
      meta={[
        age,
        `${p.suburb} QLD`,
        p.mrn ? `MRN-…${p.mrn.slice(-4)}` : "",
        contact
          ? `main contact ${firstName(contact.name)} (${(contact.relationship || contact.role).toLowerCase()})`
          : "",
      ]
        .filter(Boolean)
        .join(" · ")}
      tags={
        <>
          <Chip tone="available">{p.funding}</Chip>
          <Chip tone={p.discharged ? "neutral" : "healthy"}>
            {p.discharged
              ? "Discharged"
              : `${p.participantStatus} · ${therapies} ${therapies === 1 ? "therapy" : "therapies"}`}
          </Chip>
          {work.ready && info && !p.discharged && (flagged || !info.clinical.risksReviewed) && (
            <Chip tone={flagged ? "over" : "watch"}>
              <TriangleAlert className="size-3" aria-hidden="true" />
              {flagged ? "Risk flagged" : "Risks not reviewed"}
            </Chip>
          )}
          {p.interpreter && p.interpreter !== "not needed" && (
            <Chip>Interpreter: {p.interpreter}</Chip>
          )}
          {visitNoteShort && (
            <Chip tone="available">
              <Info className="size-3" aria-hidden="true" />
              {visitNoteShort}
            </Chip>
          )}
        </>
      }
      more={
        <>
          <ButtonLink href={`${base}/patients/${p.id}/home-program`} variant="ghost">
            <ListPlus className="size-4" aria-hidden="true" /> Home program
          </ButtonLink>
          <ButtonLink href={`${base}/patients/${p.id}/incident`} variant="ghost">
            <ShieldAlert className="size-4" aria-hidden="true" /> Report an incident
          </ButtonLink>
        </>
      }
      actions={
        <>
          {phone && (
            <ButtonLink href={`tel:${phone.replace(/\s+/g, "")}`} variant="secondary">
              <Phone className="size-4" aria-hidden="true" />
              Call {firstName(contact?.phone ? contact.name : p.name)}
            </ButtonLink>
          )}
          <ButtonLink
            href={conversationId ? `/messages?c=${conversationId}` : "/messages"}
            variant="secondary"
          >
            <MessageCircle className="size-4" aria-hidden="true" /> Message
          </ButtonLink>
          {myNeed && (
            <Button variant="secondary" onClick={() => setSheet({ kind: "task" })}>
              <ListPlus className="size-4" aria-hidden="true" /> Task
            </Button>
          )}
          {myNext && (
            <ButtonLink href={visitHref(base, myNext.id)} variant="primary">
              Open next visit
            </ButtonLink>
          )}
        </>
      }
    />
  );

  return (
    <div data-face="work">
      {!office && therapistHeader}
      {office && (
        <ProfileHeader
          name={p.name}
          photo={p.photoUrl}
          back="/care"
          meta={[
            age,
            `${p.suburb}, ${p.region}`,
            p.funding,
            // Stored as "Plan Managed"; the header writes it as a sentence.
            p.management.replace("Managed", "managed"),
            p.mrn,
          ]
            .filter(Boolean)
            .join(" · ")}
          tags={
            <>
              <Chip tone={p.discharged ? "neutral" : "healthy"}>
                {p.discharged
                  ? "Discharged"
                  : `${p.participantStatus} · ${therapies} ${therapies === 1 ? "therapy" : "therapies"}`}
              </Chip>
              {work.ready && !p.discharged && (flagged || unreviewed) && (
                <Chip tone={flagged ? "over" : "watch"}>
                  {flagged ? "Risk flagged" : "Risks not reviewed"}
                </Chip>
              )}
              {p.interpreter && <Chip>Interpreter: {p.interpreter}</Chip>}
              {intake && (
                <button type="button" className="cursor-pointer" onClick={() => setIntaking(true)}>
                  <Chip tone="watch">Intake: {p.intakePending.length} to complete</Chip>
                </button>
              )}
            </>
          }
          call={
            p.phone ? (
              <ButtonLink href={`tel:${p.phone.replace(/\s+/g, "")}`} variant="secondary">
                <Phone className="size-4" aria-hidden="true" />
                {p.phone}
              </ButtonLink>
            ) : null
          }
          more={
            <>
              {conversationId && (
                <ButtonLink href={`/messages?c=${conversationId}`} variant="ghost">
                  <MessageCircle className="size-4" aria-hidden="true" /> Message
                </ButtonLink>
              )}
              <ButtonLink href={`${base}/records/${p.id}`} variant="ghost">
                <HeartPulse className="size-4" aria-hidden="true" /> Clinical record
              </ButtonLink>
              {office && profile && (
                <StatusControl profile={profile} busy={participant.busy} act={participant.act} />
              )}
              {!p.discharged && (
                <Button variant="ghost" onClick={() => setDischarging(true)} className="text-over">
                  Discharge
                </Button>
              )}
            </>
          }
          actions={
            <>
              {next && (
                <ButtonLink href={visitHref(base, next.id)} variant="secondary">
                  Open next visit
                </ButtonLink>
              )}
              {(office ? canBook : true) && !p.discharged && (
                <Button
                  variant="primary"
                  onClick={() =>
                    p.needs.length === 0 && !office ? setAddingService(true) : setBooking(true)
                  }
                >
                  {p.needs.length === 0 && !office ? (
                    <Plus className="size-4" aria-hidden="true" />
                  ) : (
                    <CalendarPlus className="size-4" aria-hidden="true" />
                  )}
                  {p.needs.length === 0 && !office ? "Add therapy" : "Book visit"}
                </Button>
              )}
            </>
          }
        />
      )}

      {p.discharged && (
        <p
          role="status"
          className="mb-3.5 rounded-card border border-border bg-sunken px-5 py-4 text-small"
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

      <ProfileTabs
        tabs={tabs}
        value={tab}
        onChange={openTab}
        aside={
          office ? undefined : (
            <>
              <Lock className="size-3.5" aria-hidden="true" />
              Funding details are not shown to therapists
            </>
          )
        }
      />

      <TabPanel id="overview" value={tab}>
        {!office && (
          <>
            {notices}
            {work.error && <ErrorNote message={work.error} onRetry={work.reload} />}
            {!work.ready && !work.error && <Skeleton className="h-96" />}
            {work.ready && (
              <TherapistOverview
                p={p}
                summary={info}
                me={me}
                plans={plans}
                assessments={assessments}
                visits={visits}
                now={now}
                conversationId={conversationId}
                unread={chats.data?.conversations.find((c) => c.clientId === clientId)?.unread ?? 0}
                openTab={openTab}
                openTherapy={openTherapy}
                onBookReview={askReview}
                onReviewRequest={reviewRequest}
              />
            )}
          </>
        )}
        {office && notices}
        {office && (
          <>
            <ClinicalReviewPanel client={p} onChanged={reload} />
            <section className="mb-3.5 overflow-hidden rounded-card border border-border bg-surface">
              <CareLine now={now} lastSeen={lastSeen} next={next} />
            </section>
            <Panel title="Outstanding">
              {p.intakePending.length + (waiting ?? 0) + (contactAlerts ?? 0) === 0 ? (
                <p className="text-small text-ink-500">Nothing is waiting.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-small text-ink-900">
                  {p.intakePending.length > 0 && (
                    <li>Intake to complete: {pendingSummary(p.intakePending).toLowerCase()}</li>
                  )}
                  {Boolean(waiting) && (
                    <li>
                      {waiting} service{waiting === 1 ? "" : "s"} waiting for a therapist
                    </li>
                  )}
                  {Boolean(contactAlerts) && (
                    <li>
                      {contactAlerts} contact{contactAlerts === 1 ? "" : "s"} to verify
                    </li>
                  )}
                </ul>
              )}
              {p.notes && (
                <p className="mt-3 border-t border-border pt-3 text-small whitespace-pre-line text-ink-700">
                  {p.notes}
                </p>
              )}
            </Panel>
          </>
        )}
      </TabPanel>

      <TabPanel id="therapies" value={tab}>
        {notices}
        {work.error ? (
          <ErrorNote message={work.error} onRetry={work.reload} />
        ) : !work.ready ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-40" />
            <Skeleton className="h-96" />
          </div>
        ) : (
          <Therapies
            key={therapyKey ?? "mine"}
            initial={therapyKey}
            onBookReview={askReview}
            onDischarge={() => setDischarging(true)}
            p={p}
            base={base}
            list={list}
            assessments={assessments}
            me={me}
            canBook={office && canBook}
            onBook={() => setBooking(true)}
            onAddService={() => setAddingService(true)}
          />
        )}
      </TabPanel>

      <TabPanel id="visits" value={tab}>
        {!office && (
          <TherapistVisits
            p={p}
            summary={info}
            me={me}
            visits={visits}
            now={now}
            onChanged={refresh}
            onReviewRequest={reviewRequest}
          />
        )}
        {office && (
          <Panel title="Visits">
            {!office && (
              <div className="mb-4 space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <FigureTile label="Upcoming" value={upcoming.length} />
                  <FigureTile
                    label="To close off"
                    value={closeOff.length}
                    tone={closeOff.length ? "over" : "default"}
                  />
                  <FigureTile
                    label="Completed"
                    value={past.filter((v) => v.status === "completed").length}
                  />
                  <FigureTile
                    label="Did not attend"
                    value={past.filter((v) => v.status === "no-show").length}
                  />
                </div>
                <div className="w-fit max-w-full">
                  <Segmented
                    label="Show visits"
                    options={[
                      { id: "all" as const, label: "All" },
                      { id: "upcoming" as const, label: "Upcoming" },
                      { id: "closeoff" as const, label: "To close off" },
                      { id: "past" as const, label: "Past" },
                    ]}
                    value={visitFilter}
                    onChange={setVisitFilter}
                  />
                </div>
              </div>
            )}
            <VisitList
              visits={
                office || visitFilter === "all"
                  ? [...upcoming, ...past]
                  : visitFilter === "upcoming"
                    ? upcoming
                    : visitFilter === "closeoff"
                      ? closeOff
                      : past
              }
              show="therapist"
              onChanged={reload}
              emptyText="No visits yet."
            />
          </Panel>
        )}
      </TabPanel>

      <TabPanel id="details" value={tab}>
        {!office && (
          <TherapistDetails
            p={p}
            summary={info}
            now={now}
            onAskAdmin={() => setSheet({ kind: "admin", about: "details" })}
            onClinical={(review) => setSheet({ kind: "clinical", review })}
          />
        )}
        {office && (
          <>
            <div className="mb-5 w-fit max-w-full">
              <Segmented label="Details" options={sections} value={section} onChange={setSection} />
            </div>

            {section === "basic" &&
              (office ? (
                (profileState ??
                (profile && (
                  <ProfileTab
                    profile={profile}
                    client={p}
                    busy={participant.busy}
                    act={participant.act}
                  />
                )))
              ) : (
                <Panel title="Basic details">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 text-small">
                    <dt className="text-ink-500">Name</dt>
                    <dd className="font-semibold text-ink-900">{p.name}</dd>
                    <dt className="text-ink-500">Born</dt>
                    <dd>{p.dateOfBirth ? birthDate(p.dateOfBirth) : "Not given"}</dd>
                    <dt className="text-ink-500">Lives in</dt>
                    <dd>
                      {p.suburb}, {p.region}
                    </dd>
                    <dt className="text-ink-500">Phone</dt>
                    <dd>{p.phone ?? "Not given"}</dd>
                    <dt className="text-ink-500">Email</dt>
                    <dd className="break-all">{p.email}</dd>
                    <dt className="text-ink-500">Funding</dt>
                    <dd>{p.funding}</dd>
                    {p.mrn && (
                      <>
                        <dt className="text-ink-500">Record number</dt>
                        <dd className="font-mono">{p.mrn}</dd>
                      </>
                    )}
                  </dl>
                  {p.notes && (
                    <p className="mt-4 border-t border-border pt-3 text-small whitespace-pre-line text-ink-700">
                      {p.notes}
                    </p>
                  )}
                </Panel>
              ))}

            {section === "contacts" &&
              (office ? (
                (profileState ??
                (profile && (
                  <ContactsTab
                    profile={profile}
                    clientId={p.id}
                    busy={participant.busy}
                    act={participant.act}
                  />
                )))
              ) : (
                <Panel title="Contacts">
                  <dl className="flex flex-col gap-4 text-small">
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
              ))}

            {section === "consent" &&
              office &&
              (profileState ??
                (profile && (
                  <ConsentTab profile={profile} busy={participant.busy} act={participant.act} />
                )))}

            {section === "services" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-small text-ink-700">
                    {p.needs.length
                      ? `${p.needs.length} service${p.needs.length === 1 ? "" : "s"} · ${p.funding}`
                      : "No services yet."}
                  </p>
                  {office && (
                    <div className="flex flex-wrap gap-2">
                      <ButtonLink href={`/care/funding/${p.id}`} size="sm" variant="secondary">
                        Funding and agreements
                      </ButtonLink>
                      {!p.discharged && canBook && (
                        <Button size="sm" onClick={() => setAddingService(true)}>
                          <Plus className="size-4" aria-hidden="true" />
                          Add a service
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {office ? (
                  p.needs.length === 0 ? (
                    <EmptyNote title="No services yet.">
                      Add one to start matching a therapist.
                    </EmptyNote>
                  ) : (
                    p.needs.map((need) => (
                      <NeedPanel
                        key={need.id}
                        clientId={p.id}
                        need={need}
                        assignments={p.assignments}
                        onChange={reload}
                        busy={participant.busy}
                        act={participant.act}
                      />
                    ))
                  )
                ) : (
                  <div className="grid items-start gap-6 lg:grid-cols-2">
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
                    <ServiceLimits clientId={p.id} />
                  </div>
                )}
              </div>
            )}

            {section === "basic" && office && (
              <div className="mt-4">
                <PortalPanel clientId={p.id} name={p.name} />
              </div>
            )}
          </>
        )}
      </TabPanel>

      <TabPanel id="documents" value={tab}>
        {!office && (
          <TherapistDocuments
            p={p}
            summary={info}
            me={me}
            assessments={assessments}
            plans={plans}
            onUpload={() => setSheet({ kind: "upload" })}
          />
        )}
        {office && (
          <div className="grid items-start gap-3.5 lg:grid-cols-2">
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
            <Panel title="Reports">
              {assessments.filter((x) => x.signedAt).length === 0 ? (
                <p className="text-small text-ink-500">No signed reports yet.</p>
              ) : (
                <ul className="divide-y divide-border text-small">
                  {assessments
                    .filter((x) => x.signedAt)
                    .map((x) => (
                      <li key={x.id} className="flex items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1">
                          <Link
                            href={`${base}/assessments/${x.id}?tab=report`}
                            className="block font-semibold text-ink-900 hover:text-accent"
                          >
                            {x.support} assessment · {x.ref}
                          </Link>
                          <span className="text-caption text-ink-500">
                            Signed {shortDate(x.signedAt ?? "")}
                            {x.reviewed ? " · review signed" : ""}
                          </span>
                        </span>
                        <ButtonLink
                          href={`/api/care/assessments/${x.id}/pdf`}
                          size="sm"
                          variant="secondary"
                          target="_blank"
                          rel="noopener"
                        >
                          PDF
                        </ButtonLink>
                        {x.reviewed && (
                          <ButtonLink
                            href={`/api/care/assessments/${x.id}/pdf?report=review`}
                            size="sm"
                            variant="secondary"
                            target="_blank"
                            rel="noopener"
                          >
                            Review PDF
                          </ButtonLink>
                        )}
                      </li>
                    ))}
                </ul>
              )}
            </Panel>
          </div>
        )}
      </TabPanel>

      <TabPanel id="history" value={tab}>
        {office ? (
          <PatientHistory client={p} profile={profile} />
        ) : (
          <TherapistHistory p={p} me={me} plans={plans} assessments={assessments} />
        )}
      </TabPanel>

      {sheet?.kind === "task" && myNeed && user && (
        <TaskSheet
          clientId={p.id}
          name={p.name}
          needId={myNeed.id}
          assigneeId={user.id}
          onClose={() => setSheet(null)}
          onDone={refresh}
        />
      )}
      {sheet?.kind === "admin" && (
        <AskAdminSheet
          clientId={p.id}
          kind={sheet.about}
          start={sheet.about === "review" ? `Please book a plan review visit for ${p.name}.` : ""}
          onClose={() => setSheet(null)}
          onDone={refresh}
        />
      )}
      {sheet?.kind === "clinical" && info && (
        <ClinicalSheet
          p={p}
          summary={info}
          review={sheet.review}
          onClose={() => setSheet(null)}
          onDone={refresh}
        />
      )}
      {sheet?.kind === "upload" && (
        <UploadSheet clientId={p.id} onClose={() => setSheet(null)} onDone={refresh} />
      )}
      {sheet?.kind === "request" && (
        <RequestSheet
          appointmentId={sheet.id}
          start={sheet.start}
          onClose={() => setSheet(null)}
          onDone={refresh}
        />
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
    </div>
  );
}
