"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  Check,
  Circle,
  CircleCheck,
  Search,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { RuleMark } from "@/components/ai/provenance";
import { Avatar } from "@/components/ui/premium";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  contactMethods,
  contactRoles,
  type ContactMethod,
  type Discipline,
} from "@/lib/live/catalogue";
import { api, ApiError, useResource, useToday } from "@/lib/live/client";
import {
  addPatientSchema,
  emptySection,
  intakeRules,
  intakeSectionInfo,
  pendingSummary,
  toggleSections,
  visitPurposeLabel,
  visitPurposes,
  visitSettingLabel,
  addPatientOnlySchema,
  contactRules,
  intakeContactKinds,
  servicesRules,
  type IntakeContact,
  type AddPatientOnlyResult,
  type AddPatientResult,
  type BookingClinicianDto,
  type BookingOptionsDto,
  type DuplicateDto,
  type PatientMatchDto,
  type SectionValues,
  type ToggleSection,
  type VisitPurpose,
  type VisitSetting,
} from "@/lib/live/intake";
import {
  needsRiskReview,
  type ReferralInput,
  type ReferralSupportInput,
} from "@/lib/live/referral";
import { referralToIntakeDraft } from "@/lib/live/referral-intake";
import { slotLabel } from "@/lib/live/time";
import { Switch } from "@/components/ui/switch";
import { AllTimes } from "../all-times";
import { DateField, TextArea, TextField } from "../form-bits";
import { SupportPicker } from "../support-picker";
import { IntakeToggle, SectionBody, type AllSectionValues } from "./intake-sections";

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

/** Error paths that have a field on screen to show them; anything else is listed by the button. */
const shownErrorPaths = new Set([
  "clientId",
  "core.firstName",
  "core.lastName",
  "core.dobSkipReason",
  "core.dateOfBirth",
  "core.phone",
  "core.email",
  "duplicates",
  "duplicateNote",
  "core.discipline",
  "core.place.name",
  "core.place.address",
  "core.reason",
  "core.therapistId",
  "core.start",
]);

export type IntakeMode = "add" | "book";

/** Clinic visits wait for a clinic site to be set up; these are the settings offered now. */
const offeredSettings: VisitSetting[] = ["home", "telehealth", "community"];
const lengths = ["30 min", "45 min", "60 min", "90 min"] as const;

type Core = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  dobUnknown: boolean;
  dobSkipReason: string;
  phone: string;
  email: string;
  contactMethod: ContactMethod;
  caller: "patient" | "someone-else";
  discipline: Discipline | "";
  visitPurpose: VisitPurpose;
  setting: VisitSetting;
  therapistId: string;
  start: string;
  minutes: number;
  reason: string;
  placeName: string;
  placeAddress: string;
};

const blankCore = (): Core => ({
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  dobUnknown: false,
  dobSkipReason: "",
  phone: "",
  email: "",
  contactMethod: "Phone",
  caller: "patient",
  discipline: "",
  visitPurpose: "first-visit",
  setting: "home",
  therapistId: "",
  start: "",
  minutes: 60,
  reason: "",
  placeName: "",
  placeAddress: "",
});

export type Sections = { [K in ToggleSection]: { on: boolean; values: SectionValues[K] } };

export const blankSections = (): Sections => ({
  address: { on: false, values: emptySection("address") },
  representative: { on: false, values: emptySection("representative") },
  funding: { on: false, values: emptySection("funding") },
  referral: { on: false, values: emptySection("referral") },
  clinical: { on: false, values: emptySection("clinical") },
  communication: { on: false, values: emptySection("communication") },
  consents: { on: false, values: emptySection("consents") },
  emergency: { on: false, values: emptySection("emergency") },
});

export const blankContacts = (): IntakeContact[] =>
  intakeContactKinds.map((kind) => ({
    kind,
    role: kind === "Support coordinator" ? "Support coordinator" : "Other",
    name: "",
    email: "",
    phone: "",
  }));

/** Sets a value at a dotted path inside a plain object, copying along the way. */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (head === undefined) return obj;
  const current = obj as Record<string, unknown>;
  return {
    ...current,
    [head]: rest.length ? setPath(current[head], rest.join("."), value) : value,
  } as T;
}

/** Plainer words for the schema's messages about missing choices. */
const friendly: Record<string, string> = {
  "core.therapistId": "Choose a clinician",
  "core.start": "Choose a time",
  "core.discipline": "Choose the therapy type",
};

/**
 * Finds or adds a patient and books their visit in one form. The core is always shown; every
 * other part of intake is a section behind a switch, saved as pending when it's left off.
 */
export function AddPatientForm({
  mode: intent,
  startWith = "existing",
  patient: given,
  scope = "admin",
  prefill,
  sectionsOn,
  fill,
  onDone,
  onAdded,
}: {
  /**
   * `add`: a new patient, with a visit as an optional switch (on by default).
   * `book`: a visit is needed, for an existing patient or someone new (tabs choose).
   */
  mode: IntakeMode;
  /** In `book` mode, which tab opens first. */
  startWith?: "new" | "existing";
  /** Opened from a patient's record: book for them straight away. */
  patient?: { id: string; name: string; mrn: string | null };
  /** A clinician booking for their own patient uses their own routes and sees only themselves. */
  scope?: Scope;
  /**
   * Opened from a sign-off (the follow-up keeps the discipline and clinician) or from the Calendar
   * (a clinician and a moment: the first free time in the next 12 hours is chosen).
   */
  prefill?: {
    discipline?: string;
    therapistId?: string;
    visitPurpose?: VisitPurpose;
    reason?: string;
    followUpOf?: string;
    after?: string;
  };
  /** Sections that start switched on, such as "referral" when staff add a referral they received. */
  sectionsOn?: ToggleSection[];
  /** A referral read by AI: opens the form filled with it, for staff to check before saving. */
  fill?: ReferralInput;
  onDone?: (r: AddPatientResult) => void;
  /** Called instead of onDone when only a patient was added. */
  onAdded?: (r: AddPatientOnlyResult) => void;
}) {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const paths = PATHS[scope];
  const visitOptional = intent === "add";
  const modeTabs = intent === "book" && !given && scope === "admin";
  const [bookNow, setBookNow] = useState(true);
  const [mode, setMode] = useState<"new" | "existing">(
    given || scope === "therapist" ? "existing" : intent === "add" ? "new" : startWith,
  );
  const [patient, setPatient] = useState<PatientMatchDto | null>(null);
  const givenId = given?.id;
  const givenQuery = given ? given.mrn || given.name : "";
  // A patient handed in from their record is loaded in full, for what the record already holds.
  useEffect(() => {
    if (!givenId) return;
    api<PatientMatchDto[]>(`${paths.search}?q=${encodeURIComponent(givenQuery)}`)
      .then((found) => setPatient(found.find((p) => p.id === givenId) ?? null))
      .catch(() => setPatient(null));
  }, [givenId, givenQuery, paths.search]);
  const draft = fill ? referralToIntakeDraft(fill) : null;
  const startCore = (withFill = true): Core =>
    withFill && draft
      ? {
          ...blankCore(),
          firstName: draft.core.firstName,
          lastName: draft.core.lastName,
          dateOfBirth: draft.core.dateOfBirth,
          phone: draft.core.phone,
          email: draft.core.email,
          contactMethod: draft.core.contactMethod,
          caller: draft.core.caller,
          setting: draft.setting === "clinic" ? "home" : draft.setting,
          placeName: draft.place.name,
          placeAddress: draft.place.address,
        }
      : prefill
        ? {
            ...blankCore(),
            ...(prefill.discipline ? { discipline: prefill.discipline as Discipline } : {}),
            ...(prefill.therapistId ? { therapistId: prefill.therapistId } : {}),
            ...(prefill.visitPurpose ? { visitPurpose: prefill.visitPurpose } : {}),
            ...(prefill.reason ? { reason: prefill.reason } : {}),
          }
        : blankCore();
  const [core, setCore] = useState<Core>(startCore);
  const startSections = (withFill = true): Sections => {
    const all = blankSections() as Record<ToggleSection, { on: boolean; values: unknown }>;
    for (const k of sectionsOn ?? []) all[k] = { ...all[k], on: true };
    if (withFill && draft) {
      for (const k of toggleSections) {
        const v = draft.sections[k];
        if (v) all[k] = { on: true, values: v };
      }
    }
    return all as Sections;
  };
  const startContacts = (withFill = true): IntakeContact[] =>
    blankContacts().map((c) => (withFill && draft?.contacts.find((x) => x.kind === c.kind)) || c);
  const [sections, setSections] = useState<Sections>(() => startSections());
  const [services, setServices] = useState<ReferralSupportInput[]>(draft?.services ?? []);
  const [contacts, setContacts] = useState<IntakeContact[]>(() => startContacts());
  const [goals, setGoals] = useState(draft?.goals ?? "");
  const [comments, setComments] = useState(draft?.comments ?? "");
  const [na, setNa] = useState<Partial<Record<ToggleSection, string>>>({});
  const [tried, setTried] = useState(false);
  const [step, setStep] = useState<StepId>("required");
  const [stepTried, setStepTried] = useState<Partial<Record<StepId, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const [done, setDone] = useState<AddPatientResult | null>(null);
  const [added, setAdded] = useState<AddPatientOnlyResult | null>(null);
  const [dupes, setDupes] = useState<DuplicateDto[]>([]);
  const [dupeChoice, setDupeChoice] = useState<"open" | "different">("open");
  const [dupeNote, setDupeNote] = useState("");
  const today = useToday() ?? "";
  const options = useResource<BookingOptionsDto>(
    `${paths.book}?minutes=${core.minutes}${
      prefill?.after && prefill.therapistId
        ? `&therapistId=${prefill.therapistId}&after=${encodeURIComponent(prefill.after)}`
        : ""
    }`,
  );
  const serverSettings = options.data?.settings;
  // The full form always asks for an address and consent, whatever the clinic's own setting says.
  const settings = serverSettings
    ? {
        ...serverSettings,
        requiredAlways: [...new Set([...serverSettings.requiredAlways, ...alwaysSections])],
      }
    : undefined;
  // From the Calendar: once the free times load, take the clinician's first one from that moment.
  const [afterDone, setAfterDone] = useState(!prefill?.after);
  const [afterMissed, setAfterMissed] = useState(false);
  if (!afterDone && options.data) {
    setAfterDone(true);
    const after = prefill?.after ?? "";
    const slot = options.data.clinicians
      .find((c) => c.id === prefill?.therapistId)
      ?.slots.find((x) => {
        const gap = Date.parse(x) - Date.parse(after);
        return gap >= 0 && gap < 12 * 3_600_000;
      });
    if (slot) setCore((c) => ({ ...c, start: slot }));
    else setAfterMissed(true);
  }
  // A clinician booking for themselves is the only clinician offered, so they are already chosen.
  const only = scope === "therapist" ? options.data?.clinicians[0] : undefined;
  if (only && core.therapistId !== only.id) {
    setCore((c) => ({
      ...c,
      therapistId: only.id,
      discipline: only.discipline as Discipline,
    }));
  }
  const canClinical = options.data?.canClinical ?? false;
  const existing = mode === "existing";
  // A reported risk is reviewed by a Clinical Lead before any visit is booked (business rule), so
  // adding such a patient leaves the visit off, and booking for them waits for the review.
  const riskReported =
    !existing && sections.clinical.on && needsRiskReview({ clinical: sections.clinical.values });
  const withVisit = visitOptional ? bookNow && !riskReported : true;

  const up = (patch: Partial<Core>) => setCore((c) => ({ ...c, ...patch }));

  const identity =
    existing && patient
      ? {
          firstName: patient.firstName,
          lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth ?? "",
          dobSkipReason: patient.dateOfBirth ? "" : "Not on the patient record yet",
          phone: patient.phone || core.phone,
          email: patient.email || core.email,
        }
      : {
          firstName: core.firstName,
          lastName: core.lastName,
          dateOfBirth: core.dobUnknown ? "" : core.dateOfBirth,
          dobSkipReason: core.dobUnknown ? core.dobSkipReason : "",
          phone: core.phone,
          email: core.email,
        };

  const onRecord = existing ? (patient?.onRecord ?? []) : [];
  const baseDraft = {
    core: {
      ...identity,
      caller: core.caller,
      ...(withVisit
        ? {
            discipline: core.discipline || "Occupational Therapy",
            setting: core.setting,
            place: { name: core.placeName, address: core.placeAddress },
          }
        : {}),
    },
    sections: {},
    notApplicable: {},
    onRecord,
  } as const;
  // Locks come from the core and the sections switched on (NDIS funding locks consent on).
  const forced = settings
    ? intakeRules(
        {
          ...baseDraft,
          sections: onSections(sections, new Set(toggleSections.filter((s) => sections[s].on))),
        },
        settings,
        today,
      ).forced.filter((f) => !onRecord.includes(f.section))
    : [];
  const locked = new Map(forced.map((f) => [f.section, f.reason]));
  const isOn = (s: ToggleSection) => sections[s].on || locked.has(s);
  // A reader-filled referral can carry clinical details; only intake staff may record them here.
  const sent = onSections(
    sections,
    new Set(toggleSections.filter((s) => isOn(s) && (s !== "clinical" || canClinical))),
  );
  const notApplicable = Object.fromEntries(
    Object.entries(na).filter(([s]) => !isOn(s as ToggleSection)),
  ) as Partial<Record<ToggleSection, string>>;

  // Services, contacts and notes belong to a new patient; an existing record already has its own.
  const filled = contacts.filter((c) => [c.name, c.email, c.phone].some((v) => v.trim() !== ""));
  const extras = existing
    ? {}
    : {
        ...(services.length ? { services } : {}),
        ...(filled.length ? { contacts: filled } : {}),
        ...(goals.trim() ? { goals } : {}),
        ...(comments.trim() ? { comments } : {}),
      };

  const payload = {
    mode,
    ...(existing && patient ? { clientId: patient.id } : {}),
    idempotencyKey: key,
    core: {
      ...identity,
      contactMethod: core.contactMethod,
      caller: core.caller,
      discipline: core.discipline,
      visitPurpose: core.visitPurpose,
      setting: core.setting,
      therapistId: core.therapistId,
      start: core.start,
      minutes: core.minutes,
      reason: core.reason,
      place: { name: core.placeName, address: core.placeAddress },
      ...(prefill?.followUpOf ? { followUpOf: prefill.followUpOf } : {}),
    },
    sections: sent,
    notApplicable,
    duplicateNote: dupeChoice === "different" ? dupeNote : "",
    ...extras,
  };
  const payloadOnly = {
    core: {
      ...identity,
      contactMethod: core.contactMethod,
      caller: core.caller,
    },
    sections: sent,
    notApplicable,
    duplicateNote: payload.duplicateNote,
    ...extras,
  };

  const outcome = settings
    ? intakeRules(
        {
          ...payload,
          core: withVisit
            ? { ...payload.core, discipline: core.discipline || "Occupational Therapy" }
            : { ...payloadOnly.core },
          onRecord,
        },
        settings,
        today,
      )
    : null;

  const errors = ((): Record<string, string> => {
    const found: Record<string, string> = {};
    const parsed = withVisit
      ? addPatientSchema.safeParse(payload)
      : addPatientOnlySchema.safeParse(payloadOnly);
    const issues = [...(parsed.success ? [] : parsed.error.issues), ...(outcome?.blockers ?? [])];
    for (const issue of issues) {
      const path = issue.path.map(String).join(".");
      found[path] ??= friendly[path] ?? issue.message;
    }
    if (!existing) {
      for (const i of [...servicesRules(services), ...contactRules(filled)]) {
        found[i.path.map(String).join(".")] ??= i.message;
      }
    }
    if (riskReported && !visitOptional) {
      found.risk =
        "A risk was reported, so a Clinical Lead reviews it before a visit is booked. Use Add patient instead.";
    }
    if (withVisit && existing && !patient) found.clientId = "Choose the patient";
    if (!existing && dupes.length && dupeChoice === "open") {
      found.duplicates = "Check the possible match before adding a new patient";
    }
    if (!existing && dupes.length && dupeChoice === "different" && !dupeNote.trim()) {
      found.duplicateNote = "Say how you know they're a different person";
    }
    return found;
  })();

  const stepOf = (path: string): StepId => {
    if (path.startsWith("services.") || path.startsWith("contacts.")) return "extras";
    const m = /^(?:sections|notApplicable)\.([a-zA-Z]+)/.exec(path);
    if (m && !alwaysSections.includes(m[1] as ToggleSection)) return "more";
    return "required";
  };
  const shows = (path: string) => tried || Boolean(stepTried[stepOf(path)]);
  const err = (path: string) => (shows(path) ? errors[path] : undefined);
  const problemsIn = (s: ToggleSection) =>
    Object.keys(errors).filter(
      (k) => (k === `sections.${s}` || k.startsWith(`sections.${s}.`)) && shows(k),
    ).length;
  const steps: StepId[] = existing ? ["required", "more"] : ["required", "extras", "more"];
  const current: StepId = steps.includes(step) ? step : "required";
  const stepProblems = (id: StepId) =>
    Object.keys(errors).filter((k) => stepOf(k) === id && shows(k)).length;

  /** Takes the person to the first missing answer, changing step first when it is on another. */
  function goToFirstProblem(from: StepId[]) {
    const keys = Object.keys(errors);
    const target = from.find((id) => keys.some((k) => stepOf(k) === id));
    if (!target) return;
    setStep(target);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>(
          '[data-add-patient] [aria-invalid="true"], [data-add-patient] [data-problem]',
        );
        const el =
          first ?? document.querySelector<HTMLElement>("[data-add-patient] [data-book-alert]");
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        el?.focus({ preventScroll: true });
      }),
    );
  }

  function goTo(id: StepId) {
    if (id !== current) setStep(id);
    document.querySelector("[data-add-patient]")?.scrollIntoView({ block: "start" });
  }

  function next() {
    const at = steps.indexOf(current);
    if (Object.keys(errors).some((k) => stepOf(k) === current)) {
      setStepTried((t) => ({ ...t, [current]: true }));
      goToFirstProblem([current]);
      return;
    }
    goTo(steps[Math.min(at + 1, steps.length - 1)] ?? "required");
  }

  // Possible duplicates are checked once enough of the identity is typed.
  const probe =
    !existing &&
    core.lastName.trim().length >= 2 &&
    (identity.dateOfBirth || core.phone.replace(/\D/g, "").length >= 8 || core.email.includes("@"))
      ? JSON.stringify({
          firstName: core.firstName,
          lastName: core.lastName,
          dateOfBirth: identity.dateOfBirth,
          email: core.email,
          phone: core.phone,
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

  const clinicians = (options.data?.clinicians ?? []).filter(
    (c) => !core.discipline || c.discipline === core.discipline,
  );
  const disciplines = [
    ...new Set((options.data?.clinicians ?? []).map((c) => c.discipline)),
  ].sort();
  const chosen = clinicians.find((c) => c.id === core.therapistId) ?? null;

  async function pickDuplicate(d: DuplicateDto) {
    const found = await api<PatientMatchDto[]>(
      `${paths.search}?q=${encodeURIComponent(d.name)}`,
    ).catch(() => []);
    const match = found.find((p) => p.id === d.id);
    if (!match) {
      toast("Couldn't open that patient", { tone: "error", detail: "Find them by name instead." });
      setMode("existing");
      return;
    }
    setMode("existing");
    setPatient(match);
    setDupes([]);
  }

  function setSection<K extends ToggleSection>(s: K, path: string, value: unknown) {
    setSections((all) => ({
      ...all,
      [s]: { ...all[s], values: setPath(all[s].values, path, value) },
    }));
  }

  function reset() {
    setStep("required");
    setStepTried({});
    setKey(crypto.randomUUID());
    setCore(startCore(false));
    setSections(startSections(false));
    setServices([]);
    setContacts(startContacts(false));
    setGoals("");
    setComments("");
    setNa({});
    if (!given) setPatient(null);
    setTried(false);
    setDone(null);
    setAdded(null);
    setDupes([]);
    setDupeChoice("open");
    setDupeNote("");
    options.reload();
  }

  async function book() {
    setTried(true);
    setServerError(null);
    if (Object.keys(errors).length) {
      goToFirstProblem(steps);
      return;
    }
    setBusy(true);
    try {
      if (!withVisit) {
        const a = await api<AddPatientOnlyResult>(ADD_ENDPOINT, { body: payloadOnly });
        setAdded(a);
        toast("Patient added", { tone: "success", detail: a.summary });
        onAdded?.(a);
        return;
      }
      const r = await api<AddPatientResult>(paths.book, { body: payload });
      setDone(r);
      toast(r.replayed ? "Already booked" : "Visit booked", { tone: "success", detail: r.summary });
      onDone?.(r);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "That didn't book. Try another time.");
      // A time taken meanwhile offers the next free ones, once the fresh times have loaded.
      setTaken(
        e instanceof ApiError && e.status === 409 && /just taken/.test(e.message)
          ? core.therapistId
          : null,
      );
      up({ start: "" });
      options.reload();
    } finally {
      setBusy(false);
    }
  }

  if (added) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-healthy-bg text-healthy">
          <UserRoundPlus className="size-6" aria-hidden="true" />
        </span>
        <p className="text-section font-semibold text-ink-900">Patient added</p>
        <p className="text-small text-ink-700">{added.summary}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          <span className="rounded-tag border border-border-strong px-2 py-0.5 font-mono text-caption text-ink-700">
            {added.mrn}
          </span>
          {added.pending.length > 0 ? (
            <Tag tone="watch">Intake: {added.pending.length} to complete</Tag>
          ) : (
            <Tag tone="healthy">Intake complete</Tag>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <ButtonLink size="sm" href={`/care/${added.clientId}`}>
            Open patient record
          </ButtonLink>
          <Button size="sm" variant="ghost" onClick={reset}>
            Add another patient
          </Button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-healthy-bg text-healthy">
          <CalendarCheck2 className="size-6" aria-hidden="true" />
        </span>
        <p className="text-section font-semibold text-ink-900">
          {done.replayed ? "This visit was already booked" : "Visit booked"}
        </p>
        <p className="text-small text-ink-700">{done.summary}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          <span className="rounded-tag border border-border-strong px-2 py-0.5 font-mono text-caption text-ink-700">
            {done.ref}
          </span>
          {done.mrn && (
            <span className="rounded-tag border border-border-strong px-2 py-0.5 font-mono text-caption text-ink-700">
              {done.mrn}
            </span>
          )}
          {done.pending.length > 0 ? (
            <Tag tone="watch">Intake: {done.pending.length} to complete</Tag>
          ) : (
            <Tag tone="healthy">Intake complete</Tag>
          )}
        </div>
        {done.pending.length > 0 && (
          <p className="max-w-md text-caption text-ink-500">
            Still to complete: {pendingSummary(done.pending).toLowerCase()}. The clinician can see
            what&apos;s missing, and intake finishes it before the visit.
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <ButtonLink size="sm" href={`/care/${done.clientId}`}>
            Open patient record
          </ButtonLink>
          <ButtonLink size="sm" variant="ghost" href="/care/schedule">
            See it on the schedule
          </ButtonLink>
          <Button size="sm" variant="ghost" onClick={reset}>
            Book another visit
          </Button>
        </div>
      </div>
    );
  }

  const pendingNow = outcome?.pending ?? [];
  const sectionValues = Object.fromEntries(
    toggleSections.map((s) => [s, sections[s].values]),
  ) as AllSectionValues;
  // Values typed into a section stay while it's off, so switching it back on restores them.
  const hasValues = (s: ToggleSection) =>
    JSON.stringify(sections[s].values) !== JSON.stringify(emptySection(s));
  const errorCount = Object.keys(errors).length;
  // The rail lists what is still missing as it happens, built from the same rules the server uses.
  const checklist = [...new Set(Object.values(errors))];
  // Errors whose field has no place on screen are listed by the button, so a click never looks dead.
  const unplaced = Object.entries(errors)
    .filter(
      ([k]) =>
        !shownErrorPaths.has(k) &&
        !k.startsWith("sections.") &&
        !k.startsWith("notApplicable.") &&
        !k.startsWith("services.") &&
        !k.startsWith("contacts."),
    )
    .map(([, message]) => message);

  const stepDone = (id: StepId) =>
    id === "required"
      ? !Object.keys(errors).some((k) => stepOf(k) === "required")
      : id === "extras"
        ? services.length > 0 || filled.length > 0 || goals.trim() !== "" || comments.trim() !== ""
        : toggleSections.some((x) => !alwaysSections.includes(x) && isOn(x));

  const renderSection = (s: ToggleSection) => {
    if (s === "clinical" && !canClinical) {
      return (
        <div
          key={s}
          className="rounded-card border border-dashed border-border px-4 py-3 text-caption text-ink-500"
        >
          <span className="font-semibold text-ink-700">Clinical and safety</span> is recorded by
          intake staff.
        </div>
      );
    }
    const on = isOn(s);
    const item = outcome?.items[s];
    const summary = on
      ? "Saved with the booking"
      : hasValues(s)
        ? "Not saved while off: switch it on to keep what you typed"
        : item?.state === "not-applicable"
          ? `Not needed: ${item.reason || "reason to give"}`
          : onRecord.includes(s)
            ? "Already on the patient's record"
            : "Left off: intake completes it later";
    const allowNa =
      !locked.has(s) &&
      !onRecord.includes(s) &&
      s !== "referral" &&
      (item?.state === "pending" || na[s] !== undefined);
    const lockText = locked.get(s);
    const toggle = () => setSections((all) => ({ ...all, [s]: { ...all[s], on: !all[s].on } }));
    const naProps = allowNa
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
      : {};
    const common = {
      title: intakeSectionInfo[s].title,
      on,
      onToggle: toggle,
      summary,
      problems: problemsIn(s),
      ...(lockText ? { locked: lockText } : {}),
      ...naProps,
    };
    const set = (path: string, value: unknown) => setSection(s, path, value);
    const fieldErr = (path: string) => err(`sections.${s}.${path}`);
    return (
      <div key={s} data-problem={problemsIn(s) ? "" : undefined} tabIndex={-1}>
        <IntakeToggle {...common}>
          <SectionBody section={s} values={sectionValues} set={set} err={fieldErr} today={today} />
        </IntakeToggle>
        {tried && errors[`sections.${s}`] && (
          <p className="mt-1 text-caption font-medium text-over">{errors[`sections.${s}`]}</p>
        )}
        {tried && errors[`notApplicable.${s}`] && (
          <p className="mt-1 text-caption font-medium text-over">{errors[`notApplicable.${s}`]}</p>
        )}
      </div>
    );
  };

  return (
    <div className="@container" data-add-patient>
      <div className="grid gap-6 @4xl:grid-cols-12 @4xl:items-start">
        <div className="flex min-w-0 flex-col gap-6 @4xl:col-span-8">
          <Stepper
            steps={steps.map((id) => ({
              id,
              ...stepInfo[id],
              problems: stepProblems(id),
              done: stepDone(id),
            }))}
            current={current}
            onPick={goTo}
          />
          <header className="flex flex-col gap-1">
            <p className="label-caps text-ink-500">
              Step {steps.indexOf(current) + 1} of {steps.length} ·{" "}
              {stepInfo[current].optional ? "Optional" : "Required"}
            </p>
            <h2 className="type-display text-h2 text-ink-900">{stepInfo[current].heading}</h2>
            <p className="text-small text-ink-700">{stepInfo[current].lead}</p>
          </header>
          {current === "required" && modeTabs && (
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

          {current === "required" && (
            <>
              <Group title="Patient">
                {given && !patient ? (
                  <div
                    className="h-14 animate-pulse rounded-control bg-sunken"
                    aria-label={`Loading ${given.name}`}
                  />
                ) : existing ? (
                  <PatientFinder
                    patient={patient}
                    onPick={setPatient}
                    error={err("clientId")}
                    locked={Boolean(given)}
                    searchPath={paths.search}
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    <TextField
                      label="First name"
                      required
                      value={core.firstName}
                      onChange={(v) => up({ firstName: v })}
                      error={err("core.firstName")}
                      autoComplete="given-name"
                    />
                    <TextField
                      label="Last name"
                      required
                      value={core.lastName}
                      onChange={(v) => up({ lastName: v })}
                      error={err("core.lastName")}
                      autoComplete="family-name"
                    />
                    {core.dobUnknown ? (
                      <TextField
                        label="Why there's no date of birth"
                        required
                        value={core.dobSkipReason}
                        onChange={(v) => up({ dobSkipReason: v })}
                        error={err("core.dobSkipReason")}
                        placeholder="Caller didn't know it"
                      />
                    ) : (
                      <DateField
                        label="Date of birth"
                        required
                        value={core.dateOfBirth}
                        onChange={(v) => up({ dateOfBirth: v })}
                        error={err("core.dateOfBirth")}
                      />
                    )}
                    <div className="flex items-end pb-2">
                      {settings?.allowDobSkip && (
                        <button
                          type="button"
                          onClick={() => up({ dobUnknown: !core.dobUnknown })}
                          className="cursor-pointer text-caption font-semibold text-accent"
                        >
                          {core.dobUnknown
                            ? "Enter the date of birth"
                            : "Don't have the date of birth"}
                        </button>
                      )}
                    </div>
                    <TextField
                      label="Phone"
                      type="tel"
                      value={core.phone}
                      onChange={(v) => up({ phone: v })}
                      error={err("core.phone")}
                      required
                    />
                    <TextField
                      label="Email"
                      type="email"
                      value={core.email}
                      onChange={(v) => up({ email: v })}
                      error={err("core.email")}
                      required
                    />
                    <Pills
                      label="Best way to reach them"
                      options={contactMethods.map((m) => [m, m] as const)}
                      value={core.contactMethod}
                      onChange={(v) => up({ contactMethod: v })}
                    />
                    <Pills
                      label="Who's calling"
                      options={[
                        ["patient", "The patient"],
                        ["someone-else", "Someone for them"],
                      ]}
                      value={core.caller}
                      onChange={(v) => up({ caller: v })}
                    />
                  </div>
                )}
                {!existing && dupes.length > 0 && (
                  <div
                    data-problem={tried && errors.duplicates ? "" : undefined}
                    tabIndex={-1}
                    className={cn(
                      "mt-4 rounded-card border bg-watch-bg p-4",
                      tried && (errors.duplicates || errors.duplicateNote)
                        ? "border-over"
                        : "border-watch",
                    )}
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
                          {withVisit ? (
                            <Button size="sm" onClick={() => void pickDuplicate(d)}>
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
                    {dupeChoice === "open" ? (
                      <button
                        type="button"
                        onClick={() => setDupeChoice("different")}
                        className="mt-2 cursor-pointer text-caption font-semibold text-accent"
                      >
                        They&apos;re a different person
                      </button>
                    ) : (
                      <div className="mt-3">
                        <TextField
                          label="How you know they're a different person"
                          required
                          value={dupeNote}
                          onChange={setDupeNote}
                          error={err("duplicateNote")}
                          placeholder="Different date of birth confirmed with the caller"
                        />
                      </div>
                    )}
                    {tried && errors.duplicates && (
                      <p className="mt-2 text-caption font-medium text-over">{errors.duplicates}</p>
                    )}
                  </div>
                )}
              </Group>

              {visitOptional && (
                <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-small font-semibold text-ink-900">
                      Book a visit now
                    </span>
                    <span className="block text-caption text-ink-500">
                      {riskReported
                        ? "A risk was reported, so a Clinical Lead reviews it first. The patient is added with no visit; book one after the review."
                        : bookNow
                          ? "Choose a therapy type, clinician and time below."
                          : "The patient is added with no visit. You can book one later."}
                    </span>
                  </span>
                  <Switch
                    on={bookNow && !riskReported}
                    label="Book a visit now"
                    disabled={riskReported}
                    onToggle={() => setBookNow((v) => !v)}
                  />
                </div>
              )}

              {withVisit && (
                <Group title="Visit">
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Therapy type" error={err("core.discipline")}>
                      <Select
                        aria-label="Therapy type"
                        value={core.discipline}
                        onChange={(e) =>
                          up({
                            discipline: e.target.value as Discipline | "",
                            therapistId: "",
                            start: "",
                          })
                        }
                      >
                        <option value="">Select therapy type</option>
                        {disciplines.map((d) => (
                          <option key={d}>{d}</option>
                        ))}
                      </Select>
                    </Field>
                    <Pills
                      label="Length"
                      options={lengths.map((l) => [l, l] as const)}
                      value={`${core.minutes} min` as (typeof lengths)[number]}
                      onChange={(v) => up({ minutes: Number.parseInt(v, 10), start: "" })}
                    />
                    <Pills
                      label="Purpose"
                      options={visitPurposes.map((p) => [p, visitPurposeLabel[p]] as const)}
                      value={core.visitPurpose}
                      onChange={(v) => up({ visitPurpose: v })}
                    />
                    <Pills
                      label="Where"
                      options={offeredSettings.map((s) => [s, visitSettingLabel[s]] as const)}
                      value={core.setting}
                      onChange={(v) => up({ setting: v })}
                    />
                    {core.setting === "community" && (
                      <>
                        <TextField
                          label="Place"
                          required
                          value={core.placeName}
                          onChange={(v) => up({ placeName: v })}
                          error={err("core.place.name")}
                          placeholder="School or centre name"
                        />
                        <TextField
                          label="Address of the place"
                          required
                          value={core.placeAddress}
                          onChange={(v) => up({ placeAddress: v })}
                          error={err("core.place.address")}
                        />
                      </>
                    )}
                    {core.setting === "telehealth" && (
                      <p className="text-caption text-ink-500 md:col-span-2">
                        The joining link is sent by{" "}
                        {core.contactMethod === "Email" ? "email" : "text"} once the visit is
                        booked.
                      </p>
                    )}
                    <div className="md:col-span-2">
                      <TextField
                        label="Reason, in the patient's words"
                        required
                        value={core.reason}
                        onChange={(v) => up({ reason: v })}
                        error={err("core.reason")}
                        placeholder="Getting dressed has become hard since the fall"
                      />
                    </div>
                  </div>
                  <ClinicianPicker
                    openTimesPath={paths.openTimes}
                    loading={!options.data}
                    clinicians={clinicians}
                    discipline={core.discipline}
                    therapistId={core.therapistId}
                    start={core.start}
                    onPick={(id) =>
                      up({
                        therapistId: id,
                        start: "",
                        discipline:
                          core.discipline ||
                          (options.data?.clinicians.find((c) => c.id === id)?.discipline ?? ""),
                      })
                    }
                    onStart={(s) => {
                      setAfterMissed(false);
                      up({ start: s });
                    }}
                    error={err("core.therapistId") ?? err("core.start")}
                  />
                  {afterMissed && prefill?.after && !core.start && (
                    <p role="status" className="text-caption text-ink-500">
                      No free time with this clinician from {slotLabel(prefill.after)} that day.
                      Choose one of the times above.
                    </p>
                  )}
                </Group>
              )}

              <Group
                title="Address and consent"
                description="Needed for every patient, so the first visit can go ahead."
              >
                <div className="flex flex-col gap-3">{alwaysSections.map(renderSection)}</div>
              </Group>
            </>
          )}

          {!existing && current === "extras" && (
            <Group
              title="Services, contacts and notes"
              description="Each service asked for becomes a request a therapist can be allotted to. Skip this if you don't have it yet."
            >
              {
                <div className="flex flex-col gap-6">
                  <SupportPicker
                    value={services}
                    onChange={setServices}
                    errorFor={(path) => err(path.replace("supports.", "services."))}
                    fixedOnly
                  />
                  <div className="flex flex-col gap-3">
                    <h4 className="text-caption font-semibold text-ink-700">Contacts</h4>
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
                              onChange={(e) =>
                                patch({ role: e.target.value as IntakeContact["role"] })
                              }
                            >
                              {contactRoles.map((r) => (
                                <option key={r}>{r}</option>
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
                  </div>
                  <TextArea label="Goals" value={goals} onChange={setGoals} rows={3} />
                  <TextArea label="Other notes" value={comments} onChange={setComments} rows={3} />
                </div>
              }
            </Group>
          )}

          {current === "more" && (
            <Group
              title="More details"
              description="Switch on what you have now. Anything left off is saved as pending, and intake completes it later."
            >
              <div className="flex flex-col gap-3">
                {toggleSections.filter((x) => !alwaysSections.includes(x)).map(renderSection)}
              </div>
            </Group>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <Button
              variant="ghost"
              disabled={steps.indexOf(current) === 0}
              onClick={() => goTo(steps[steps.indexOf(current) - 1] ?? "required")}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
            {current !== steps[steps.length - 1] && (
              <Button variant="secondary" onClick={next}>
                {stepInfo[current].optional && !stepDone(current) ? "Skip for now" : "Continue"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        <aside
          aria-label={withVisit ? "Before booking" : "Before adding"}
          className="sticky bottom-0 -mx-1 flex flex-col gap-2 border-t border-border bg-canvas px-1 pt-4 pb-1 @4xl:top-0 @4xl:bottom-auto @4xl:col-span-4 @4xl:mx-0 @4xl:gap-3 @4xl:rounded-card @4xl:border @4xl:bg-surface @4xl:p-4"
        >
          <div className="hidden flex-col gap-3 @4xl:flex">
            <div className="flex items-center justify-between gap-2">
              <h3 className="label-caps text-ink-500">
                {withVisit ? "Before booking" : "Before adding"}
              </h3>
              <RuleMark />
            </div>
            {checklist.length === 0 ? (
              <p className="flex items-center gap-2 text-small text-healthy">
                <CircleCheck className="size-4 flex-none" aria-hidden="true" />
                Everything needed is filled in.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {checklist.map((m) => (
                  <li key={m} className="flex items-start gap-2 text-small text-ink-700">
                    <Circle className="mt-0.5 size-3.5 flex-none text-ink-400" aria-hidden="true" />
                    {m}
                  </li>
                ))}
              </ul>
            )}
            {!existing && (
              <p className="text-caption text-ink-500">
                {dupes.length
                  ? `Possible match: ${dupes.map((d) => d.name).join(", ")}.`
                  : "No possible match found with the details so far."}
              </p>
            )}
          </div>
          {pendingNow.length > 0 && (
            <p className="text-caption text-ink-500">
              Saved as pending for intake: {pendingSummary(pendingNow).toLowerCase()}.
            </p>
          )}
          {tried && errorCount > 0 && (
            <div role="alert" data-book-alert tabIndex={-1} className="text-small text-over">
              <p className="font-medium">
                {errorCount === 1 ? "One answer needs" : `${errorCount} answers need`} attention
                before {withVisit ? "booking" : "adding the patient"}.
              </p>
              {unplaced.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {unplaced.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {serverError && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              {serverError}
            </p>
          )}
          {withVisit && taken && options.data && (
            <SlotAlternatives
              clinicians={options.data.clinicians}
              therapistId={taken}
              discipline={core.discipline}
              onPick={(therapistId, start) => {
                up({ therapistId, start });
                setTaken(null);
                setServerError(null);
              }}
            />
          )}
          {withVisit && chosen && core.start && (
            <p className="text-small text-ink-700">
              {existing
                ? (patient?.name ?? "The patient")
                : `${core.firstName} ${core.lastName}`.trim() || "The patient"}{" "}
              with {chosen.name}, {slotLabel(core.start)}, {core.minutes} min,{" "}
              {visitSettingLabel[core.setting].toLowerCase()}.
            </p>
          )}
          <Button
            variant="primary"
            className="w-full"
            disabled={busy || !settings}
            onClick={() => void book()}
          >
            {withVisit ? (
              <CalendarCheck2 className="size-4" aria-hidden="true" />
            ) : (
              <UserRoundPlus className="size-4" aria-hidden="true" />
            )}
            {!withVisit
              ? busy
                ? "Adding…"
                : "Add patient"
              : busy
                ? "Booking…"
                : existing
                  ? "Book visit"
                  : "Add patient and book"}
          </Button>
          {!settings && (
            <p className="text-caption text-ink-500">
              {options.error ? (
                <>
                  Couldn&apos;t load clinicians and free times.{" "}
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-accent underline"
                    onClick={options.reload}
                  >
                    Retry
                  </button>
                </>
              ) : (
                "Loading clinicians and free times. Booking opens when they're ready."
              )}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

type StepId = "required" | "extras" | "more";

/** Asked of every patient in this form, on top of whatever the clinic's own setting requires. */
const alwaysSections: readonly ToggleSection[] = ["address", "consents"];

const stepInfo: Record<
  StepId,
  { label: string; heading: string; lead: string; optional: boolean }
> = {
  required: {
    label: "Essentials",
    heading: "Who they are and the first visit",
    lead: "Only what is needed to add the patient safely: contact details, the visit, address and consent.",
    optional: false,
  },
  extras: {
    label: "Services and contacts",
    heading: "Services, contacts and notes",
    lead: "Helpful, never blocking. Add what you know now.",
    optional: true,
  },
  more: {
    label: "More details",
    heading: "More details",
    lead: "Funding, referral, safety and the rest. Left off, they are saved as pending for intake.",
    optional: true,
  },
};

function Stepper({
  steps,
  current,
  onPick,
}: {
  steps: {
    id: StepId;
    label: string;
    optional: boolean;
    problems: number;
    done: boolean;
  }[];
  current: StepId;
  onPick: (id: StepId) => void;
}) {
  return (
    <nav aria-label="Steps">
      <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
        {steps.map((st, i) => {
          const active = st.id === current;
          return (
            <li key={st.id}>
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => onPick(st.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors duration-140",
                  active
                    ? "border-accent bg-accent-tint"
                    : "border-border bg-surface hover:border-border-strong",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 flex-none items-center justify-center rounded-full text-caption font-semibold",
                    st.problems
                      ? "bg-over-bg text-over"
                      : st.done && !active
                        ? "bg-healthy-bg text-healthy"
                        : active
                          ? "bg-accent-fill text-on-accent"
                          : "bg-sunken text-ink-500",
                  )}
                >
                  {st.problems ? (
                    "!"
                  ) : st.done && !active ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {st.label}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {st.problems ? `${st.problems} to fix` : st.optional ? "Optional" : "Required"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The sections that are on, with their values, in the shape the server reads. */
export function onSections(all: Sections, on: Set<ToggleSection>) {
  const out: Partial<SectionValues> = {};
  for (const s of toggleSections) {
    if (on.has(s)) (out as Record<string, unknown>)[s] = all[s].values;
  }
  return out;
}

export function Group({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div>
        <h3 className="text-section font-semibold text-ink-900">{title}</h3>
        {description && <p className="mt-0.5 text-small text-ink-700">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** One answer from a short list, as pills. */
export function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cn(
              "h-9 cursor-pointer rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
              value === id
                ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function PatientFinder({
  patient,
  onPick,
  error,
  locked,
  searchPath,
}: {
  searchPath: string;
  patient: PatientMatchDto | null;
  onPick: (p: PatientMatchDto | null) => void;
  error?: string;
  locked: boolean;
}) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PatientMatchDto[] | null>(null);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return undefined;
    const timer = setTimeout(() => {
      api<PatientMatchDto[]>(`${searchPath}?q=${encodeURIComponent(text)}`)
        .then(setFound)
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, searchPath]);

  if (patient) {
    return (
      <div className="flex items-center gap-3 rounded-control border border-accent-fill bg-accent-tint px-3 py-2">
        <Avatar name={patient.name} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-semibold text-ink-900">
            {patient.name}
          </span>
          <span className="block truncate text-caption text-ink-500">
            {[
              patient.mrn,
              patient.dateOfBirth && `born ${patient.dateOfBirth.split("-").reverse().join("/")}`,
              patient.suburb,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {patient.pendingIntake > 0 && (
          <Tag tone="watch">Intake: {patient.pendingIntake} to complete</Tag>
        )}
        {!locked && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="cursor-pointer text-caption font-semibold text-accent"
          >
            Change
          </button>
        )}
      </div>
    );
  }
  const shown = q.trim().length >= 2 ? found : null;
  return (
    <div>
      <label className="relative block">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
          aria-hidden="true"
        />
        <input
          aria-label="Find a patient"
          aria-invalid={Boolean(error)}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, MRN, phone or date of birth (DD/MM/YYYY)"
          className={cn(inputClass, "pl-9", error && "border-over")}
        />
      </label>
      {error && <p className="mt-1 text-caption font-medium text-over">{error}</p>}
      {shown && (
        <div className="mt-2 grid gap-1.5" role="list" aria-label="Matching patients">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              role="listitem"
              onClick={() => onPick(p)}
              className="flex cursor-pointer items-center gap-3 rounded-control border border-border bg-surface px-3 py-2 text-left hover:border-accent-fill"
            >
              <Avatar name={p.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-ink-900">
                  {p.name}
                </span>
                <span className="block truncate text-caption text-ink-500">
                  {[
                    p.mrn,
                    p.dateOfBirth && `born ${p.dateOfBirth.split("-").reverse().join("/")}`,
                    p.suburb,
                    p.phone && `phone ends ${p.phone.replace(/\D/g, "").slice(-3)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {p.pendingIntake > 0 && <Tag tone="watch">Intake pending</Tag>}
            </button>
          ))}
          {shown.length === 0 && (
            <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
              No patient matches. Use New patient to add them.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function ClinicianPicker({
  openTimesPath,
  loading,
  clinicians,
  discipline,
  therapistId,
  start,
  onPick,
  onStart,
  error,
}: {
  openTimesPath: (id: string) => string;
  loading: boolean;
  clinicians: BookingOptionsDto["clinicians"];
  discipline: string;
  therapistId: string;
  start: string;
  onPick: (id: string) => void;
  onStart: (s: string) => void;
  error?: string;
}) {
  if (loading) return <div className="h-40 animate-pulse rounded-card bg-sunken" />;
  if (!discipline) {
    return (
      <p
        className={cn(
          "rounded-control border border-dashed p-3 text-small text-ink-500",
          error ? "border-over" : "border-border",
        )}
      >
        Select a therapy type to see clinicians and their free times.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">Clinician and time</span>
      <div
        className="grid gap-1.5"
        role="radiogroup"
        aria-label="Clinician"
        aria-invalid={Boolean(error)}
      >
        {clinicians.map((c) => (
          <div key={c.id}>
            <button
              type="button"
              role="radio"
              aria-checked={therapistId === c.id}
              onClick={() => onPick(c.id)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-left transition-colors duration-140",
                therapistId === c.id
                  ? "rounded-b-none border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:border-accent-fill",
              )}
            >
              <Avatar name={c.name} kind="staff" size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-ink-900">
                  {c.name}
                </span>
                <span className="block truncate text-caption text-ink-500">{c.region}</span>
              </span>
              <span className="text-caption font-semibold text-accent">
                {c.slots[0] ? `Next ${slotLabel(c.slots[0]).split(",")[0]}` : "No free times"}
              </span>
            </button>
            {therapistId === c.id && (
              <div className="rounded-b-control border border-t-0 border-accent-fill bg-surface p-3">
                {c.slots.length === 0 ? (
                  <p className="text-small text-ink-500">
                    No free times of this length in the next two weeks. Try a shorter visit or
                    another clinician.
                  </p>
                ) : (
                  <div
                    className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                    role="radiogroup"
                    aria-label="Free times"
                  >
                    {c.slots.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={start === s}
                        onClick={() => onStart(s)}
                        className={cn(
                          "cursor-pointer rounded-control border px-2 py-2 text-caption font-semibold",
                          start === s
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
                  endpoint={openTimesPath(c.id)}
                  therapistId={c.id}
                  therapistName={c.name}
                  selected={start}
                  onPick={onStart}
                />
              </div>
            )}
          </div>
        ))}
        {clinicians.length === 0 && (
          <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
            No {discipline} clinician is working at the moment.
          </p>
        )}
      </div>
      {error && <p className="text-caption font-medium text-over">{error}</p>}
    </div>
  );
}

/**
 * When the chosen time went to someone else: the clinician's next three free times, and the next
 * free time with other clinicians of the same discipline, nearest region first.
 */
function SlotAlternatives({
  clinicians,
  therapistId,
  discipline,
  onPick,
}: {
  clinicians: BookingClinicianDto[];
  therapistId: string;
  discipline: string;
  onPick: (therapistId: string, start: string) => void;
}) {
  const same = clinicians.find((c) => c.id === therapistId);
  const others = clinicians
    .filter((c) => c.id !== therapistId && c.discipline === discipline && c.slots[0])
    .sort(
      (a, b) =>
        Number(b.region === same?.region) - Number(a.region === same?.region) ||
        (a.slots[0] ?? "").localeCompare(b.slots[0] ?? ""),
    )
    .slice(0, 2);
  const options = [
    ...(same?.slots.slice(0, 3).map((s) => ({ id: same.id, name: same.name, start: s })) ?? []),
    ...others.map((c) => ({ id: c.id, name: c.name, start: c.slots[0] ?? "" })),
  ];
  if (!options.length) {
    return (
      <p className="text-caption text-ink-500">
        No other free times in the next few weeks. Try another discipline or add them to the
        waitlist.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-caption font-semibold text-ink-700">Next free times</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={`${o.id}-${o.start}`}
            type="button"
            onClick={() => onPick(o.id, o.start)}
            className="cursor-pointer rounded-control border border-border-strong bg-surface px-3 py-1.5 text-left text-small text-ink-900 hover:border-accent hover:bg-accent-tint"
          >
            {slotLabel(o.start)}
            <span className="block text-caption text-ink-500">{o.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
