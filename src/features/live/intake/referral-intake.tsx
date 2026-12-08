"use client";

import {
  ChevronDown,
  Circle,
  CircleCheck,
  Hourglass,
  Mail,
  Send,
  ShieldAlert,
  Undo2,
  UserRoundPlus,
  XCircle,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { RuleMark, Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  contactRoles,
  disciplines,
  regions,
  serviceDecisions,
  type Discipline,
  type Region,
  type ServiceDecision,
} from "@/lib/live/catalogue";
import { api, useResource, useSession, useToday } from "@/lib/live/client";
import {
  contactRules,
  emptySection,
  intakeRules,
  intakeSectionInfo,
  pendingSummary,
  toggleSections,
  type IntakeContact,
  type IntakeSettingsDto,
  type SectionValues,
  type ToggleSection,
} from "@/lib/live/intake";
import { needsRiskReview, supportLine, type Gap } from "@/lib/live/referral";
import {
  acceptChecks,
  clinicalReviewRules,
  fundingCheckRules,
  referralToIntakeDraft,
  type AcceptIntakeInput,
  type ClinicalReview,
  type FundingCheck,
} from "@/lib/live/referral-intake";
import { relativeTime, shortDate } from "@/lib/live/time";
import type { ReferralDetailDto } from "@/lib/live/types";
import { ErrorNote, Panel, Skeleton } from "../bits";
import { Choice, DateField, TextArea, TextField, Tick } from "../form-bits";
import {
  ReasonSheet,
  ReferralContent,
  ReferralDocuments,
  RequestInfoSheet,
} from "../referral-detail";
import { ReferralStatusTag } from "../referral-queue";
import { Group, Pills, onSections, setPath, type Sections } from "./add-patient-form";
import {
  blankVisit,
  FirstVisitGroup,
  visitChoices,
  visitIssues,
  type FirstVisit,
} from "./first-visit-group";
import { IntakeToggle, SectionBody, type AllSectionValues } from "./intake-sections";

/*
 * Referral mode of the one patient intake workflow (docs/unified-patient-intake-plan.md, 4.3):
 * the referral opens pre-filled in the same sections as adding a patient, with the services asked
 * for, the clinical review, the funding check and the referral's own actions. Accept is one call.
 */

type Decision = ClinicalReview["decision"];
const finalStatuses = ["Accepted", "Declined", "Withdrawn", "Closed"];
const reviewLabel: Record<Decision, string> = {
  Accepted: "Accept referral",
  "More information": "Ask for more information",
  Waitlisted: "Put on the waitlist",
  Declined: "Decline referral",
};

export function ReferralIntake({ id, onDone }: { id: string; onDone?: () => void }) {
  const detail = useResource<{ referral: ReferralDetailDto }>(
    `/api/care/referrals/${id}`,
    (event) =>
      event.type === "care" && (!event.payload.referralId || event.payload.referralId === id),
  );
  const rules = useResource<IntakeSettingsDto>("/api/care/intake/settings");
  const error = detail.error ?? rules.error;
  if (error && !(detail.data && rules.data)) {
    return (
      <ErrorNote
        message={error}
        onRetry={() => {
          detail.reload();
          rules.reload();
        }}
      />
    );
  }
  if (!detail.data || !rules.data) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  return (
    <Loaded
      key={detail.data.referral.id}
      r={detail.data.referral}
      rules={rules.data}
      reload={detail.reload}
      onDone={onDone}
    />
  );
}

function startSections(r: ReferralDetailDto): Sections {
  const draft = referralToIntakeDraft(r.data).sections;
  return Object.fromEntries(
    toggleSections.map((s) => [s, { on: Boolean(draft[s]), values: draft[s] ?? emptySection(s) }]),
  ) as Sections;
}

function Loaded({
  r,
  rules,
  reload,
  onDone,
}: {
  r: ReferralDetailDto;
  rules: IntakeSettingsDto;
  reload: () => void;
  onDone?: (() => void) | undefined;
}) {
  const session = useSession();
  const today = useToday() ?? "";
  const [draft] = useState(() => referralToIntakeDraft(r.data));
  const [core, setCore] = useState(draft.core);
  const [sections, setSections] = useState<Sections>(() => startSections(r));
  const [na, setNa] = useState<Partial<Record<ToggleSection, string>>>({});
  const [contacts, setContacts] = useState<IntakeContact[]>(() =>
    (["Signatory", "Booking contact", "Support coordinator"] as const).map(
      (kind) =>
        draft.contacts.find((c) => c.kind === kind) ?? {
          kind,
          role: kind === "Support coordinator" ? "Support coordinator" : "Other",
          name: "",
          email: "",
          phone: "",
        },
    ),
  );
  const [goals, setGoals] = useState(draft.goals);
  const [comments, setComments] = useState(draft.comments);
  const [choices, setChoices] = useState<
    Record<string, { decision: ServiceDecision; reason: string }>
  >({});
  const [others, setOthers] = useState<Record<string, Discipline>>({});
  const [visit, setVisit] = useState<FirstVisit>(blankVisit);
  const risk = needsRiskReview(r.data);
  const [review, setReview] = useState<ClinicalReview>({
    decision: r.triage?.decision ?? "Accepted",
    notes: r.triage?.notes ?? "",
    riskAction: r.triage?.riskAction ?? "",
    precaution: r.triage?.precaution ?? "",
  });
  const [funding, setFunding] = useState<FundingCheck>({
    verification: r.fundingReview?.verification ?? "Verified",
    exceptionReason: r.fundingReview?.exceptionReason ?? "",
    agreement: r.fundingReview?.agreement ?? "Signed",
    consentRecorded: r.fundingReview?.consentRecorded ?? false,
    notes: r.fundingReview?.notes ?? "",
  });
  const [region, setRegion] = useState<Region | "">(r.region ?? "");
  const [dup, setDup] = useState<string | null>(
    r.duplicateDecision ? (r.duplicateDecision.clientId ?? "new") : null,
  );
  const [dupNote, setDupNote] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [done, setDone] = useState<{ mrn: string; clientId: string; summary: string } | null>(null);
  const [sheet, setSheet] = useState<"waitlist" | "decline" | "withdraw" | "info" | null>(null);
  const [asked, setAsked] = useState<Gap[]>([]);

  const closed = finalStatuses.includes(r.status);
  const set = <K extends keyof typeof core>(patch: Pick<typeof core, K>) =>
    setCore((c) => ({ ...c, ...patch }));
  const editsReview = r.canTriage;
  const effectiveReview = editsReview ? review : r.triage;
  const choiceFor = (i: number) =>
    choices[String(i)] ?? { decision: "Accepted" as const, reason: "" };

  // Which sections are locked on by a rule, and what is still pending, from the same rules as the server.
  const draftIn = {
    core,
    sections: onSections(sections, new Set(toggleSections.filter((s) => sections[s].on))),
    notApplicable: {},
  };
  const forced = intakeRules(draftIn, rules.settings, today).forced;
  const locked = new Map(forced.map((f) => [f.section, f.reason]));
  const isOn = (s: ToggleSection) => sections[s].on || locked.has(s);
  const sent = onSections(sections, new Set(toggleSections.filter(isOn)));
  const notApplicable = Object.fromEntries(
    Object.entries(na).filter(([s]) => !isOn(s as ToggleSection)),
  ) as Partial<Record<ToggleSection, string>>;
  const outcome = intakeRules({ core, sections: sent, notApplicable }, rules.settings, today);
  const filled = contacts.filter((c) => [c.name, c.email, c.phone].some((v) => v.trim() !== ""));

  const issues: Record<string, string> = {};
  for (const b of outcome.blockers) issues[b.path.map(String).join(".")] ??= b.message;
  for (const i of contactRules(filled)) issues[i.path.map(String).join(".")] ??= i.message;
  if (editsReview) {
    for (const i of clinicalReviewRules(review, risk)) {
      issues[i.path.map(String).join(".")] ??= i.message;
    }
  }
  for (const i of fundingCheckRules(funding)) issues[i.path.map(String).join(".")] ??= i.message;
  r.data.supports.forEach((s, i) => {
    if (s.support === "Other" && choiceFor(i).decision === "Accepted" && !others[String(i)]) {
      issues[`others.${i}`] = 'Choose who delivers each accepted "Other" support.';
    }
  });
  const visitOptions = visitChoices(
    r.data.supports,
    (i) => choiceFor(i).decision === "Accepted",
    others,
  );
  // A service no longer accepted can't carry the visit.
  const visitOn = visit.on && visitOptions.some((c) => c.index === visit.serviceIndex);
  if (visitOn) Object.assign(issues, visitIssues(visit));
  const duplicateUndecided = r.duplicatesList.length > 0 && dup === null;
  const accepting = (effectiveReview?.decision ?? "Accepted") === "Accepted";
  const blockers = [
    ...new Set([
      ...Object.values(issues),
      ...acceptChecks({
        clinicalReview: effectiveReview ?? null,
        fundingCheck: funding,
        region: region || null,
        duplicateUndecided,
        services: r.data.supports.map((_, i) => choices[String(i)]),
      }),
    ]),
  ];
  const sentCore = {
    firstName: core.firstName,
    lastName: core.lastName,
    dateOfBirth: core.dateOfBirth,
    dobSkipReason: core.dobSkipReason,
    phone: core.phone,
    email: core.email,
    contactMethod: core.contactMethod,
    caller: core.caller,
  };

  /** A step on the referral that the status machine already has: ask, send up, waitlist, decline. */
  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setFail(null);
    try {
      await api(`/api/care/referrals/${r.id}`, { body });
      reload();
      return true;
    } catch (e) {
      setFail(e instanceof Error ? e.message : "That didn't work. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setTried(true);
    setFail(null);
    if (!accepting) {
      if (Object.keys(issues).some((k) => k.startsWith("clinicalReview"))) return;
      if (await act({ type: "triage", ...review })) {
        toast("Decision recorded", { tone: "success", detail: reviewLabel[review.decision] });
        onDone?.();
      }
      return;
    }
    if (blockers.length) return;
    setBusy(true);
    try {
      const body: Omit<AcceptIntakeInput, "choices" | "otherDisciplines"> & {
        choices: AcceptIntakeInput["choices"];
        otherDisciplines: AcceptIntakeInput["otherDisciplines"];
      } = {
        core: sentCore,
        sections: sent,
        notApplicable,
        contacts: filled,
        goals,
        comments,
        choices,
        otherDisciplines: others,
        fundingCheck: funding,
        ...(editsReview ? { clinicalReview: review } : {}),
        ...(region ? { region } : {}),
        ...(dup !== null && !r.duplicateDecision
          ? { duplicate: { clientId: dup === "new" ? null : dup } }
          : {}),
        duplicateNote: dup === "new" ? dupNote : "",
        ...(visitOn
          ? {
              visit: {
                serviceIndex: visit.serviceIndex,
                therapistId: visit.therapistId,
                start: visit.start,
                minutes: visit.minutes,
                visitPurpose: visit.visitPurpose,
                setting: visit.setting,
                reason: visit.reason,
                place: { name: visit.placeName, address: visit.placeAddress },
                idempotencyKey: visit.key,
              },
            }
          : {}),
      };
      const result = await api<{ mrn: string; clientId: string; summary: string }>(
        `/api/care/referrals/${r.id}/accept-intake`,
        { body },
      );
      setDone(result);
      toast("Referral accepted", { tone: "success", detail: result.summary });
      onDone?.();
    } catch (e) {
      setFail(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-healthy-bg text-healthy">
          <UserRoundPlus className="size-6" aria-hidden="true" />
        </span>
        <p className="text-section font-semibold text-ink-900">Referral accepted</p>
        <p className="text-small text-ink-700">{done.summary}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <ButtonLink size="sm" href={`/care/${done.clientId}`}>
            Open patient record
          </ButtonLink>
        </div>
      </div>
    );
  }

  const err = (path: string) => (tried ? issues[path] : undefined);
  const problemsIn = (s: ToggleSection) =>
    tried ? Object.keys(issues).filter((k) => k.startsWith(`sections.${s}`)).length : 0;
  const sectionValues = Object.fromEntries(
    toggleSections.map((s) => [s, sections[s].values]),
  ) as AllSectionValues;

  return (
    <div className="@container" data-add-patient>
      <div className="grid gap-6 @4xl:grid-cols-12 @4xl:items-start">
        <div className="flex min-w-0 flex-col gap-6 @4xl:col-span-8">
          {closed && (
            <p className="rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700">
              This referral is {r.status.toLowerCase()}.{" "}
              {r.clientId && (
                <a className="font-semibold text-accent" href={`/care/${r.clientId}`}>
                  Open the patient record
                </a>
              )}
            </p>
          )}

          <Group
            title="Patient"
            description="Pre-filled from the referral. Correct anything that is wrong; the referral keeps what was sent."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <TextField
                label="First name"
                required
                value={core.firstName}
                onChange={(v) => set({ firstName: v })}
                error={err("core.firstName")}
              />
              <TextField
                label="Last name"
                required
                value={core.lastName}
                onChange={(v) => set({ lastName: v })}
                error={err("core.lastName")}
              />
              <DateField
                label="Date of birth"
                required
                value={core.dateOfBirth}
                onChange={(v) => set({ dateOfBirth: v })}
                error={err("core.dateOfBirth")}
              />
              <span aria-hidden="true" />
              <TextField
                label="Phone"
                type="tel"
                required
                value={core.phone}
                onChange={(v) => set({ phone: v })}
                error={err("core.phone")}
              />
              <TextField
                label="Email"
                type="email"
                required
                value={core.email}
                onChange={(v) => set({ email: v })}
                error={err("core.email")}
              />
              <Pills
                label="Best way to reach them"
                options={(["Phone", "Email", "SMS"] as const).map((m) => [m, m] as const)}
                value={core.contactMethod}
                onChange={(v) => set({ contactMethod: v })}
              />
              <Pills
                label="Who sent it"
                options={[
                  ["patient", "The patient"],
                  ["someone-else", "Someone for them"],
                ]}
                value={core.caller}
                onChange={(v) => set({ caller: v })}
              />
            </div>
            {r.duplicatesList.length > 0 && (
              <div className="mt-4 rounded-card border border-watch bg-watch-bg p-4">
                <p className="text-small font-semibold text-watch">
                  {r.duplicatesList.length === 1
                    ? "This may be someone we already have"
                    : "These may be people we already have"}
                </p>
                <ul className="mt-2 flex flex-col gap-2">
                  {r.duplicatesList.map((d) => (
                    <li
                      key={`${d.kind}-${d.id}`}
                      className="flex flex-wrap items-center gap-2 rounded-control bg-surface px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 text-small">
                        <span className="font-semibold text-ink-900">{d.name}</span>
                        <span className="text-ink-500"> · {d.why}</span>
                      </span>
                      {d.kind === "patient" && !r.duplicateDecision && (
                        <Button
                          size="sm"
                          variant={dup === d.id ? "primary" : "secondary"}
                          onClick={() => setDup(d.id)}
                        >
                          {dup === d.id ? "Linked" : "Same person: link"}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                {r.duplicateDecision ? (
                  <p className="mt-2 text-caption text-ink-700">
                    Decided by {r.duplicateDecision.byName}:{" "}
                    {r.duplicateDecision.clientId ? "same person" : "a different person"}.
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setDup("new")}
                      className="mt-2 cursor-pointer text-caption font-semibold text-accent"
                    >
                      {dup === "new" ? "Kept as a different person" : "They're a different person"}
                    </button>
                    {dup === "new" && (
                      <div className="mt-3">
                        <TextField
                          label="How you know they're a different person"
                          value={dupNote}
                          onChange={setDupNote}
                          placeholder="Different date of birth confirmed with the referrer"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </Group>

          <Group
            title="Services requested"
            description="Decide each one: accept it now, hold it on the waitlist, or decline it. Accepted services wait for a therapist on the care board."
          >
            <ul className="flex flex-col gap-3">
              {r.data.supports.map((s, i) => {
                const c = choiceFor(i);
                return (
                  <li key={s.support} className="rounded-card border border-border bg-surface p-3">
                    <p className="text-small font-semibold text-ink-900">{supportLine(s)}</p>
                    <div className="mt-2 grid gap-3 md:grid-cols-2">
                      <Pills
                        label="Decision"
                        options={serviceDecisions.map((d) => [d, d] as const)}
                        value={c.decision}
                        onChange={(decision) =>
                          setChoices((all) => ({ ...all, [String(i)]: { ...c, decision } }))
                        }
                      />
                      {s.support === "Other" && c.decision === "Accepted" && (
                        <Field label="Who delivers it" error={err(`others.${i}`)}>
                          <Select
                            aria-label="Who delivers it"
                            value={others[String(i)] ?? ""}
                            onChange={(e) =>
                              setOthers((all) => ({
                                ...all,
                                [String(i)]: e.target.value as Discipline,
                              }))
                            }
                          >
                            <option value="">Choose…</option>
                            {disciplines.map((d) => (
                              <option key={d}>{d}</option>
                            ))}
                          </Select>
                        </Field>
                      )}
                      {c.decision !== "Accepted" && (
                        <TextField
                          label="Reason"
                          required
                          value={c.reason}
                          onChange={(reason) =>
                            setChoices((all) => ({ ...all, [String(i)]: { ...c, reason } }))
                          }
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <TextArea label="Goals" value={goals} onChange={setGoals} rows={3} />
            <TextArea label="Other notes" value={comments} onChange={setComments} rows={3} />
          </Group>

          {accepting && (
            <FirstVisitGroup
              visit={{ ...visit, on: visitOn }}
              onChange={(patch) => setVisit((v) => ({ ...v, ...patch }))}
              choices={visitOptions}
              error={err}
            />
          )}

          <Group
            title="Clinical review"
            description="A reported risk needs a plan and a precaution before any therapist is matched."
          >
            {risk && (
              <p className="flex gap-2 text-small text-ink-700">
                <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
                Risk or behaviours of concern were reported. A missing answer is not proof there is
                no risk.
              </p>
            )}
            {!editsReview ? (
              <div className="flex flex-col gap-3 rounded-control border border-border bg-canvas px-4 py-3 text-small">
                {r.triage ? (
                  <>
                    <p>
                      <strong>{r.triage.decision}</strong> by {r.triage.byName},{" "}
                      {relativeTime(r.triage.at)}.
                    </p>
                    <p className="whitespace-pre-line text-ink-700">{r.triage.notes}</p>
                  </>
                ) : (
                  <p>
                    Waiting for a Clinical Lead to review. Only a Clinical Lead or Super Admin can
                    make this decision.
                  </p>
                )}
                {!r.triage && ["Submitted", "Under Admin Review"].includes(r.status) && (
                  <div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void act({ type: "to-triage", note: "" })}
                    >
                      <Send className="size-3.5" aria-hidden="true" />
                      Send to clinical review
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <Choice
                  label="Decision"
                  options={["Accepted", "More information", "Waitlisted", "Declined"] as const}
                  value={review.decision}
                  onChange={(decision) => setReview((v) => ({ ...v, decision }))}
                />
                <TextArea
                  label="Clinical review notes"
                  required
                  rows={3}
                  value={review.notes}
                  onChange={(notes) => setReview((v) => ({ ...v, notes }))}
                  error={err("clinicalReview.notes")}
                  placeholder="Why this decision: suitability, scope, anything the therapist should know"
                />
                {risk && review.decision === "Accepted" && (
                  <TextArea
                    label="How the risk will be managed"
                    required
                    rows={3}
                    value={review.riskAction}
                    onChange={(riskAction) => setReview((v) => ({ ...v, riskAction }))}
                    error={err("clinicalReview.riskAction")}
                  />
                )}
                {review.decision === "Accepted" && (
                  <TextArea
                    label="Precaution every therapist sees before visiting"
                    required={risk}
                    rows={2}
                    maxLength={1000}
                    value={review.precaution}
                    onChange={(precaution) => setReview((v) => ({ ...v, precaution }))}
                    error={err("clinicalReview.precaution")}
                  />
                )}
                <Signature
                  name={session.user?.name ?? "You"}
                  role="Clinical review"
                  when={r.triage ? `Last recorded ${relativeTime(r.triage.at)}` : "On accept"}
                  label="Decision by"
                />
              </div>
            )}
          </Group>

          <Group
            title="Funding check"
            description="Funding verified or a documented exception, the service agreement and consent."
          >
            <div className="flex flex-col gap-4">
              <Choice
                label="Funding"
                options={["Verified", "Exception"] as const}
                value={funding.verification}
                onChange={(verification) => setFunding((f) => ({ ...f, verification }))}
              />
              {funding.verification === "Exception" && (
                <TextArea
                  label="Documented exception"
                  required
                  rows={2}
                  value={funding.exceptionReason}
                  onChange={(exceptionReason) => setFunding((f) => ({ ...f, exceptionReason }))}
                  error={err("fundingCheck.exceptionReason")}
                />
              )}
              <Choice
                label="Service agreement"
                options={["Signed", "Sent", "Not required"] as const}
                value={funding.agreement}
                onChange={(agreement) => setFunding((f) => ({ ...f, agreement }))}
              />
              <Tick
                checked={funding.consentRecorded}
                onChange={(consentRecorded) => setFunding((f) => ({ ...f, consentRecorded }))}
              >
                The participant (or their authorised representative) has consented to the services
                and to information sharing with the care team.
              </Tick>
              <TextArea
                label="Notes"
                rows={2}
                value={funding.notes}
                onChange={(notes) => setFunding((f) => ({ ...f, notes }))}
              />
              <Field label="Service region for matching">
                <Select
                  aria-label="Service region for matching"
                  value={region}
                  onChange={(e) => setRegion(e.target.value as Region | "")}
                >
                  <option value="">Choose a region…</option>
                  {regions.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </Group>

          <Group
            title="Contacts"
            description="Who signs the service agreement, who takes booking calls, and the support coordinator."
          >
            {contacts.map((c, i) => {
              const patch = (part: Partial<IntakeContact>) =>
                setContacts((all) => all.map((x, j) => (j === i ? { ...x, ...part } : x)));
              return (
                <div
                  key={c.kind}
                  className="grid gap-3 rounded-card border border-border bg-surface p-3 md:grid-cols-4"
                >
                  <span className="text-small font-semibold text-ink-900 md:col-span-4">
                    {c.kind}
                  </span>
                  <Field label="Who they are">
                    <Select
                      aria-label={`${c.kind}: who they are`}
                      value={c.role}
                      onChange={(e) => patch({ role: e.target.value as IntakeContact["role"] })}
                    >
                      {contactRoles.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </Select>
                  </Field>
                  <TextField
                    label="Name"
                    value={c.name}
                    onChange={(v) => patch({ name: v })}
                    error={err(`contacts.${i}.name`)}
                  />
                  <TextField
                    label="Phone"
                    type="tel"
                    value={c.phone}
                    onChange={(v) => patch({ phone: v })}
                    error={err(`contacts.${i}.phone`)}
                  />
                  <TextField
                    label="Email"
                    type="email"
                    value={c.email}
                    onChange={(v) => patch({ email: v })}
                  />
                </div>
              );
            })}
          </Group>

          <Group
            title="More details"
            description="Pre-filled from the referral. Anything left off is saved as pending, and intake completes it later."
          >
            <div className="flex flex-col gap-3">
              {toggleSections
                .filter((s) => s !== "referral")
                .map((s) => {
                  const on = isOn(s);
                  const item = outcome.items[s];
                  const summary = on
                    ? "Saved with the patient"
                    : item?.state === "not-applicable"
                      ? `Not needed: ${item.reason || "reason to give"}`
                      : "Left off: intake completes it later";
                  const lock = locked.get(s);
                  const allowNa = !lock && (item?.state === "pending" || na[s] !== undefined);
                  return (
                    <div key={s} data-problem={problemsIn(s) ? "" : undefined} tabIndex={-1}>
                      <IntakeToggle
                        title={intakeSectionInfo[s].title}
                        on={on}
                        onToggle={() =>
                          setSections((all) => ({ ...all, [s]: { ...all[s], on: !all[s].on } }))
                        }
                        summary={summary}
                        problems={problemsIn(s)}
                        {...(lock ? { locked: lock } : {})}
                        {...(allowNa
                          ? {
                              notApplicable: na[s],
                              onNotApplicable: (reason: string | undefined) =>
                                setNa((all) => {
                                  const next = { ...all };
                                  if (reason === undefined) delete next[s];
                                  else next[s] = reason;
                                  return next;
                                }),
                            }
                          : {})}
                      >
                        <SectionBody
                          section={s}
                          values={sectionValues}
                          set={(path, value) =>
                            setSections((all) => ({
                              ...all,
                              [s]: {
                                ...all[s],
                                values: setPath(
                                  all[s].values as SectionValues[typeof s],
                                  path,
                                  value,
                                ),
                              },
                            }))
                          }
                          err={(path) => err(`sections.${s}.${path}`)}
                          today={today}
                        />
                      </IntakeToggle>
                    </div>
                  );
                })}
            </div>
          </Group>

          <Disclosure
            title="Referral as submitted"
            open={open === "submitted"}
            onToggle={() => setOpen(open === "submitted" ? null : "submitted")}
          >
            <ReferralContent r={r} />
          </Disclosure>
          <Disclosure
            title="Documents and requests"
            count={r.documents.length}
            open={open === "documents"}
            onToggle={() => setOpen(open === "documents" ? null : "documents")}
          >
            <ReferralDocuments r={r} busy={busy} act={act} onChanged={reload} />
            {r.infoRequests.length > 0 && (
              <Panel title="Requests for information">
                <ol className="flex flex-col gap-3">
                  {r.infoRequests.map((q) => (
                    <li key={q.id} className="text-small">
                      <p className="font-semibold">
                        {q.items.map((i) => i.label).join("; ") || "Question"}
                      </p>
                      <p className="text-caption text-ink-500">
                        {q.requestedBy} · {relativeTime(q.at)}
                      </p>
                      {q.answeredAt ? (
                        <p className="mt-1 rounded-control bg-healthy-bg px-3 py-2 whitespace-pre-line">
                          {q.answer || "Answered with documents."}
                        </p>
                      ) : (
                        <Tag tone="monitor">Waiting for the submitter</Tag>
                      )}
                    </li>
                  ))}
                </ol>
              </Panel>
            )}
          </Disclosure>
        </div>

        <aside
          aria-label="Before you accept"
          className="sticky bottom-0 -mx-1 flex flex-col gap-3 border-t border-border bg-canvas px-1 pt-4 pb-1 @4xl:top-0 @4xl:bottom-auto @4xl:col-span-4 @4xl:mx-0 @4xl:rounded-card @4xl:border @4xl:bg-surface @4xl:p-4"
        >
          <div className="hidden flex-col gap-3 @4xl:flex">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-small">
              <dt className="text-ink-500">Reference</dt>
              <dd className="font-mono">{r.reference}</dd>
              <dt className="text-ink-500">Status</dt>
              <dd>
                <ReferralStatusTag status={r.status} />
              </dd>
              <dt className="text-ink-500">From</dt>
              <dd>
                {r.data.submitter.name} ({r.data.submitter.role.toLowerCase()})
              </dd>
              <dt className="text-ink-500">Sent</dt>
              <dd>{shortDate(r.createdAt)}</dd>
            </dl>
            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <h3 className="label-caps text-ink-500">Before you accept</h3>
              <RuleMark />
            </div>
            {blockers.length === 0 ? (
              <p className="flex items-center gap-2 text-small text-healthy">
                <CircleCheck className="size-4 flex-none" aria-hidden="true" />
                Ready to accept.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {blockers.map((m) => (
                  <li key={m} className="flex items-start gap-2 text-small text-ink-700">
                    <Circle className="mt-0.5 size-3.5 flex-none text-ink-400" aria-hidden="true" />
                    {m}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {outcome.pending.length > 0 && (
            <p className="text-caption text-ink-500">
              Saved as pending for intake: {pendingSummary(outcome.pending).toLowerCase()}.
            </p>
          )}
          {tried && accepting && blockers.length > 0 && (
            <p role="alert" className="text-small font-medium text-over">
              {blockers.length === 1 ? "One thing needs" : `${blockers.length} things need`}{" "}
              attention before accepting.
            </p>
          )}
          {fail && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              {fail}
            </p>
          )}
          <Button
            variant={accepting ? "primary" : review.decision === "Declined" ? "danger" : "primary"}
            className="w-full"
            loading={busy}
            disabled={closed || (!accepting && !editsReview)}
            onClick={() => void submit()}
          >
            <UserRoundPlus className="size-4" aria-hidden="true" />
            {accepting ? "Accept referral" : reviewLabel[review.decision]}
          </Button>
          {!closed && (
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" onClick={() => setSheet("info")}>
                <Mail className="size-3.5" aria-hidden="true" />
                Request info
              </Button>
              {r.status !== "Waitlisted" && (
                <Button size="sm" variant="secondary" onClick={() => setSheet("waitlist")}>
                  <Hourglass className="size-3.5" aria-hidden="true" />
                  Waitlist
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSheet("decline")}>
                <XCircle className="size-3.5" aria-hidden="true" />
                Decline
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSheet("withdraw")}>
                <Undo2 className="size-3.5" aria-hidden="true" />
                Withdraw
              </Button>
            </div>
          )}
        </aside>
      </div>

      {sheet === "info" && (
        <RequestInfoSheet
          r={r}
          busy={busy}
          chosen={asked}
          setChosen={(update) => setAsked(update)}
          onClose={() => setSheet(null)}
          onSend={async (message) => {
            if (await act({ type: "request-info", items: asked, message })) {
              setSheet(null);
              onDone?.();
            }
          }}
        />
      )}
      {(sheet === "waitlist" || sheet === "decline" || sheet === "withdraw") && (
        <ReasonSheet
          kind={sheet}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={async (reason) => {
            if (await act({ type: sheet, reason })) {
              setSheet(null);
              onDone?.();
            }
          }}
        />
      )}
    </div>
  );
}

function Disclosure({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 text-left hover:border-border-strong"
      >
        <span className="min-w-0 flex-1 text-small font-semibold text-ink-900">
          {title}
          {count ? <span className="ml-2 font-normal text-ink-500">{count}</span> : null}
        </span>
        <ChevronDown
          className={cn("size-4 flex-none text-ink-500 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open && <div className="flex flex-col gap-4">{children}</div>}
    </section>
  );
}
