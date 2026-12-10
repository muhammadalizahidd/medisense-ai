"use client";

import { CalendarCheck2, Check, ShieldAlert, UserRound, UserRoundPlus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { RuleMark } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { SearchField } from "@/components/ui/search-field";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { Discipline } from "@/lib/live/catalogue";
import { api, ApiError, useResource, useToday } from "@/lib/live/client";
import {
  pendingSummary,
  reasonCodes,
  reasonLabel,
  safetyAlertLabel,
  safetyAlerts,
  urgencies,
  urgencyLabel,
  type AddPatientOnlyResult,
  type AddPatientResult,
  type BookingOptionsDto,
  type DuplicateDto,
  type PatientMatchDto,
  type ReasonCode,
  type SafetyAlert,
  type ToggleSection,
  type VisitPurpose,
} from "@/lib/live/intake";
import {
  addressNeeded,
  blankIntakeForm,
  consentNeeded,
  formFromReferral,
  formFunding,
  formFundingLabel,
  formSettingLabel,
  formSettings,
  hasAddress,
  intakeFormErrors,
  intakeTherapies,
  quickSuburbs,
  rankClinicians,
  regionForPostcode,
  therapyLabel,
  toAddRequest,
  toBookRequest,
  visitLate,
  type FormContext,
  type IntakeForm,
  type IntakeIntent,
} from "@/lib/live/intake-form";
import type { ReferralInput } from "@/lib/live/referral";
import { testPatients, type TestPatient } from "@/lib/live/test-patients";
import { slotLabel } from "@/lib/live/time";
import { AllTimes } from "../all-times";
import { DateField, TextField, Tick } from "../form-bits";
import { PatientFinder, SlotAlternatives } from "./form-parts";

/** Staff book through the care routes; a clinician through their own, limited to their patients. */
const PATHS = {
  admin: {
    book: "/api/care/patients/book",
    search: "/api/care/patients/search",
    openTimes: (id: string) => `/api/care/therapists/${id}/open-times?days=120`,
  },
  therapist: {
    book: "/api/me/book",
    search: "/api/me/book/patients",
    openTimes: () => "/api/me/book/open-times?days=120",
  },
} as const;
type Scope = keyof typeof PATHS;
const ADD_ENDPOINT = "/api/care/patients/add";
/** Free times are offered for an hour; the clinician's own length is set when they accept. */
const MINUTES = 60;

export type IntakeMode = "add" | "book";

/** The fields each numbered section holds, so the index can show where the problems are. */
const sectionFields: Record<SectionId, readonly string[]> = {
  patient: ["firstName", "lastName", "dateOfBirth", "mobile", "email", "clientId", "duplicates"],
  funding: ["funding", "emergencyName", "emergencyMobile", "referrerName"],
  need: ["discipline", "setting", "urgency", "reasonCode", "allergyNote"],
  address: ["street", "suburb", "postcode"],
  therapist: ["therapistId"],
  time: ["start", "urgencyNote"],
  consent: ["consentCare", "consentShare"],
};
type SectionId = "patient" | "funding" | "need" | "address" | "therapist" | "time" | "consent";
const sectionTitle: Record<SectionId, string> = {
  patient: "Patient",
  funding: "Funding and contact",
  need: "What they need",
  address: "Address",
  therapist: "Therapist",
  time: "Time",
  consent: "Consent",
};

const startForm = (fill: ReferralInput | undefined, prefill: Prefill | undefined): IntakeForm => {
  const base = blankIntakeForm();
  if (fill) return { ...base, ...formFromReferral(fill) };
  if (!prefill) return base;
  const discipline = intakeTherapies.find((d) => d === prefill.discipline);
  return {
    ...base,
    ...(discipline ? { discipline } : {}),
    ...(prefill.therapistId ? { therapistId: prefill.therapistId } : {}),
    ...(prefill.visitPurpose === "follow-up"
      ? { reasonCode: "follow-up" as const, urgency: "routine" as const }
      : {}),
  };
};

type Prefill = {
  discipline?: string;
  therapistId?: string;
  visitPurpose?: VisitPurpose;
  reason?: string;
  followUpOf?: string;
  after?: string;
};

/**
 * The one patient intake form: add a referral, add a patient, or book a visit. The same seven
 * sections each time (docs/intake-fields-plan.md). Anything intake doesn't ask here is saved as
 * pending, and finished later from Complete intake on the patient record.
 */
export function AddPatientForm({
  mode: openedAs,
  startWith = "existing",
  patient: given,
  scope = "admin",
  prefill,
  sectionsOn,
  fill,
  onDone,
  onAdded,
}: {
  /** `add`: a new patient, with an optional visit. `book`: a visit, for someone new or known. */
  mode: IntakeMode;
  /** When booking, which tab opens first. */
  startWith?: "new" | "existing";
  /** Opened from a patient's record: book for them straight away. */
  patient?: { id: string; name: string; mrn: string | null };
  /** A clinician booking for their own patient uses their own routes and sees only themselves. */
  scope?: Scope;
  /** From a sign-off (the follow-up keeps therapy and clinician) or a Calendar free time. */
  prefill?: Prefill;
  /** "referral" here opens the form as Add referral, where the referrer is required. */
  sectionsOn?: ToggleSection[];
  /** A referral read by the reader: the form opens filled with it, for staff to check. */
  fill?: ReferralInput;
  onDone?: (r: AddPatientResult) => void;
  /** Called instead of onDone when only a patient was added. */
  onAdded?: (r: AddPatientOnlyResult) => void;
}) {
  const intent: IntakeIntent =
    openedAs === "book"
      ? "book"
      : sectionsOn?.includes("referral") || fill
        ? "referral"
        : "patient";
  const paths = PATHS[scope];
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<"new" | "existing">(
    given || scope === "therapist" ? "existing" : intent === "book" ? startWith : "new",
  );
  const modeTabs = intent === "book" && !given && scope === "admin";
  const [bookNow, setBookNow] = useState(intent === "book");
  const book = intent === "book" || bookNow;
  const [patient, setPatient] = useState<PatientMatchDto | null>(null);
  const [f, setF] = useState<IntakeForm>(() => startForm(fill, prefill));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const [done, setDone] = useState<AddPatientResult | null>(null);
  const [added, setAdded] = useState<AddPatientOnlyResult | null>(null);
  const [dupes, setDupes] = useState<DuplicateDto[]>([]);
  const [dupeChoice, setDupeChoice] = useState<"open" | "different">("open");
  const [dupeNote, setDupeNote] = useState("");
  const [showAddress, setShowAddress] = useState(false);
  const today = useToday() ?? "";
  const options = useResource<BookingOptionsDto>(
    `${paths.book}?minutes=${MINUTES}${
      prefill?.after && prefill.therapistId
        ? `&therapistId=${prefill.therapistId}&after=${encodeURIComponent(prefill.after)}`
        : ""
    }`,
  );
  const existing = mode === "existing";
  const up = (patch: Partial<IntakeForm>) => setF((x) => ({ ...x, ...patch }));
  // Test patients not yet added; office staff only, and only while test accounts are shown.
  const unused = useResource<{ ids: string[] }>(
    scope === "admin" ? "/api/care/patients/test-patients" : null,
  );
  const freeTests = testPatients.filter((t) => unused.data?.ids.includes(t.id));
  const [testId, setTestId] = useState("");
  function fillTest(id: string) {
    const t = testPatients.find((x) => x.id === id);
    if (!t) return;
    setTestId(id);
    setF((x) => ({
      ...x,
      firstName: t.firstName,
      lastName: t.lastName,
      dateOfBirth: t.dateOfBirth,
      mobile: t.mobile,
      email: t.email,
      funding: t.funding,
      emergencyName: t.emergencyName,
      emergencyMobile: t.emergencyMobile,
      referrerName: t.referrerName,
      referrerPractice: t.referrerPractice,
      discipline: t.discipline,
      setting: t.setting,
      urgency: t.urgency,
      reasonCode: t.reasonCode,
      alerts: [...t.alerts],
      allergyNote: t.allergyNote,
      street: t.street,
      suburb: t.suburb,
      postcode: t.postcode,
      therapistId: "",
      start: "",
    }));
    setDupes([]);
    setDupeChoice("open");
    setDupeNote("");
    setTried(false);
  }

  // A patient handed in from their record is loaded in full, for what the record already holds.
  const givenId = given?.id;
  const givenQuery = given ? given.mrn || given.name : "";
  useEffect(() => {
    if (!givenId) return;
    api<PatientMatchDto[]>(`${paths.search}?q=${encodeURIComponent(givenQuery)}`)
      .then((found) => setPatient(found.find((p) => p.id === givenId) ?? null))
      .catch(() => setPatient(null));
  }, [givenId, givenQuery, paths.search]);

  // From the Calendar: once the free times load, take the clinician's first one from that moment.
  const [afterDone, setAfterDone] = useState(!prefill?.after);
  const [afterMissed, setAfterMissed] = useState(false);
  if (!afterDone && options.data) {
    setAfterDone(true);
    const after = prefill?.after ?? "";
    const c = options.data.clinicians.find((x) => x.id === prefill?.therapistId);
    const slot = c?.slots.find((x) => {
      const gap = Date.parse(x) - Date.parse(after);
      return gap >= 0 && gap < 12 * 3_600_000;
    });
    if (c) {
      const discipline = intakeTherapies.find((d) => d === c.discipline);
      setF((x) => ({ ...x, ...(discipline ? { discipline } : {}), start: slot ?? "" }));
    }
    if (!slot) setAfterMissed(true);
  }
  // A clinician booking for themselves is the only clinician offered, so they are already chosen.
  const only = scope === "therapist" ? options.data?.clinicians[0] : undefined;
  if (only && f.therapistId !== only.id) {
    setF((x) => ({ ...x, therapistId: only.id, discipline: only.discipline }));
  }

  const ctx: FormContext = {
    intent,
    mode,
    book,
    today,
    now: new Date(),
    onRecord: existing ? (patient?.onRecord ?? []) : [],
    clinicSite: Boolean(options.data?.settings.clinicSite?.name.trim()),
  };
  const errors = ((): Record<string, string> => {
    const found = intakeFormErrors(f, ctx);
    if (existing && !patient) found.clientId = "Choose the patient";
    if (!existing && dupes.length && dupeChoice === "open") {
      found.duplicates = "Check the possible match before adding a new patient";
    }
    if (!existing && dupes.length && dupeChoice === "different" && !dupeNote.trim()) {
      found.duplicates = "Say how you know they're a different person";
    }
    return found;
  })();
  const err = (k: string) => (tried ? errors[k] : undefined);

  // Possible duplicates are checked once enough of the identity is typed.
  const probe =
    !existing &&
    f.lastName.trim().length >= 2 &&
    (f.dateOfBirth || f.mobile.replace(/\D/g, "").length >= 8 || f.email.includes("@"))
      ? JSON.stringify({
          firstName: f.firstName,
          lastName: f.lastName,
          dateOfBirth: f.dateOfBirth,
          email: f.email,
          phone: f.mobile,
        })
      : null;
  useEffect(() => {
    if (!probe) return undefined;
    const timer = setTimeout(() => {
      api<DuplicateDto[]>("/api/care/patients/duplicates", { body: JSON.parse(probe) as unknown })
        .then((found) => {
          setDupes(found);
          if (!found.length) setDupeChoice("open");
        })
        .catch(() => setDupes([]));
    }, 500);
    return () => clearTimeout(timer);
  }, [probe]);

  async function choosePatient(id: string, q: string) {
    const found = await api<PatientMatchDto[]>(`${paths.search}?q=${encodeURIComponent(q)}`).catch(
      () => [],
    );
    const match = found.find((p) => p.id === id);
    if (!match) {
      toast("Couldn't open that patient", { tone: "error", detail: "Find them by name instead." });
    }
    setMode("existing");
    setPatient(match ?? null);
    setDupes([]);
  }

  function reset() {
    setKey(crypto.randomUUID());
    setF(startForm(undefined, prefill));
    if (!given) setPatient(null);
    setTried(false);
    setDone(null);
    setAdded(null);
    setDupes([]);
    setDupeChoice("open");
    setDupeNote("");
    setShowAddress(false);
    setTestId("");
    options.reload();
    unused.reload();
  }

  /** After adding with no visit: book one for the same patient, keeping what they need. */
  async function bookForAdded(a: AddPatientOnlyResult) {
    setAdded(null);
    setKey(crypto.randomUUID());
    setBookNow(true);
    setTried(false);
    await choosePatient(a.clientId, a.mrn);
  }

  const chosenOf = () => options.data?.clinicians.find((c) => c.id === f.therapistId) ?? null;

  async function save() {
    setTried(true);
    setServerError(null);
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(
          '[data-add-patient] [aria-invalid="true"], [data-add-patient] [data-problem]',
        );
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        el?.focus({ preventScroll: true });
      });
      return;
    }
    setBusy(true);
    const duplicateNote = dupeChoice === "different" ? dupeNote.trim() : "";
    try {
      if (!book) {
        const a = await api<AddPatientOnlyResult>(ADD_ENDPOINT, {
          body: toAddRequest(f, ctx, duplicateNote),
        });
        setAdded(a);
        toast(intent === "referral" ? "Referral added" : "Patient added", {
          tone: "success",
          detail: a.summary,
        });
        onAdded?.(a);
        unused.reload();
        return;
      }
      const r = await api<AddPatientResult>(paths.book, {
        body: toBookRequest(f, ctx, {
          idempotencyKey: key,
          duplicateNote,
          minutes: MINUTES,
          ...(existing && patient
            ? {
                clientId: patient.id,
                patient: { firstName: patient.firstName, lastName: patient.lastName },
              }
            : {}),
          ...(prefill?.followUpOf ? { followUpOf: prefill.followUpOf } : {}),
        }),
      });
      setDone(r);
      toast(r.replayed ? "Already booked" : "Visit booked", { tone: "success", detail: r.summary });
      onDone?.(r);
      unused.reload();
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "That didn't save. Try again.");
      // A time taken meanwhile offers the next free ones, once the fresh times have loaded.
      if (e instanceof ApiError && e.status === 409 && /just taken/.test(e.message)) {
        setTaken(f.therapistId);
        up({ start: "" });
        options.reload();
      }
    } finally {
      setBusy(false);
    }
  }

  if (added) {
    return (
      <Done
        icon={<UserRoundPlus className="size-6" aria-hidden="true" />}
        title={intent === "referral" ? "Referral and patient added" : "Patient added"}
        summary={added.summary}
        codes={[added.mrn]}
        pending={added.pending}
      >
        <Button size="sm" onClick={() => void bookForAdded(added)}>
          <CalendarCheck2 className="size-4" aria-hidden="true" />
          Book a visit
        </Button>
        <ButtonLink size="sm" variant="ghost" href={`/care/${added.clientId}`}>
          Open patient record
        </ButtonLink>
        <Button size="sm" variant="ghost" onClick={reset}>
          Add another
        </Button>
      </Done>
    );
  }
  if (done) {
    return (
      <Done
        icon={<CalendarCheck2 className="size-6" aria-hidden="true" />}
        title={done.replayed ? "This visit was already booked" : "Visit booked"}
        summary={done.summary}
        codes={[done.ref, ...(done.mrn ? [done.mrn] : [])]}
        pending={done.pending}
      >
        <ButtonLink size="sm" href={`/care/${done.clientId}`}>
          Open patient record
        </ButtonLink>
        <ButtonLink size="sm" variant="ghost" href="/care/schedule">
          See it on the schedule
        </ButtonLink>
        <Button size="sm" variant="ghost" onClick={reset}>
          Book another visit
        </Button>
      </Done>
    );
  }

  // Which numbered sections this opening shows, in order.
  const shown: SectionId[] = [
    "patient",
    ...(existing ? [] : (["funding"] as const)),
    "need",
    ...(!existing || addressNeeded(f, ctx) ? (["address"] as const) : []),
    ...(book ? (["therapist", "time"] as const) : []),
    ...(consentNeeded(ctx) ? (["consent"] as const) : []),
  ];
  const number = (s: SectionId) => shown.indexOf(s) + 1;
  const problemsIn = (s: SectionId) =>
    tried ? sectionFields[s].filter((k) => errors[k]).length : 0;
  const errorCount = Object.keys(errors).length;
  const chosen = chosenOf();
  const late = book && visitLate(f.start, f.urgency, new Date());
  const addressOpen = addressNeeded(f, ctx) || showAddress || hasAddress(f) || !f.setting;

  return (
    <div className="@container" data-add-patient>
      <div className="grid gap-6 @4xl:grid-cols-[11rem_minmax(0,1fr)]">
        <SectionIndex
          items={shown.map((s) => ({
            id: s,
            n: number(s),
            title: sectionTitle[s],
            problems: problemsIn(s),
            // Ticked only once the answers have been checked, so empty sections don't look done.
            done: tried && sectionFields[s].every((k) => !errors[k]),
          }))}
        />
        <div className="flex min-w-0 flex-col gap-5">
          {modeTabs && (
            <div
              role="tablist"
              aria-label="Who the visit is for"
              className="grid grid-cols-2 gap-1 rounded-card border border-border bg-sunken p-1"
            >
              {(
                [
                  ["new", "New patient", UserRoundPlus],
                  ["existing", "Existing patient", UserRound],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => setMode(id)}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-control px-3 py-1.5 text-small font-semibold transition-colors duration-140",
                    mode === id
                      ? "bg-surface text-ink-900 ring-1 ring-border"
                      : "text-ink-500 hover:text-ink-900",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}

          {!existing && freeTests.length > 0 && (
            <TestPatientPicker free={freeTests} chosen={testId} onPick={fillTest} />
          )}

          <Section id="patient" n={number("patient")} title="Patient">
            {given && !patient ? (
              <div
                className="h-14 animate-pulse rounded-control bg-sunken"
                aria-label={`Loading ${given.name}`}
              />
            ) : existing ? (
              <div className="flex flex-col gap-3">
                <PatientFinder
                  patient={patient}
                  onPick={setPatient}
                  error={err("clientId")}
                  locked={Boolean(given)}
                  searchPath={paths.search}
                />
                {patient && patient.alerts.length > 0 && <AlertsLine alerts={patient.alerts} />}
              </div>
            ) : (
              <div className="grid gap-4 @lg:grid-cols-2">
                <TextField
                  label="First name"
                  required
                  value={f.firstName}
                  onChange={(v) => up({ firstName: v })}
                  error={err("firstName")}
                  autoComplete="given-name"
                />
                <TextField
                  label="Last name"
                  required
                  value={f.lastName}
                  onChange={(v) => up({ lastName: v })}
                  error={err("lastName")}
                  autoComplete="family-name"
                />
                <DateField
                  label="Date of birth"
                  required
                  value={f.dateOfBirth}
                  onChange={(v) => up({ dateOfBirth: v })}
                  error={err("dateOfBirth")}
                />
                <TextField
                  label="Mobile"
                  type="tel"
                  required
                  value={f.mobile}
                  onChange={(v) => up({ mobile: v })}
                  error={err("mobile")}
                  placeholder="04xx xxx xxx"
                  autoComplete="tel"
                />
                <div className="@lg:col-span-2">
                  <TextField
                    label="Email"
                    type="email"
                    value={f.email}
                    onChange={(v) => up({ email: v })}
                    error={err("email")}
                    autoComplete="email"
                  />
                </div>
              </div>
            )}
            {!existing && dupes.length > 0 && (
              <Duplicates
                dupes={dupes}
                choice={dupeChoice}
                note={dupeNote}
                error={err("duplicates")}
                canUse={book}
                onUse={(d) => void choosePatient(d.id, d.name)}
                onDifferent={() => setDupeChoice("different")}
                onNote={setDupeNote}
              />
            )}
          </Section>

          {!existing && (
            <Section id="funding" n={number("funding")} title="Funding and contact">
              <div className="flex flex-col gap-4">
                <PillGroup
                  label="Funding"
                  options={formFunding.map((x) => [x, formFundingLabel[x]] as const)}
                  value={f.funding}
                  onChange={(v) => up({ funding: v })}
                  error={err("funding")}
                  hint={
                    f.funding === "NDIS"
                      ? "The NDIS number and plan details are left for intake to confirm."
                      : undefined
                  }
                />
                <fieldset className="grid gap-4 @lg:grid-cols-2">
                  <legend className="mb-1.5 text-caption font-semibold text-ink-700">
                    Emergency contact
                  </legend>
                  <TextField
                    label="Name"
                    value={f.emergencyName}
                    onChange={(v) => up({ emergencyName: v })}
                    error={err("emergencyName")}
                  />
                  <TextField
                    label="Mobile"
                    type="tel"
                    value={f.emergencyMobile}
                    onChange={(v) => up({ emergencyMobile: v })}
                    error={err("emergencyMobile")}
                    placeholder="04xx xxx xxx"
                  />
                </fieldset>
                <fieldset className="grid gap-4 @lg:grid-cols-2">
                  <legend className="mb-1.5 text-caption font-semibold text-ink-700">
                    Referrer name and practice{intent === "referral" ? "" : " (optional)"}
                  </legend>
                  <TextField
                    label="Referrer name"
                    required={intent === "referral"}
                    value={f.referrerName}
                    onChange={(v) => up({ referrerName: v })}
                    error={err("referrerName")}
                    placeholder="Dr Ana Lee"
                  />
                  <TextField
                    label="Practice"
                    value={f.referrerPractice}
                    onChange={(v) => up({ referrerPractice: v })}
                    placeholder="Toowong Family Practice"
                  />
                </fieldset>
              </div>
            </Section>
          )}

          <Section id="need" n={number("need")} title="What they need">
            <div className="flex flex-col gap-4">
              {scope === "therapist" ? (
                <p className="text-small text-ink-700">
                  Therapy: {f.discipline ? therapyLabel(f.discipline) : "loading…"}
                </p>
              ) : (
                <PillGroup
                  label="Therapy"
                  options={intakeTherapies.map((d) => [d, therapyLabel(d)] as const)}
                  value={f.discipline}
                  onChange={(v: Discipline) => {
                    if (v !== f.discipline && f.therapistId) {
                      toast("Therapist and time cleared", {
                        detail: "Choose them again for the new therapy.",
                      });
                    }
                    up({ discipline: v, therapistId: "", start: "" });
                  }}
                  error={err("discipline")}
                />
              )}
              <PillGroup
                label="Where"
                options={formSettings.map((s) => [s, formSettingLabel[s]] as const)}
                value={f.setting}
                onChange={(v) => up({ setting: v })}
                error={err("setting")}
                disabled={options.data && !ctx.clinicSite ? ["clinic"] : []}
                hint={
                  f.setting === "clinic" && ctx.clinicSite
                    ? `At ${options.data?.settings.clinicSite?.name ?? "the clinic"}.`
                    : f.setting === "telehealth"
                      ? "The joining link is sent by text once the visit is booked."
                      : options.data && !ctx.clinicSite
                        ? "Clinic visits open once a clinic site is set in the intake rules."
                        : undefined
                }
              />
              <PillGroup
                label="How soon"
                options={urgencies.map((u) => [u, urgencyLabel[u]] as const)}
                value={f.urgency}
                onChange={(v) => up({ urgency: v })}
                error={err("urgency")}
              />
              <PillGroup
                label="Reason"
                options={reasonCodes.map((r) => [r, reasonLabel[r]] as const)}
                value={f.reasonCode}
                onChange={(v: ReasonCode) => up({ reasonCode: v })}
                error={err("reasonCode")}
              />
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-semibold text-ink-700">
                  Safety alerts (optional)
                </span>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Safety alerts">
                  {safetyAlerts.map((a) => {
                    const on = f.alerts.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          up({ alerts: on ? f.alerts.filter((x) => x !== a) : [...f.alerts, a] })
                        }
                        className={cn(
                          "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
                          on
                            ? "border-over bg-over-bg font-semibold text-over"
                            : "border-border-strong bg-surface text-ink-900 hover:border-over",
                        )}
                      >
                        {on && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                        {safetyAlertLabel[a]}
                      </button>
                    );
                  })}
                </div>
                <span className="text-caption text-ink-500">
                  Every visiting therapist sees these before the visit.
                </span>
                {f.alerts.includes("allergies") && (
                  <TextField
                    label="What they're allergic to"
                    required
                    value={f.allergyNote}
                    onChange={(v) => up({ allergyNote: v })}
                    error={err("allergyNote")}
                    placeholder="Penicillin"
                  />
                )}
              </div>
            </div>
          </Section>

          {shown.includes("address") && (
            <Section
              id="address"
              n={number("address")}
              title="Address"
              note={addressNeeded(f, ctx) ? "Needed for a home visit." : "Optional."}
            >
              {addressOpen ? (
                <div className="grid gap-4 @lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <div className="@lg:col-span-2">
                    <TextField
                      label="Street address"
                      required={addressNeeded(f, ctx)}
                      value={f.street}
                      onChange={(v) => up({ street: v })}
                      error={err("street")}
                      placeholder="12 Example St"
                      autoComplete="street-address"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 @lg:col-span-2">
                    <span className="text-caption font-semibold text-ink-700">Suburb</span>
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-label="Common suburbs"
                    >
                      {quickSuburbs.map(([name, postcode]) => (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={f.suburb === name}
                          onClick={() => up({ suburb: name, postcode })}
                          className={cn(
                            "h-8 cursor-pointer rounded-full border px-3 text-small transition-colors duration-140",
                            f.suburb === name
                              ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                              : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
                          )}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <TextField
                    label="Suburb"
                    required={addressNeeded(f, ctx)}
                    value={f.suburb}
                    onChange={(v) => up({ suburb: v })}
                    error={err("suburb")}
                  />
                  <TextField
                    label="Postcode"
                    required={addressNeeded(f, ctx)}
                    value={f.postcode}
                    onChange={(v) => up({ postcode: v.replace(/\D/g, "").slice(0, 4) })}
                    error={err("postcode")}
                    placeholder="4000"
                  />
                </div>
              ) : (
                <p className="text-small text-ink-500">
                  Not needed for a {f.setting === "clinic" ? "clinic" : "telehealth"} visit. Left
                  for intake to add.{" "}
                  <button
                    type="button"
                    onClick={() => setShowAddress(true)}
                    className="cursor-pointer font-semibold text-accent"
                  >
                    Add it now
                  </button>
                </p>
              )}
            </Section>
          )}

          {intent !== "book" && (
            <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-small font-semibold text-ink-900">
                  Book a visit now
                </span>
                <span className="block text-caption text-ink-500">
                  {bookNow
                    ? "Choose a therapist and a time below."
                    : "You can book later from the patient's record or the Schedule. What they need waits for a therapist."}
                </span>
              </span>
              <Switch
                on={bookNow}
                label="Book a visit now"
                onToggle={() => setBookNow((v) => !v)}
              />
            </div>
          )}

          {book && (
            <Section id="therapist" n={number("therapist")} title="Therapist">
              <TherapistPicker
                loading={!options.data}
                error={options.error}
                onRetry={options.reload}
                clinicians={options.data?.clinicians ?? []}
                discipline={f.discipline}
                therapistId={f.therapistId}
                region={
                  regionForPostcode(f.postcode) ?? (existing ? (patient?.region ?? null) : null)
                }
                urgency={f.urgency}
                seenBy={existing ? (patient?.therapistIds ?? []) : []}
                onPick={(id) => up({ therapistId: id, start: "" })}
                problem={err("therapistId")}
              />
            </Section>
          )}

          {book && (
            <Section id="time" n={number("time")} title="Time">
              {!chosen ? (
                <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
                  Choose a therapist first.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {chosen.slots.length === 0 ? (
                    <p className="text-small text-ink-500">
                      No free hour in the next two weeks. Look further ahead below, or choose
                      another therapist.
                    </p>
                  ) : (
                    <div
                      className="grid grid-cols-2 gap-1.5 @lg:grid-cols-4"
                      role="radiogroup"
                      aria-label="Free times"
                      aria-invalid={Boolean(err("start"))}
                    >
                      {chosen.slots.map((s) => (
                        <button
                          key={s}
                          type="button"
                          role="radio"
                          aria-checked={f.start === s}
                          onClick={() => {
                            setAfterMissed(false);
                            up({ start: s });
                          }}
                          className={cn(
                            "cursor-pointer rounded-control border px-2 py-2 text-caption font-semibold",
                            f.start === s
                              ? "border-accent-fill bg-accent-fill text-on-accent"
                              : "border-border bg-surface text-ink-900 hover:border-accent-fill",
                          )}
                        >
                          {slotLabel(s)}
                        </button>
                      ))}
                    </div>
                  )}
                  <AllTimes
                    endpoint={paths.openTimes(chosen.id)}
                    therapistId={chosen.id}
                    therapistName={chosen.name}
                    selected={f.start}
                    onPick={(s) => up({ start: s })}
                  />
                  {err("start") && (
                    <p className="text-caption font-medium text-over">{err("start")}</p>
                  )}
                  {afterMissed && prefill?.after && !f.start && (
                    <p role="status" className="text-caption text-ink-500">
                      No free time with this therapist from {slotLabel(prefill.after)} that day.
                    </p>
                  )}
                  {late && f.urgency && (
                    <div className="rounded-control border border-watch bg-watch-bg p-3">
                      <p className="text-small font-semibold text-watch">
                        Later than {urgencyLabel[f.urgency].toLowerCase()} allows
                      </p>
                      <TextField
                        label="Why this time"
                        required
                        value={f.urgencyNote}
                        onChange={(v) => up({ urgencyNote: v })}
                        error={err("urgencyNote")}
                        placeholder="Only time the family can be there"
                      />
                    </div>
                  )}
                </div>
              )}
            </Section>
          )}

          {shown.includes("consent") && (
            <Section id="consent" n={number("consent")} title="Consent">
              <div className="flex flex-col gap-2">
                <Tick
                  checked={f.consentCare}
                  onChange={(v) => up({ consentCare: v })}
                  error={err("consentCare")}
                >
                  The patient agrees to this care and to a clinical record being kept.
                </Tick>
                <Tick
                  checked={f.consentShare}
                  onChange={(v) => up({ consentShare: v })}
                  error={err("consentShare")}
                >
                  The patient agrees to share these details with the therapist and funder.
                </Tick>
              </div>
            </Section>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-4">
            {tried && errorCount > 0 && (
              <div role="alert" className="text-small text-over">
                <p className="font-medium">
                  {errorCount === 1 ? "One answer needs" : `${errorCount} answers need`} attention.
                </p>
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {shown
                    .filter((s) => problemsIn(s) > 0)
                    .map((s) => (
                      <li key={s}>
                        <a href={`#intake-${s}`} className="font-semibold underline">
                          {sectionTitle[s]}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {serverError && (
              <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
                {serverError}
              </p>
            )}
            {book && taken && options.data && (
              <SlotAlternatives
                clinicians={options.data.clinicians}
                therapistId={taken}
                discipline={f.discipline}
                onPick={(therapistId, start) => {
                  up({ therapistId, start });
                  setTaken(null);
                  setServerError(null);
                }}
              />
            )}
            {book && chosen && f.start && (
              <p className="text-small text-ink-700">
                {existing
                  ? (patient?.name ?? "The patient")
                  : `${f.firstName} ${f.lastName}`.trim() || "The patient"}{" "}
                with {chosen.name}, {slotLabel(f.start)},{" "}
                {f.setting ? formSettingLabel[f.setting].toLowerCase() : ""}.
              </p>
            )}
            <Button
              variant="primary"
              className="w-full"
              disabled={busy || (book && !options.data)}
              onClick={() => void save()}
            >
              {book ? (
                <CalendarCheck2 className="size-4" aria-hidden="true" />
              ) : (
                <UserRoundPlus className="size-4" aria-hidden="true" />
              )}
              {busy
                ? "Saving…"
                : !book
                  ? intent === "referral"
                    ? "Add referral"
                    : "Add patient"
                  : existing
                    ? "Book visit"
                    : intent === "referral"
                      ? "Add referral and book"
                      : "Add patient and book"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ parts */

/**
 * Fills the form with one of the twenty test patients. Each is a different person, so none trips
 * the duplicate check; once one is added it leaves the list.
 */
function TestPatientPicker({
  free,
  chosen,
  onPick,
}: {
  free: readonly TestPatient[];
  chosen: string;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-2 text-left"
      >
        <span className="rounded-tag border border-border-strong px-1.5 text-caption font-semibold text-ink-700">
          Testing
        </span>
        <span className="min-w-0 flex-1 text-small font-semibold text-ink-900">
          Fill in a test patient
        </span>
        <span className="text-caption text-ink-500">{free.length} of 20 left</span>
      </button>
      {open && (
        <div
          role="radiogroup"
          aria-label="Test patients"
          className="mt-3 grid max-h-64 gap-1.5 overflow-y-auto overscroll-contain @lg:grid-cols-2"
        >
          {free.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={chosen === t.id}
              onClick={() => {
                onPick(t.id);
                setOpen(false);
              }}
              className={cn(
                "flex cursor-pointer flex-col rounded-control border px-3 py-2 text-left transition-colors duration-140",
                chosen === t.id
                  ? "border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:border-accent-fill",
              )}
            >
              <span className="text-small font-semibold text-ink-900">
                {t.firstName} {t.lastName}
              </span>
              <span className="text-caption text-ink-500">
                {t.discipline ? therapyLabel(t.discipline) : ""} ·{" "}
                {t.funding ? formFundingLabel[t.funding] : ""} ·{" "}
                {t.setting ? formSettingLabel[t.setting] : ""}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Section({
  id,
  n,
  title,
  note,
  children,
}: {
  id: SectionId;
  n: number;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`intake-${id}`}
      aria-labelledby={`intake-${id}-title`}
      className="flex scroll-mt-24 flex-col gap-4 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-baseline gap-3">
        <span className="flex size-7 flex-none items-center justify-center rounded-full bg-sunken text-caption font-semibold text-ink-700">
          {n}
        </span>
        <h3 id={`intake-${id}-title`} className="text-section font-semibold text-ink-900">
          {title}
        </h3>
        {note && <span className="text-caption text-ink-500">{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** The numbered sections beside the form on wide screens: jump to one, see what's left. */
function SectionIndex({
  items,
}: {
  items: { id: SectionId; n: number; title: string; problems: number; done: boolean }[];
}) {
  return (
    <nav aria-label="Form sections" className="hidden @4xl:block">
      <ol className="sticky top-4 flex flex-col gap-1">
        {items.map((s) => (
          <li key={s.id}>
            <a
              href={`#intake-${s.id}`}
              className="flex items-center gap-2 rounded-control px-2 py-1.5 text-small text-ink-700 hover:bg-sunken"
            >
              <span
                className={cn(
                  "flex size-6 flex-none items-center justify-center rounded-full text-caption font-semibold",
                  s.problems
                    ? "bg-over-bg text-over"
                    : s.done
                      ? "bg-healthy-bg text-healthy"
                      : "bg-sunken text-ink-500",
                )}
              >
                {s.problems ? (
                  "!"
                ) : s.done ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  s.n
                )}
              </span>
              <span className="truncate">{s.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** One answer from a short list, as pills, with its error under it. */
function PillGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  hint,
  disabled = [],
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string | undefined;
  hint?: string | undefined;
  /** Options that can't be chosen now; the hint says why. */
  disabled?: readonly T[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        aria-invalid={Boolean(error)}
        className="flex flex-wrap gap-1.5"
      >
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            disabled={disabled.includes(id)}
            onClick={() => onChange(id)}
            className={cn(
              "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
              disabled.includes(id)
                ? "cursor-not-allowed border-border bg-sunken text-ink-500 active:scale-100"
                : value === id
                  ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                  : error
                    ? "border-over bg-surface text-ink-900 hover:bg-accent-tint"
                    : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
            )}
          >
            {value === id && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
            {text}
          </button>
        ))}
      </div>
      {error ? (
        <span className="text-caption font-medium text-over">{error}</span>
      ) : (
        hint && <span className="text-caption text-ink-500">{hint}</span>
      )}
    </div>
  );
}

function AlertsLine({ alerts }: { alerts: readonly SafetyAlert[] }) {
  return (
    <p className="flex items-center gap-2 rounded-control border border-over bg-over-bg px-3 py-2 text-small text-over">
      <ShieldAlert className="size-4 flex-none" aria-hidden="true" />
      <span>
        <span className="font-semibold">Alerts: </span>
        {alerts.map((a) => safetyAlertLabel[a]).join(" · ")}
      </span>
    </p>
  );
}

function Duplicates({
  dupes,
  choice,
  note,
  error,
  canUse,
  onUse,
  onDifferent,
  onNote,
}: {
  dupes: DuplicateDto[];
  choice: "open" | "different";
  note: string;
  error?: string | undefined;
  canUse: boolean;
  onUse: (d: DuplicateDto) => void;
  onDifferent: () => void;
  onNote: (v: string) => void;
}) {
  return (
    <div
      data-problem={error ? "" : undefined}
      tabIndex={-1}
      className={cn("rounded-card border bg-watch-bg p-4", error ? "border-over" : "border-watch")}
    >
      <p className="text-small font-semibold text-watch">
        {dupes.length === 1
          ? "This may be a patient we already have"
          : "These may be patients we already have"}
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {dupes.map((d) => (
          <li
            key={d.id}
            className="flex flex-wrap items-center gap-2 rounded-control bg-surface px-3 py-2"
          >
            <span className="min-w-0 flex-1 text-small">
              <span className="font-semibold text-ink-900">{d.name}</span>
              <span className="text-ink-500"> · {d.why}</span>
            </span>
            {canUse ? (
              <Button size="sm" onClick={() => onUse(d)}>
                Use this patient
              </Button>
            ) : (
              <ButtonLink size="sm" href={`/care/${d.id}`}>
                Open this patient
              </ButtonLink>
            )}
          </li>
        ))}
      </ul>
      {choice === "open" ? (
        <button
          type="button"
          onClick={onDifferent}
          className="mt-2 cursor-pointer text-caption font-semibold text-accent"
        >
          They&apos;re a different person
        </button>
      ) : (
        <div className="mt-3">
          <TextField
            label="How you know they're a different person"
            required
            value={note}
            onChange={onNote}
            placeholder="Different date of birth confirmed with the caller"
          />
        </div>
      )}
      {error && <p className="mt-2 text-caption font-medium text-over">{error}</p>}
    </div>
  );
}

/**
 * Therapists for the chosen therapy. Search narrows by name or region; Auto-match orders them by
 * the matching rules and shows why. Neither picks: the person chooses.
 */
function TherapistPicker({
  loading,
  error,
  onRetry,
  clinicians,
  discipline,
  therapistId,
  region,
  urgency,
  seenBy,
  onPick,
  problem,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  clinicians: BookingOptionsDto["clinicians"];
  discipline: string;
  therapistId: string;
  region: string | null;
  urgency: IntakeForm["urgency"];
  seenBy: readonly string[];
  onPick: (id: string) => void;
  problem?: string | undefined;
}) {
  const [q, setQ] = useState("");
  const [auto, setAuto] = useState(false);
  if (!discipline) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-small text-ink-700">Pick the therapy first.</p>
        <p
          className={cn(
            "rounded-control border border-dashed p-3 text-small text-ink-500",
            problem ? "border-over" : "border-border",
          )}
        >
          Choose the therapy above and the matching therapists appear here.
        </p>
      </div>
    );
  }
  if (loading) {
    return error ? (
      <p className="text-small text-ink-500">
        Couldn&apos;t load therapists and free times.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent"
          onClick={onRetry}
        >
          Retry
        </button>
      </p>
    ) : (
      <div className="h-32 animate-pulse rounded-card bg-sunken" />
    );
  }
  const ranked = rankClinicians(clinicians, {
    discipline,
    region,
    urgency,
    now: new Date(),
    seenBy,
  });
  const list = auto
    ? ranked
    : [...ranked].sort((a, b) => a.clinician.name.localeCompare(b.clinician.name));
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? list.filter(
        (r) =>
          r.clinician.id === therapistId ||
          `${r.clinician.name} ${r.clinician.region}`.toLowerCase().includes(needle),
      )
    : list;
  const best = ranked[0]?.clinician.id;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <SearchField
            label="Search therapists"
            placeholder="Search by name or region"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full"
          />
        </div>
        <Button
          variant={auto ? "primary" : "secondary"}
          aria-pressed={auto}
          onClick={() => setAuto((v) => !v)}
        >
          Auto-match
        </Button>
      </div>
      {auto && (
        <p className="flex flex-wrap items-center gap-2 text-caption text-ink-500">
          <RuleMark>Rule</RuleMark>
          Ordered by who already sees them, region, caseload and the first free time. You choose.
        </p>
      )}
      <div
        className="grid max-h-[24rem] gap-1.5 overflow-y-auto overscroll-contain pr-1"
        role="radiogroup"
        aria-label="Therapist"
        aria-invalid={Boolean(problem)}
      >
        {shown.map(({ clinician: c, reasons }) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={therapistId === c.id}
            onClick={() => onPick(c.id)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-left transition-colors duration-140",
              therapistId === c.id
                ? "border-accent-fill bg-accent-tint"
                : "border-border bg-surface hover:border-accent-fill",
            )}
          >
            <Avatar name={c.name} kind="staff" size={30} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-small font-semibold text-ink-900">{c.name}</span>
                {auto && c.id === best && <Tag tone="healthy">Suggested</Tag>}
              </span>
              <span className="block truncate text-caption text-ink-500">{c.region}</span>
              {auto && reasons.length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {reasons.map((r) => (
                    <span
                      key={r.label}
                      className={cn(
                        "rounded-tag border px-1.5 text-caption",
                        r.tone === "good"
                          ? "border-border-strong text-ink-700"
                          : "border-watch text-watch",
                      )}
                    >
                      {r.label}
                    </span>
                  ))}
                </span>
              )}
            </span>
            <span className="text-caption font-semibold text-accent">
              {c.slots[0] ? `Next ${slotLabel(c.slots[0]).split(",")[0]}` : "No free times"}
            </span>
          </button>
        ))}
        {ranked.length === 0 && (
          <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
            No {therapyLabel(discipline).toLowerCase()} therapist is working at the moment.
          </p>
        )}
        {ranked.length > 0 && shown.length === 0 && (
          <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
            No therapist matches &quot;{q.trim()}&quot;.
          </p>
        )}
      </div>
      {problem && <p className="text-caption font-medium text-over">{problem}</p>}
    </div>
  );
}

function Done({
  icon,
  title,
  summary,
  codes,
  pending,
  children,
}: {
  icon: ReactNode;
  title: string;
  summary: string;
  codes: string[];
  pending: AddPatientResult["pending"];
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-6 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-healthy-bg text-healthy">
        {icon}
      </span>
      <p className="text-section font-semibold text-ink-900">{title}</p>
      <p className="text-small text-ink-700">{summary}</p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {codes.map((c) => (
          <span
            key={c}
            className="rounded-tag border border-border-strong px-2 py-0.5 font-mono text-caption text-ink-700"
          >
            {c}
          </span>
        ))}
        {pending.length > 0 ? (
          <Tag tone="watch">Intake: {pending.length} to complete</Tag>
        ) : (
          <Tag tone="healthy">Intake complete</Tag>
        )}
      </div>
      {pending.length > 0 && (
        <p className="max-w-md text-caption text-ink-500">
          Still to complete: {pendingSummary(pending).toLowerCase()}. Intake finishes these from the
          patient record.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
