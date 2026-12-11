"use client";

import { ArrowRight, CalendarPlus, HeartPulse, Phone, Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { Segmented } from "@/components/ui/segmented";
import { Tag } from "@/components/ui/tag";
import { useNow, useResource, useSession } from "@/lib/live/client";
import { pendingSummary, type IntakeSettingsDto } from "@/lib/live/intake";
import { birthDate, relativeTime, shortDate } from "@/lib/live/time";
import type { ClientDetailDto } from "@/lib/live/types";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { EmptyNote, ErrorNote, Panel, Skeleton } from "../bits";
import { DischargeSheet } from "../care-sheets";
import { AppAccess, DocumentList, NeedPanel } from "../client-detail";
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
import { AssessButton, Cover, StartAssessments, type Base } from "./care-parts";
import { OtherVisits, TreatmentsList, endedOf, treatmentsOf } from "./treatments";

/** Links from before the page had three tabs still land in the right place. */
const legacy: Record<string, { tab: "treatments" | "details" | "activity"; section?: Section }> = {
  overview: { tab: "treatments" },
  visits: { tab: "treatments" },
  assessments: { tab: "treatments" },
  plans: { tab: "treatments" },
  progress: { tab: "treatments" },
  clinical: { tab: "details", section: "documents" },
  profile: { tab: "details", section: "basic" },
  contacts: { tab: "details", section: "contacts" },
  consent: { tab: "details", section: "consent" },
  services: { tab: "details", section: "services" },
  history: { tab: "activity" },
};

type Section = "basic" | "contacts" | "consent" | "services" | "documents";

/**
 * One patient, opened the same way from everywhere: their details and their treatments. A treatment
 * is one assessment's whole workflow (plan, sessions, review), so visits, plans and progress are
 * reached through it rather than listed again here. Office staff can also edit the details. `base` picks the shell (`/care` or `/therapist`) and the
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
  const assessments = work.assessments.get(clientId) ?? [];
  const plans = work.plans.get(clientId) ?? [];
  const list = treatmentsOf(assessments, plans);
  const missing = profile?.completeness.missing.length;
  const contactAlerts = profile?.contacts.filter(
    (x) => x.state === "Unverified" || x.state === "Expired",
  ).length;
  const waiting = p?.needs.filter((n) => n.status === "needs-therapist").length;
  const current = list.filter((t) => !endedOf(list).has(t.key));
  const tabs = [
    { id: "treatments" as const, label: "Treatments", count: current.length || undefined },
    {
      id: "details" as const,
      label: "Details",
      count: office
        ? (missing ?? 0) + (contactAlerts ?? 0) + (waiting ?? 0) || undefined
        : undefined,
      alert: true,
    },
    { id: "activity" as const, label: "Activity" },
  ];
  const [tab, setTab] = useTab(tabs);
  const [section, setSection] = useState<Section>("basic");
  useEffect(() => {
    const old = legacy[new URLSearchParams(window.location.search).get("tab") ?? ""];
    if (!old) return;
    setTab(old.tab);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    if (old.section) setSection(old.section);
  }, [setTab]);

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

  // Visits in a discipline no treatment covers (one-off visits, older care) still need a home.
  const covered = new Set(list.map((t) => t.a?.discipline ?? t.plan?.discipline ?? ""));
  const other = visits.filter((v) => !covered.has(v.discipline));

  const active = current.find((t) => t.a) ?? null;
  const startNeeds = p.needs.filter(
    (n) =>
      n.status === "assigned" &&
      (!me || n.therapistName === me) &&
      !assessments.some((x) => x.needId === n.id || x.support === n.support),
  );
  const openTreatment = active?.a ? (
    <ButtonLink href={`${base}/assessments/${active.a.id}`} variant="primary">
      Open treatment
      <ArrowRight className="size-4" aria-hidden="true" />
    </ButtonLink>
  ) : !office && work.ready && startNeeds[0] ? (
    <AssessButton clientId={p.id} open={undefined} need={startNeeds[0]} />
  ) : null;

  const sections: { id: Section; label: string }[] = [
    { id: "basic", label: "Basic details" },
    { id: "contacts", label: "Contacts" },
    ...(office ? [{ id: "consent" as const, label: "Consent" }] : []),
    { id: "services", label: "Funding and services" },
    { id: "documents", label: "Documents" },
  ];
  const profileState = !profile ? (
    participant.error ? (
      <ErrorNote message={participant.error} onRetry={participant.reload} />
    ) : (
      <Skeleton className="h-96" />
    )
  ) : null;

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
        assess={work.ready ? openTreatment : null}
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
              {canBook && !p.discharged && (
                <Button variant="ghost" onClick={() => setBooking(true)}>
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  Book a visit
                </Button>
              )}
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

      <Tabs label="Patient" tabs={tabs} value={tab} onChange={setTab} />

      <TabPanel id="treatments" value={tab}>
        {work.error ? (
          <ErrorNote message={work.error} onRetry={work.reload} />
        ) : !work.ready ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-52" />
            <Skeleton className="h-52" />
          </div>
        ) : (
          <TreatmentsList
            list={list}
            base={base}
            start={
              !office && !p.discharged && startNeeds.length > 0 ? (
                <StartAssessments clientId={p.id} name={p.name} needs={startNeeds} />
              ) : undefined
            }
            other={
              other.length > 0 ? (
                <OtherVisits count={other.length}>
                  <VisitList
                    visits={[
                      ...other.filter((v) => upcoming.includes(v)),
                      ...other.filter((v) => !upcoming.includes(v)).reverse(),
                    ]}
                    show="therapist"
                    onChanged={reload}
                    emptyText="No other visits."
                  />
                </OtherVisits>
              ) : undefined
            }
          />
        )}
      </TabPanel>

      <TabPanel id="details" value={tab}>
        <div className="mb-5">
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

        {section === "documents" && (
          <div className="grid items-start gap-6 lg:grid-cols-2">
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
            <div className="flex flex-col gap-6">
              <Panel title="Clinical record">
                <p className="text-small text-ink-700">
                  History, conditions, medicines, risks and the access log.
                </p>
                <ButtonLink
                  href={`${base}/records/${p.id}`}
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                >
                  Open clinical record
                </ButtonLink>
              </Panel>
              {office && (
                <AppAccess clientId={p.id} account={p.account} name={p.name} mrn={p.mrn} />
              )}
            </div>
          </div>
        )}
      </TabPanel>

      <TabPanel id="activity" value={tab}>
        {office ? (
          <PatientHistory client={p} profile={profile} />
        ) : (
          <Panel title="Activity">
            {p.activity.length === 0 ? (
              <p className="text-small text-ink-500">Nothing yet.</p>
            ) : (
              <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
                {p.activity.slice(0, 30).map((a) => (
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
      </TabPanel>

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
