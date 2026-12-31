"use client";

import {
  ArrowLeft,
  ArrowRight,
  Baby,
  FileText,
  House,
  Mail,
  MapPin,
  School,
  Upload,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { clock, dayShort, isoOfDay, nowMin } from "@/lib/admin-flow/time";
import {
  CHANNELS,
  PROGRAMS,
  type Channel,
  type FlowState,
  type Program,
  type Referral,
} from "@/lib/admin-flow/types";
import { buildChecks, disciplinesOf, SERVICES, YES_NO_DETAILS } from "@/lib/admin-flow/intake";
import { api } from "@/lib/live/client";
import type { LoginAsk, LoginResult } from "@/lib/live/family-rules";
import type { PortalAccessDto } from "@/lib/live/types";
import {
  Area,
  Choose,
  FlaggedFields,
  Grid,
  Note,
  Pick,
  Question,
  Saved,
  Sub,
  Text,
  Tick,
  Why,
  type YesNo,
} from "./form-fields";
import {
  PartIcon,
  PARTS,
  STEPS,
  StepStrip,
  SummaryRow,
  type Gap,
  type PartId,
  type StepId,
} from "./form-steps";
import { Menu, type MenuItem } from "./menu";
import { PortalAccessFields, type PortalAccess } from "../portal-access";
import { PatientSearch, type PatientHit } from "./patient-search";
import { act } from "../use-flow";
import { must } from "@/lib/admin-flow/time";

const OFTEN = ["Assessment", "Weekly", "Fortnightly", "Monthly", "Other"];
const NURSING_OFTEN = ["Continence", "AT assessment", "Wound or catheter", "Supports", "Other"];
const PLACES: { id: string; icon: LucideIcon }[] = [
  { id: "Home", icon: House },
  { id: "School", icon: School },
  { id: "Telehealth", icon: Video },
  { id: "Daycare", icon: Baby },
  { id: "Day program", icon: Users },
  { id: "Other community place", icon: MapPin },
];
const SIGNERS = ["Participant", "Guardian or nominee", "CSO or OPG", "Support coordinator"];
const BOOKERS = [
  "Participant",
  "Guardian or nominee",
  "Support coordinator",
  "CSO or OPG",
  "Other",
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** An answer that was never given stays unanswered, rather than coming back as a No. */
const answerIn = (detail: string | null, said: string | undefined): YesNo =>
  detail || said === "yes" ? "yes" : said === "unanswered" ? "" : "no";
const typedDetail = (detail: string | null) => (detail === YES_NO_DETAILS ? "" : (detail ?? ""));
const REFERRER_TYPES = [
  "Self",
  "Parent or family",
  "Support coordinator",
  "GP or specialist",
  "My Aged Care assessor",
  "Case manager",
  "School",
  "Our team",
  "Other",
];
const readFile = (file: File) =>
  new Promise<{ name: string; mime: string; data: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name} couldn't be read`));
    reader.onload = () =>
      resolve({
        name: file.name,
        mime: file.type,
        data: String(reader.result).split(",")[1] ?? "",
      });
    reader.readAsDataURL(file);
  });

type Form = Record<string, string>;

const blankForm = (): Form => ({
  received: `${dayShort(0)} · ${clock(nowMin())}`,
  referrerType: "",
  referrerName: "",
  org: "",
  referrerEmail: "",
  referrerPhone: "",
  first: "",
  last: "",
  dob: "",
  email: "",
  phone: "",
  street: "",
  suburb: "",
  state: "QLD",
  postcode: "",
  planNumber: "",
  planStart: "",
  planEnd: "",
  planType: "",
  periods: "",
  periodDetails: "",
  pmCompany: "",
  pmEmail: "",
  macCode: "",
  dvaGp: "",
  dvaFile: "",
  dvaExpiry: "",
  claim: "",
  insurer: "",
  caseManager: "",
  scName: "",
  scEmail: "",
  scPhone: "",
  signWho: "",
  signRole: "",
  signName: "",
  signEmail: "",
  signPhone: "",
  bookWho: "",
  bookBy: "Text message",
  bookBest: "",
  bookName: "",
  bookEmail: "",
  bookPhone: "",
  schoolName: "",
  schoolContact: "",
  schoolEmail: "",
  schoolPhone: "",
  placeName: "",
  placeAddress: "",
  placeContact: "",
  diagnosis: "",
  behavioursDetail: "",
  riskDetail: "",
  presentWho: "Parent",
  urgency: "Routine",
  goals: "",
  comments: "",
});

/** Age in whole years from dd/mm/yyyy today. */
function ageOf(dob: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dob.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [ty, tm, td] = isoOfDay(0).split("-").map(Number);
  const today = { y: ty ?? 0, m: tm ?? 0, d: td ?? 0 };
  let age = today.y - y;
  if (today.m < mo || (today.m === mo && today.d < d)) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

const isDate = (v: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());
  return !!m && Number(m[1]) >= 1 && Number(m[1]) <= 31 && Number(m[2]) >= 1 && Number(m[2]) <= 12;
};

function endsAfterToday(date: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date.trim());
  if (!m) return false;
  const key = Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]);
  return key > Number(isoOfDay(0).replaceAll("-", ""));
}

function fromReferral(r: Referral): Form {
  const [street = "", rest = ""] = r.address.split(", ");
  const known = {
    received: `${dayShort(r.receivedD)} · ${clock(r.receivedMin)}`,
    referrerType: r.referrer.type,
    referrerName: r.referrer.name,
    org: r.referrer.org ?? "",
    referrerEmail: r.referrer.email ?? "",
    referrerPhone: r.referrer.phone ?? "",
    first: r.first,
    last: r.last,
    dob: r.dob,
    street,
    suburb: rest.replace(/\s*\d{4}$/, "") || r.suburb,
    postcode: r.postcode,
    planNumber: r.planLine?.split(" · ")[0] ?? "",
    planType: r.planType?.startsWith("Plan managed") ? "Plan managed" : (r.planType ?? ""),
    pmCompany: r.planType?.split(" · ")[1] ?? "",
    signName: r.signatory.split(" · ")[0] ?? "",
    signRole: r.signatory.split(" · ")[1] ?? "",
    signWho: "Guardian or nominee",
    bookName: r.bookingContact.name,
    bookPhone: r.bookingContact.phone,
    bookEmail: r.bookingContact.email ?? "",
    bookBest: r.bookingContact.best ?? "",
    scName: r.coordinator?.name ?? "",
    scPhone: r.coordinator?.phone ?? "",
    diagnosis: r.diagnosis,
    behavioursDetail: typedDetail(r.behaviours),
    riskDetail: typedDetail(r.risk),
    presentWho: r.present ?? "Parent",
    goals: r.goals ?? "",
    comments: r.comments ?? "",
  };
  if (!r.form) return known;
  // The kept answers are fuller, but joining a duplicate can have corrected these since.
  const { first, last, dob, suburb, postcode, bookName, bookPhone, diagnosis } = known;
  const current = { first, last, dob, suburb, postcode, bookName, bookPhone, diagnosis };
  return {
    ...known,
    ...r.form,
    ...Object.fromEntries(Object.entries(current).filter(([, v]) => v)),
  };
}

/** The supports and how often each, as saved with the form. */
function savedSupports(r: Referral): Record<string, string> | null {
  try {
    const kept: unknown = JSON.parse(r.form?.supports ?? "null");
    return kept && typeof kept === "object" ? (kept as Record<string, string>) : null;
  } catch {
    return null;
  }
}

/**
 * The one intake form, a step at a time. Blank for someone new; anybody waiting opens on the
 * review, and decided people can still be corrected. What is compulsory follows the client's own
 * referral form, plus the patient's email. Approving is the same action whichever way they came.
 */
export function IntakeForm({
  state,
  me,
  editing,
  family: startFamily,
  channel: startChannel,
  existing: startExisting,
  blocked,
  decisions,
  aside,
  onSaved,
  onLogin,
  onCancel,
}: {
  state: FlowState;
  me: string;
  /** Missing for someone new. */
  editing?: Referral;
  /** The main patient whose family this person joins. */
  family?: string | null;
  channel?: Channel | null;
  /** Opens on finding someone who already has a record. */
  existing?: boolean;
  /** Why they can't be approved yet, said beside the button. */
  blocked?: string | null;
  /** Decline, ask for information and waitlist, for someone who is waiting. */
  decisions?: MenuItem[];
  /** Files and history, under the review. */
  aside?: ReactNode;
  onSaved: (id: string | null) => void;
  /**
   * Takes the sign-in details when the page has to show them. Approving someone who was waiting
   * closes this form at once, and the password is only ever shown once.
   */
  onLogin: (login: LoginResult, id: string | null) => void;
  onCancel?: () => void;
}) {
  const adding = !editing;
  const editId = editing?.id;
  const accepting =
    adding ||
    editing.stage === "needs-review" ||
    editing.stage === "needs-info" ||
    editing.stage === "waitlisted";
  const [kind, setKind] = useState<"new" | "family" | "existing">(
    startFamily || editing?.form?.familyOf ? "family" : startExisting ? "existing" : "new",
  );
  const [firstFamily] = useState(startFamily ?? editing?.form?.familyOf);
  const [family, setFamily] = useState<string | null>(firstFamily ?? null);
  const steps = useMemo(() => STEPS.filter((x) => x.id !== "review" || accepting), [accepting]);
  const [step, setStep] = useState<StepId>(editing && accepting ? "review" : "patient");
  const [visited, setVisited] = useState<ReadonlySet<StepId>>(
    () => new Set(editing ? STEPS.map((x) => x.id) : []),
  );
  const card = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const goingTo = useRef<string | null>(null);
  const [known, setKnown] = useState<{ id: string; name: string } | null>(null);
  // One id for every try, so pressing twice can't add the person twice.
  const [requestId] = useState(() => crypto.randomUUID());
  const [access, setAccess] = useState<PortalAccess>({
    email: "",
    account: null,
    accountEmail: "",
    relationship: "",
    adultConsent: false,
  });
  const [ask, setAsk] = useState<LoginAsk | null>(null);
  const [f, setF] = useState<Form>(blankForm);
  const [channel, setChannel] = useState<Channel>(startChannel ?? "From our team");
  const [program, setProgram] = useState<Program>("NDIS");
  const [consentToRefer, setConsentToRefer] = useState(false);
  const [sameAsReferrer, setSameAsReferrer] = useState(false);
  const [sameAsSignatory, setSameAsSignatory] = useState(false);
  const [sameAddress, setSameAddress] = useState(true);
  const [places, setPlaces] = useState<string[]>([]);
  const [behaviours, setBehaviours] = useState<YesNo>("");
  const [risk, setRisk] = useState<YesNo>("");
  const [present, setPresent] = useState<YesNo>("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [often, setOften] = useState<Record<string, string>>({});
  const [consentSigned, setConsentSigned] = useState(false);
  const [fundingConfirmed, setFundingConfirmed] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"approve" | "keep" | null>(null);
  const loaded = useRef(false);

  // Our own team is telling us, until the admin says it came another way.
  const [ourTeam, setOurTeam] = useState(false);
  if (adding && !ourTeam) {
    setOurTeam(true);
    if (channel === "From our team")
      setF((x) => ({ ...x, referrerType: "Our team", referrerName: me }));
  }
  const cameBy = (c: Channel) => {
    setChannel(c);
    // The name filled in for our own team isn't who phoned or wrote.
    setF((x) =>
      c === "From our team" && !x.referrerName
        ? { ...x, referrerType: "Our team", referrerName: me }
        : c !== "From our team" && x.referrerType === "Our team" && x.referrerName === me
          ? { ...x, referrerType: "", referrerName: "" }
          : x,
    );
  };

  // Adding a family member starts from the main account's email.
  useEffect(() => {
    if (!family) return;
    api<PortalAccessDto>(`/api/care/clients/${family}/access`)
      .then((a) => setAccess((x) => ({ ...x, email: x.email || a.email })))
      .catch(() => toast("Couldn't read the family account's email", { tone: "error" }));
  }, [family]);

  // An edit starts from the saved referral, once.
  useEffect(() => {
    if (!editing || loaded.current) return;
    loaded.current = true;
    setF((x) => ({ ...x, ...fromReferral(editing) }));
    if (editing.request)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved referral arrives after mount
      setAccess((x) => ({
        ...x,
        email: editing.form?.email ?? "",
        relationship: editing.request?.relationship ?? "",
      }));
    setChannel(editing.channel);
    setProgram(editing.program);
    setConsentToRefer(editing.form?.agreed !== "no");
    setPlaces(
      editing.visitsAt
        .split(" and ")
        .map((p) => p.trim())
        .filter(Boolean),
    );
    setBehaviours(answerIn(editing.behaviours, editing.form?.behavioursSaid));
    setRisk(answerIn(editing.risk, editing.form?.riskSaid));
    setPresent(answerIn(editing.present, editing.form?.presentSaid));
    const names = editing.services.map(
      (s) =>
        SERVICES.find(
          (x) =>
            x.discipline === s.discipline &&
            x.name.includes(
              s.discipline === "OT"
                ? "Occupational"
                : s.discipline === "Speech"
                  ? "Speech Therapy"
                  : "",
            ),
        )?.name ??
        SERVICES.find((x) => x.discipline === s.discipline)?.name ??
        "Other",
    );
    const kept = savedSupports(editing);
    setTicked(kept ? Object.keys(kept) : names);
    setOften(kept ?? Object.fromEntries(editing.services.map((s, i) => [must(names[i]), s.freq])));
    setConsentSigned(editing.checks.some((c) => /consent/i.test(c.label) && c.ok === true));
    setFundingConfirmed(editing.checks.some((c) => /funding/i.test(c.label) && c.ok === true));
  }, [editing]);

  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: string) => f[k] ?? "";

  // "Same as" copies keep following the source while ticked.
  const sc = sameAsReferrer
    ? { scName: v("referrerName"), scEmail: v("referrerEmail"), scPhone: v("referrerPhone") }
    : { scName: v("scName"), scEmail: v("scEmail"), scPhone: v("scPhone") };
  const book = sameAsSignatory
    ? {
        bookWho: v("signWho"),
        bookName: v("signName"),
        bookEmail: v("signEmail"),
        bookPhone: v("signPhone"),
      }
    : {
        bookWho: v("bookWho"),
        bookName: v("bookName"),
        bookEmail: v("bookEmail"),
        bookPhone: v("bookPhone"),
      };

  const age = ageOf(v("dob"));
  const name = `${v("first")} ${v("last")}`.trim();
  const duplicate = useMemo(() => {
    if (known || !v("first") || !v("last")) return null;
    const full = `${v("first")} ${v("last")}`.toLowerCase();
    const r = state.referrals.find(
      (x) =>
        x.id !== editId &&
        `${x.first} ${x.last}`.toLowerCase() === full &&
        (!v("dob") || x.dob === v("dob")),
    );
    if (r) return `${r.first} ${r.last} · ${r.id}`;
    const p = state.patients.find((x) => x.name.toLowerCase() === full);
    return p ? `${p.name} · patient` : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.first, f.last, f.dob, state, editId, known]);

  const disciplines = disciplinesOf(ticked);

  const fundingOk = (): boolean => {
    switch (program) {
      case "NDIS":
      case "Early Childhood":
        return (
          /^\d{3}\s?\d{3}\s?\d{3}$/.test(v("planNumber").trim()) &&
          endsAfterToday(v("planEnd")) &&
          !!v("planType")
        );
      case "Aged Care":
        return v("macCode").trim().length >= 6;
      case "DVA":
        return !!v("dvaGp").trim() && !!v("dvaFile").trim();
      case "Workers Comp":
        return !!v("claim").trim() && !!v("insurer").trim();
      default:
        return true;
    }
  };
  const planManaged =
    (program === "NDIS" || program === "Early Childhood") && v("planType") === "Plan managed";
  const asked = editing?.request;
  // They already have a record, so their email, plan and sign-in are on it.
  const hasRecord = !!known || !!editing?.liveClientId;
  // Somebody else's account looks after them, so no email of their own is needed.
  const managed = !hasRecord && (kind === "family" || asked?.origin === "family");
  const ownEmail = !managed && asked?.origin !== "self";
  const emailOk = EMAIL.test(v("email").trim());

  const checks = buildChecks({
    program,
    participant: !!v("first").trim() && !!v("last").trim() && age !== null,
    address: !!v("street").trim() && !!v("suburb").trim() && /^4\d{3}$/.test(v("postcode").trim()),
    duplicate: !!duplicate,
    funding: fundingOk(),
    planManager: planManaged ? !!v("pmCompany").trim() && /@/.test(v("pmEmail")) : null,
    email: managed || hasRecord || asked?.origin === "self" ? null : emailOk,
    locationAndSafety: places.length > 0 && behaviours !== "" && risk !== "",
    supports: ticked.length > 0,
    consentSigned,
    fundingConfirmed,
    disciplines,
  });
  const missing = checks.filter((c) => !c.ok);

  const gaps: Gap[] = [];
  const need = (ok: boolean, part: PartId, label: string, why: string) => {
    if (!ok) gaps.push({ step: PARTS[part].step, part, label, why });
  };
  need(kind !== "family" || !!family, "referral", "The patient", "Choose the main patient");
  need(kind !== "existing" || !!known, "referral", "The patient", "Find the patient this is for");
  need(consentToRefer, "referral", "Agreed to be referred", "Tick this once they have agreed");
  need(!!v("first").trim(), "patient", "First name", "Add their first name");
  need(!!v("last").trim(), "patient", "Last name", "Add their last name");
  need(age !== null, "patient", "Date of birth", "Use dd/mm/yyyy");
  if (ownEmail && !hasRecord)
    need(
      emailOk,
      "patient",
      "Patient email",
      v("email").trim()
        ? "Check this email: it isn't complete"
        : "Add an email they can sign in with",
    );
  need(!!v("street").trim(), "patient", "Street address", "Add their street address");
  need(!!v("suburb").trim(), "patient", "Suburb", "Add their suburb");
  need(/^\d{4}$/.test(v("postcode").trim()), "patient", "Postcode", "Use 4 digits");
  if ((program === "NDIS" || program === "Early Childhood") && !hasRecord) {
    need(
      /^\d{9}$/.test(v("planNumber").replace(/\s/g, "")),
      "funding",
      "NDIS plan number",
      "Use the 9-digit number",
    );
    need(isDate(v("planEnd")), "funding", "Plan end date", "Use dd/mm/yyyy");
    need(!!v("planType"), "funding", "Plan type", "Choose how the plan is managed");
    need(!!v("periods"), "funding", "Funding periods in the plan?", "Answer yes or no");
    if (planManaged) {
      need(!!v("pmCompany").trim(), "funding", "Plan manager company", "Add the company");
      need(
        EMAIL.test(v("pmEmail").trim()),
        "funding",
        "Plan manager email",
        "Add the email invoices go to",
      );
    }
  }
  need(places.length > 0, "visits", "Preferred locations", "Pick at least one");
  need(behaviours !== "", "visits", "Behaviours of concern?", "Answer yes or no");
  need(risk !== "", "visits", "Any known risk to the therapist?", "Answer yes or no");
  need(disciplines.length > 0, "supports", "Services", "Choose at least one service we deliver");

  const index = Math.max(
    0,
    steps.findIndex((x) => x.id === step),
  );
  const here = steps[index] ?? STEPS[0];
  const next = steps[index + 1];
  const stepGaps = gaps.filter((g) => g.step === step);
  const flagged = new Map(visited.has(step) ? stepGaps.map((g) => [g.label, g.why]) : []);
  const toStep = (id: StepId, field?: string) => {
    goingTo.current = field ?? "";
    setVisited((x) => new Set(id === "review" ? STEPS.map((y) => y.id) : [...x, step]));
    setStep(id);
  };
  // A new step starts at its top, or at the answer the person came to add.
  useEffect(() => {
    const field = goingTo.current;
    if (field === null) return;
    goingTo.current = null;
    // Moves only when the steps have scrolled away, so the page doesn't jump on every Next.
    strip.current?.scrollIntoView({ block: "nearest" });
    const box = field ? card.current?.querySelector(`[data-field="${CSS.escape(field)}"]`) : null;
    const target = box?.querySelector<HTMLElement>("input, button, textarea") ?? heading.current;
    target?.focus({ preventScroll: !box });
    if (box && !box.querySelector("input, button, textarea")) box.scrollIntoView();
  }, [step]);

  const services = disciplines.map((d) => {
    const first = ticked.find((t) => SERVICES.find((s) => s.name === t)?.discipline === d);
    return { discipline: d, freq: (first && often[first]) || "Fortnightly" };
  });
  // A Yes with nothing more is still a Yes, so it still goes to the clinical lead.
  const behavioursText = behaviours === "yes" ? v("behavioursDetail").trim() || YES_NO_DETAILS : "";
  const riskText = risk === "yes" ? v("riskDetail").trim() || YES_NO_DETAILS : "";
  const riskWaits =
    (!!behavioursText || !!riskText) &&
    !(
      editing?.clinicalCheck &&
      (editing.behaviours ?? "") === behavioursText &&
      (editing.risk ?? "") === riskText
    );
  const adult = age === null || age >= 18;
  const answered = hasRecord
    ? true
    : asked
      ? asked.origin === "self" || !adult || access.adultConsent
      : !ask ||
        access.account === "connect" ||
        (access.account === "family" &&
          !!access.relationship &&
          (!ask.adult || access.adultConsent));

  /** Approve them, keep them for a later decision, or save corrections to what was sent. */
  const save = async (how: "approve" | "keep") => {
    const approving = how === "approve";
    // Without the consent tick it is kept as a draft, and the referrer isn't told it arrived.
    const draft = !approving && !consentToRefer;
    const stop = gaps.find(
      (g) =>
        approving ||
        g.label === "The patient" ||
        (g.step === "patient" && (g.label === "First name" || g.label === "Last name")),
    );
    if (stop) {
      toast(`${stop.why}`, { tone: "error" });
      return toStep(stop.step, stop.label);
    }
    const signIn = asked || managed ? access.email : v("email").trim();
    setBusy(how);
    const fileKey = editing?.uid ?? editing?.id ?? requestId;
    let kept: { id: string; name: string; size: string }[] = [];
    if (files.length) {
      try {
        kept = await api("/api/care/intake/files", {
          body: { key: fileKey, files: await Promise.all(files.map(readFile)) },
        });
      } catch (error) {
        setBusy(null);
        toast(error instanceof Error ? error.message : "The files couldn't be saved", {
          tone: "error",
        });
        return;
      }
    }
    const answer = await act({
      type: approving ? "referral.admit" : "referral.add",
      draft,
      editId: editing?.id,
      uid: editing ? undefined : requestId,
      existingClientId: known?.id,
      fileKey: `form:${fileKey}`,
      ...(approving
        ? {
            requestId,
            send: true,
            ...access,
            email: signIn,
          }
        : {}),
      form: {
        ...f,
        ...sc,
        ...book,
        // A managed family member's own email is never filled in with the account's.
        email: asked?.origin === "family" ? access.email.trim() : ownEmail ? v("email").trim() : "",
        familyOf: kind === "family" && !hasRecord ? (family ?? "") : "",
        agreed: consentToRefer ? "yes" : "no",
        behavioursSaid: behaviours || "unanswered",
        riskSaid: risk || "unanswered",
        presentSaid: present || "unanswered",
        channel,
        program,
        age: age ?? 0,
        places: places.join(" and "),
        behaviours: behavioursText,
        risk: riskText,
        present: present === "yes" ? v("presentWho") : "",
        missing: missing.map((m) => m.label),
        checks: checks.map((c) => ({ label: c.label, ok: c.ok })),
        services,
        supports: JSON.stringify(Object.fromEntries(ticked.map((t) => [t, often[t] ?? ""]))),
        files: kept,
      },
    });
    setBusy(null);
    if (!answer) return;
    if (!answer.ask) setFiles([]);
    if (answer.ask) {
      const { email, choices } = answer.ask;
      setAsk(answer.ask);
      setAccess((x) => ({
        ...x,
        email,
        accountEmail: email,
        account: choices.length === 1 ? (choices[0] ?? null) : null,
      }));
      document.getElementById("intake-access")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const id = answer.referralId ?? editing?.id;
    if (answer.login) onLogin(answer.login, id ?? null);
    else onSaved(id ?? null);
  };
  const approveLabel =
    riskWaits && !blocked ? "Save for clinical check" : adding ? "Add patient" : "Approve";
  // Who it is can be corrected until they have a record or an account has already said.
  const canSayWho = accepting && !asked && !editing?.liveClientId;

  const list = (...xs: (string | null | undefined | false)[]) => xs.filter(Boolean).join(" · ");
  const yes = (a: YesNo, detail: string) =>
    a === "yes" ? detail.trim() || "Yes" : a === "no" ? "No" : "";
  const summary: { part: PartId; rows: [string, ReactNode][] }[] = [
    {
      part: "patient",
      rows: [
        ["Name", name],
        ["Born", v("dob") && list(v("dob"), age !== null && `${age} yrs`)],
        [
          "Email",
          managed
            ? `Managed by ${asked?.by ?? "the main patient's account"}`
            : asked?.origin === "self"
              ? asked.email
              : v("email"),
        ],
        ["Phone", v("phone")],
        ["Lives at", [v("street"), v("suburb"), v("postcode")].filter(Boolean).join(", ")],
      ],
    },
    {
      part: "referral",
      rows: [
        ["Came by", list(channel, v("received"))],
        ["From", list(v("referrerName"), v("referrerType"), v("org"))],
        ["Reach them", list(v("referrerPhone"), v("referrerEmail"))],
        ["Consent", consentSigned ? "Signed and attached" : "Signed form still to come"],
      ],
    },
    {
      part: "funding",
      rows: [
        ["Program", program],
        ["NDIS number", v("planNumber")],
        ["Plan ends", v("planEnd")],
        ["Plan type", list(v("planType"), planManaged && v("pmCompany"))],
        ["Periods", list(v("periods"), v("periodDetails"))],
        ["Reference", list(v("macCode"), v("dvaFile"), v("claim"), v("insurer"))],
        ...(program === "Private"
          ? []
          : ([["In writing", fundingConfirmed ? "Confirmed" : "Not confirmed yet"]] as [
              string,
              string,
            ][])),
      ],
    },
    {
      part: "contacts",
      rows: [
        ["Coordinator", list(sc.scName, sc.scPhone || sc.scEmail)],
        ["Signs", list(v("signName"), v("signRole") || v("signWho"), v("signPhone"))],
        ["Books", list(book.bookName, book.bookPhone, v("bookBest"))],
      ],
    },
    {
      part: "supports",
      rows: [
        ["Services", ticked.map((t) => (often[t] ? `${t} (${often[t]})` : t)).join(", ")],
        ["How soon", v("urgency")],
        ["Goals", v("goals")],
        ["Comments", v("comments")],
        ["New files", files.map((x) => x.name).join(", ")],
      ],
    },
    {
      part: "visits",
      rows: [
        ["Where", places.join(", ")],
        ["Diagnosis", v("diagnosis")],
        ["Behaviours", yes(behaviours, v("behavioursDetail"))],
        ["Risk", yes(risk, v("riskDetail"))],
        ["Present", present === "yes" ? v("presentWho") : ""],
      ],
    },
  ];
  const pickPerson = (p: PatientHit | null) => {
    if (kind === "family") {
      setFamily(p?.id ?? null);
      return;
    }
    setKnown(p && { id: p.id, name: p.name });
    if (!p) return;
    const [y, m, d] = (p.dateOfBirth ?? "").split("-");
    setF((x) => ({
      ...x,
      first: p.firstName,
      last: p.lastName,
      dob: y && m && d ? `${d}/${m}/${y}` : "",
      // A made-up address stands in for an email nobody gave.
      email: p.email.endsWith(".invalid") ? "" : p.email,
      phone: p.phone,
      street: p.street,
      suburb: p.suburb === "To confirm" ? "" : p.suburb,
      postcode: p.postcode,
      bookName: x.bookName || p.name,
      bookPhone: x.bookPhone || p.phone,
    }));
    setProgram(
      PROGRAMS.find(
        (x) => x === (p.funding === "Workers Compensation" ? "Workers Comp" : p.funding),
      ) ?? "NDIS",
    );
  };

  return (
    <div className="space-y-4">
      <div ref={card} className="@container rounded-card border border-border bg-surface">
        <div
          ref={strip}
          className="scroll-mt-[calc(var(--topbar-h)+16px)] border-b border-border px-6 pt-4 pb-3"
        >
          <StepStrip steps={steps} current={step} visited={visited} gaps={gaps} onStep={toStep} />
        </div>
        <FlaggedFields value={flagged}>
          <div className="px-6 py-5">
            <h2 ref={heading} tabIndex={-1} className="sr-only">
              {here.label}
            </h2>
            {step === "patient" && (
              <>
                {canSayWho && (
                  <div className="mb-5">
                    <p className="text-caption font-semibold text-ink-700">Who is this for?</p>
                    <div
                      role="radiogroup"
                      aria-label="Who is this for"
                      className="mt-1.5 flex flex-wrap gap-2"
                    >
                      {(
                        [
                          ["new", "Someone new"],
                          ["family", "Family of a patient"],
                          ["existing", "Existing patient, new service"],
                        ] as const
                      )
                        .filter(([id]) => adding || id !== "existing")
                        .map(([id, label]) => (
                          <Pick
                            key={id}
                            radio
                            on={kind === id}
                            onClick={() => {
                              setKind(id);
                              setAsk(null);
                              setFamily(null);
                              setKnown(null);
                              if (id !== "family") setAccess((x) => ({ ...x, email: "" }));
                            }}
                          >
                            {label}
                          </Pick>
                        ))}
                    </div>
                    {kind !== "new" && (
                      <div data-field="The patient">
                        <PatientSearch
                          key={kind}
                          label={kind === "family" ? "Main patient" : "Find the patient"}
                          hint={
                            kind === "family"
                              ? "They manage this person's care from their own account."
                              : "Their details are filled in below, and the service is added to the record they already have."
                          }
                          chosen={kind === "family" ? firstFamily : undefined}
                          onPick={pickPerson}
                        />
                        {flagged.has("The patient") && <Why>{flagged.get("The patient")}</Why>}
                      </div>
                    )}
                  </div>
                )}
                <Heading part="patient">Patient</Heading>
                <Grid>
                  <Text label="First name" req value={v("first")} onChange={set("first")} />
                  <Text label="Last name" req value={v("last")} onChange={set("last")} />
                  <Text
                    label="Date of birth"
                    req
                    value={v("dob")}
                    onChange={set("dob")}
                    placeholder="dd/mm/yyyy"
                    suffix={age !== null ? `${age} yrs` : undefined}
                  />
                  {ownEmail && (
                    <Text
                      label="Patient email"
                      req={!hasRecord}
                      value={v("email")}
                      onChange={(email) => {
                        set("email")(email);
                        // An account found for the last email says nothing about this one.
                        setAsk(null);
                        setAccess((x) => ({ ...x, account: null, accountEmail: "" }));
                      }}
                      type="email"
                      hint="They sign in with this. For a child, use their parent or carer's."
                    />
                  )}
                  <Text
                    label="Patient phone"
                    value={v("phone")}
                    onChange={set("phone")}
                    placeholder="Optional"
                    type="tel"
                  />
                </Grid>
                {managed && (
                  <p className="mt-3 text-small text-ink-500">
                    No email needed: {asked ? asked.by : "the main patient"} manages their care from
                    their own account.
                  </p>
                )}
                <Sub>Current address in Queensland</Sub>
                <Grid>
                  <Text label="Street address" req value={v("street")} onChange={set("street")} />
                  <Text label="Suburb" req value={v("suburb")} onChange={set("suburb")} />
                  <Text
                    label="Postcode"
                    req
                    value={v("postcode")}
                    onChange={set("postcode")}
                    inputMode="numeric"
                  />
                </Grid>
                {duplicate && (
                  <Note tone="over">Possible duplicate: {duplicate}. Check before saving.</Note>
                )}
                <Heading rule part="referral">
                  How they came to us
                </Heading>
                <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
                  <Choose
                    label="How it came in"
                    value={channel}
                    onChange={(x) => {
                      const c = CHANNELS.find((y) => y === x);
                      if (c) cameBy(c);
                    }}
                    options={[...CHANNELS]}
                  />
                  <Text label="Received" value={v("received")} onChange={set("received")} />
                  <Choose
                    label="The referrer is"
                    value={v("referrerType")}
                    onChange={set("referrerType")}
                    options={REFERRER_TYPES}
                  />
                  <Text
                    label="Referrer name"
                    value={v("referrerName")}
                    onChange={set("referrerName")}
                  />
                  {/* Our own team doesn't write down how to reach itself. */}
                  {!(adding && channel === "From our team") && (
                    <>
                      <Text label="Organisation" value={v("org")} onChange={set("org")} />
                      <Text
                        label="Referrer email"
                        value={v("referrerEmail")}
                        onChange={set("referrerEmail")}
                        type="email"
                      />
                      <Text
                        label="Referrer phone"
                        value={v("referrerPhone")}
                        onChange={set("referrerPhone")}
                        type="tel"
                      />
                    </>
                  )}
                </div>
                {(editing?.emailId || editing?.documents.some((d) => d.kind === "email")) && (
                  <div className="mt-4 grid gap-3 @md:grid-cols-2">
                    <Saved
                      icon={Mail}
                      title={`${channel === "Fax" ? "Fax" : "Email"}: ${name}`}
                      sub="saved with the referral"
                    />
                  </div>
                )}
                <div data-field="Agreed to be referred">
                  <Tick on={consentToRefer} onChange={setConsentToRefer} className="mt-5">
                    {adding
                      ? `${v("first") || "This person"}, or whoever decides for them, has agreed to be added`
                      : `Referrer confirms they have consent or legal authority to refer ${v("first") || "this person"}`}
                    <span className="text-over" aria-label="required">
                      *
                    </span>
                  </Tick>
                  {flagged.has("Agreed to be referred") && (
                    <Why>{flagged.get("Agreed to be referred")}</Why>
                  )}
                </div>
                <Tick on={consentSigned} onChange={setConsentSigned} className="mt-2">
                  Signed consent to collect and share information is attached (can follow later)
                </Tick>
              </>
            )}
            {step === "funding" && (
              <>
                <Heading part="funding">Funding</Heading>
                <div role="radiogroup" aria-label="Funding" className="flex flex-wrap gap-2">
                  {PROGRAMS.map((p) => (
                    <Pick key={p} radio on={program === p} onClick={() => setProgram(p)}>
                      {p}
                    </Pick>
                  ))}
                </div>
                {(program === "NDIS" || program === "Early Childhood") && (
                  <>
                    <Grid>
                      <Text
                        label="NDIS plan number"
                        req={!hasRecord}
                        value={v("planNumber")}
                        onChange={set("planNumber")}
                        placeholder="431 234 567"
                      />
                      <Text
                        label="Plan start date"
                        value={v("planStart")}
                        onChange={set("planStart")}
                        placeholder="dd/mm/yyyy"
                      />
                      <Text
                        label="Plan end date"
                        req={!hasRecord}
                        value={v("planEnd")}
                        onChange={set("planEnd")}
                        placeholder="dd/mm/yyyy"
                      />
                      <Choose
                        label="Plan type"
                        req={!hasRecord}
                        value={v("planType")}
                        onChange={set("planType")}
                        options={["Plan managed", "Self-managed", "Agency managed"]}
                      />
                      <Choose
                        label="Funding periods in the plan?"
                        req={!hasRecord}
                        value={v("periods")}
                        onChange={set("periods")}
                        options={["Yes", "No"]}
                      />
                      {v("periods") === "Yes" && (
                        <Text
                          label="Funding period details"
                          value={v("periodDetails")}
                          onChange={set("periodDetails")}
                          placeholder="Released every 3 months"
                        />
                      )}
                    </Grid>
                    {planManaged && (
                      <>
                        <Sub>Plan manager</Sub>
                        <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
                          <Text
                            label="Plan manager company"
                            req
                            value={v("pmCompany")}
                            onChange={set("pmCompany")}
                          />
                          <Text
                            label="Plan manager email"
                            req
                            value={v("pmEmail")}
                            onChange={set("pmEmail")}
                            type="email"
                          />
                        </div>
                      </>
                    )}
                  </>
                )}
                {program === "Aged Care" && (
                  <Grid>
                    <Text
                      label="My Aged Care referral code"
                      value={v("macCode")}
                      onChange={set("macCode")}
                      placeholder="1-ABCD1234"
                    />
                  </Grid>
                )}
                {program === "DVA" && (
                  <Grid>
                    <Text
                      label="GP referral (D904)"
                      value={v("dvaGp")}
                      onChange={set("dvaGp")}
                      placeholder="GP name"
                    />
                    <Text label="DVA file number" value={v("dvaFile")} onChange={set("dvaFile")} />
                    <Text
                      label="Referral expiry"
                      value={v("dvaExpiry")}
                      onChange={set("dvaExpiry")}
                      placeholder="dd/mm/yyyy"
                    />
                  </Grid>
                )}
                {program === "Workers Comp" && (
                  <Grid>
                    <Text label="Claim number" value={v("claim")} onChange={set("claim")} />
                    <Text label="Insurer" value={v("insurer")} onChange={set("insurer")} />
                    <Text
                      label="Case manager"
                      value={v("caseManager")}
                      onChange={set("caseManager")}
                    />
                  </Grid>
                )}
                {program === "DVA" && (
                  <Note tone="available">
                    DVA covers 12 sessions or until the referral ends, whichever comes first.
                  </Note>
                )}
                {program !== "Private" && (
                  <Tick on={fundingConfirmed} onChange={setFundingConfirmed} className="mt-4">
                    Funding for {disciplines.join(" and ") || "the services"} is confirmed in
                    writing
                  </Tick>
                )}
                {hasRecord ? (
                  <Note tone="available">
                    Their plan is already on their record. Fill this in only if it has changed.
                  </Note>
                ) : (
                  program !== "NDIS" &&
                  program !== "Early Childhood" &&
                  program !== "Private" && (
                    <Note tone="available">
                      You can approve without these and add them once you have them.
                    </Note>
                  )
                )}
                <Heading
                  rule
                  part="contacts"
                  aside={
                    <Tick small on={sameAsReferrer} onChange={setSameAsReferrer}>
                      Same as referrer
                    </Tick>
                  }
                >
                  Support coordinator
                </Heading>
                {!sameAsReferrer && (
                  <Grid>
                    <Text label="Name" value={sc.scName} onChange={set("scName")} />
                    <Text label="Email" value={sc.scEmail} onChange={set("scEmail")} type="email" />
                    <Text label="Phone" value={sc.scPhone} onChange={set("scPhone")} type="tel" />
                  </Grid>
                )}

                <Heading rule>Who signs the service agreement</Heading>
                <Grid>
                  <Choose
                    label="Who signs"
                    value={v("signWho")}
                    onChange={set("signWho")}
                    options={SIGNERS}
                  />
                  <Text
                    label="Role"
                    value={v("signRole")}
                    onChange={set("signRole")}
                    placeholder="Mother"
                  />
                  <Text label="Name" value={v("signName")} onChange={set("signName")} />
                  <Text
                    label="Email"
                    value={v("signEmail")}
                    onChange={set("signEmail")}
                    type="email"
                  />
                  <Text
                    label="Phone"
                    value={v("signPhone")}
                    onChange={set("signPhone")}
                    type="tel"
                  />
                </Grid>
                <p className="mt-3 text-caption text-ink-500">
                  The service agreement goes to this person once the patient is approved.
                </p>

                <Heading
                  rule
                  aside={
                    <Tick small on={sameAsSignatory} onChange={setSameAsSignatory}>
                      Same as who signs
                    </Tick>
                  }
                >
                  Who books visits
                </Heading>
                <Grid>
                  {!sameAsSignatory && (
                    <>
                      <Choose
                        label="Who books visits"
                        value={book.bookWho}
                        onChange={set("bookWho")}
                        options={BOOKERS}
                      />
                      <Text label="Name" value={book.bookName} onChange={set("bookName")} />
                      <Text
                        label="Phone"
                        value={book.bookPhone}
                        onChange={set("bookPhone")}
                        type="tel"
                      />
                      <Text
                        label="Email"
                        value={book.bookEmail}
                        onChange={set("bookEmail")}
                        type="email"
                      />
                    </>
                  )}
                  <Choose
                    label="Contact by"
                    value={v("bookBy")}
                    onChange={set("bookBy")}
                    options={["Phone call", "Text message", "Email", "Other"]}
                  />
                  <Text
                    label="Best time"
                    value={v("bookBest")}
                    onChange={set("bookBest")}
                    placeholder="Weekdays after 3 pm"
                  />
                </Grid>
              </>
            )}
            {step === "care" && (
              <>
                <Heading part="supports">
                  Services <span className="text-over">*</span>
                </Heading>
                {flagged.has("Services") && <Why>{flagged.get("Services")}</Why>}
                <div
                  data-field="Services"
                  className="-mx-2 grid gap-x-4 gap-y-0.5 @md:grid-cols-2 @3xl:grid-cols-3"
                >
                  {SERVICES.map((s) => {
                    const on = ticked.includes(s.name);
                    return (
                      <label
                        key={s.name}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 text-small text-ink-900 md:min-h-9",
                          on ? "bg-accent-tint font-semibold" : "hover:bg-sunken",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setTicked((t) => (on ? t.filter((x) => x !== s.name) : [...t, s.name]))
                          }
                          className="size-4 accent-(--color-accent-fill)"
                        />
                        {s.name}
                      </label>
                    );
                  })}
                </div>
                {ticked.length > 0 && (
                  <>
                    <Sub>How often</Sub>
                    <div className="divide-y divide-border">
                      {ticked.map((t) => (
                        <div
                          key={t}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                        >
                          <span className="text-small font-semibold text-ink-900">{t}</span>
                          <div
                            role="radiogroup"
                            aria-label={`How often for ${t}`}
                            className="flex flex-wrap gap-1.5"
                          >
                            {(t === "Nursing" ? NURSING_OFTEN : OFTEN).map((o) => (
                              <Pick
                                key={o}
                                small
                                on={often[t] === o}
                                onClick={() => setOften((x) => ({ ...x, [t]: o }))}
                                radio
                              >
                                {o}
                              </Pick>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    {ticked.some((t) => !SERVICES.find((s) => s.name === t)?.discipline) && (
                      <Note tone="watch">
                        Podiatry and Other aren&apos;t delivered by our therapists; admin arranges
                        them with the family.
                      </Note>
                    )}
                  </>
                )}
                <div className="mt-4 max-w-sm">
                  <Choose
                    label="How soon"
                    value={v("urgency")}
                    onChange={set("urgency")}
                    options={["Routine", "Within 2 weeks", "Urgent"]}
                  />
                </div>
                <Heading rule part="visits">
                  Visits
                </Heading>
                <p
                  data-field="Preferred locations"
                  className="text-caption font-semibold text-ink-700"
                >
                  Preferred locations <span className="text-over">*</span> · pick one or more{" "}
                  {flagged.has("Preferred locations") && (
                    <Why>{flagged.get("Preferred locations")}</Why>
                  )}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PLACES.map(({ id, icon: Icon }) => (
                    <Pick
                      key={id}
                      on={places.includes(id)}
                      onClick={() =>
                        setPlaces((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
                      }
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {id}
                    </Pick>
                  ))}
                </div>
                {places.includes("Home") && (
                  <>
                    <div className="mt-6 flex items-center justify-between gap-3">
                      <Sub flush>Home address</Sub>
                      <Tick small on={sameAddress} onChange={setSameAddress}>
                        Same as current address
                      </Tick>
                    </div>
                    {!sameAddress && (
                      <Text
                        label="Home address"
                        value={v("homeAddress")}
                        onChange={set("homeAddress")}
                      />
                    )}
                  </>
                )}
                {places.includes("School") && (
                  <>
                    <Sub>School</Sub>
                    <div className="grid gap-4 @md:grid-cols-2">
                      <Text
                        label="School name and address"
                        value={v("schoolName")}
                        onChange={set("schoolName")}
                      />
                      <Text
                        label="School contact"
                        value={v("schoolContact")}
                        onChange={set("schoolContact")}
                      />
                      <Text
                        label="School contact email"
                        value={v("schoolEmail")}
                        onChange={set("schoolEmail")}
                        type="email"
                      />
                      <Text
                        label="School contact phone"
                        value={v("schoolPhone")}
                        onChange={set("schoolPhone")}
                        type="tel"
                      />
                    </div>
                  </>
                )}
                {places.some((p) =>
                  ["Daycare", "Day program", "Other community place"].includes(p),
                ) && (
                  <>
                    <Sub>
                      {places
                        .filter((p) =>
                          ["Daycare", "Day program", "Other community place"].includes(p),
                        )
                        .join(", ")}
                    </Sub>
                    <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
                      <Text label="Place name" value={v("placeName")} onChange={set("placeName")} />
                      <Text
                        label="Address"
                        value={v("placeAddress")}
                        onChange={set("placeAddress")}
                      />
                      <Text
                        label="Contact person"
                        value={v("placeContact")}
                        onChange={set("placeContact")}
                      />
                    </div>
                  </>
                )}

                <Heading rule part="safety">
                  Health and safety
                </Heading>
                <Text
                  label="Accepted or primary diagnosis"
                  value={v("diagnosis")}
                  onChange={set("diagnosis")}
                />
                <Question
                  label="Behaviours of concern?"
                  req
                  value={behaviours}
                  onChange={setBehaviours}
                />
                {behaviours === "yes" && (
                  <Area
                    label="Details, if you have them"
                    value={v("behavioursDetail")}
                    onChange={set("behavioursDetail")}
                  />
                )}
                <Question
                  label="Any known risk to the therapist?"
                  req
                  value={risk}
                  onChange={setRisk}
                />
                {risk === "yes" && (
                  <Area
                    label="Details, if you have them"
                    value={v("riskDetail")}
                    onChange={set("riskDetail")}
                  />
                )}
                <Question
                  label="Does someone need to be present?"
                  value={present}
                  onChange={setPresent}
                />
                {present === "yes" && (
                  <div className="mt-3 max-w-sm">
                    <Choose
                      label="Who needs to be present"
                      value={v("presentWho")}
                      onChange={set("presentWho")}
                      options={["Parent", "Support worker", "Other"]}
                    />
                  </div>
                )}
                {(behaviours === "yes" || risk === "yes") && (
                  <Note tone="watch">
                    A Yes here means the clinical lead checks the referral before a decision.
                  </Note>
                )}
                <Heading rule>Goals, comments and files</Heading>
                <div className="grid gap-4 @md:grid-cols-2">
                  <Area label="NDIS goals, if known" value={v("goals")} onChange={set("goals")} />
                  <Area
                    label="Comments or servicing needs"
                    value={v("comments")}
                    onChange={set("comments")}
                  />
                  {files.map((x) => (
                    <Saved key={x.name} icon={FileText} title={x.name} sub="added when you save" />
                  ))}
                  <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-border-strong px-4 py-3 text-small font-semibold text-accent hover:bg-sunken">
                    <Upload className="size-4" aria-hidden="true" />
                    Add files · PDF, JPG, PNG, Word · up to 5 MB
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                      className="sr-only"
                      onChange={(e) => {
                        const list = [...(e.target.files ?? [])];
                        const big = list.filter((x) => x.size > 5 * 1024 * 1024);
                        if (big.length)
                          toast(`${big.map((x) => x.name).join(", ")} is over 5 MB`, {
                            tone: "error",
                          });
                        setFiles((fs) => [
                          ...fs,
                          ...list.filter(
                            (x) => x.size <= 5 * 1024 * 1024 && !fs.some((y) => y.name === x.name),
                          ),
                        ]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </>
            )}
            {step === "review" && (
              <>
                {/* A duplicate the referral is already marked with is settled above the steps. */}
                {duplicate && !blocked && (
                  <Note tone="over">Possible duplicate: {duplicate}. Check before approving.</Note>
                )}
                <div className="divide-y divide-border">
                  {summary.map((x) => (
                    <SummaryRow
                      key={x.part}
                      part={x.part}
                      rows={x.rows}
                      gaps={gaps.filter((g) => g.part === x.part)}
                      onEdit={(field) => toStep(PARTS[x.part].step, field ?? `part-${x.part}`)}
                    />
                  ))}
                </div>
                {riskWaits && !blocked && (
                  <Note tone="watch">
                    A risk is reported, so the clinical lead checks this before{" "}
                    {v("first") || "they"} can be approved.
                  </Note>
                )}
                <div id="intake-access" className="scroll-mt-[calc(var(--topbar-h)+16px)]">
                  <Heading rule>Patient portal</Heading>
                  {known || editing?.liveClientId ? (
                    <p className="text-small text-ink-700">
                      {v("first") || "They"} already has a record, and keeps the sign-in they have.
                    </p>
                  ) : (
                    <PortalAccessFields
                      name={v("first") || "this person"}
                      value={access}
                      ask={ask}
                      bare
                      email={asked || managed ? undefined : v("email")}
                      managed={kind === "family" && !asked}
                      requested={asked && { ...asked, adult }}
                      onChange={(patch) => {
                        if (patch.email !== undefined) setAsk(null);
                        setAccess((x) => ({
                          ...x,
                          ...(patch.email !== undefined ? { account: null, accountEmail: "" } : {}),
                          ...patch,
                        }));
                      }}
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </FlaggedFields>
        <footer className="sticky bottom-0 z-10 rounded-b-card border-t border-border bg-surface px-6 py-3.5">
          {step === "review" && (
            <p className="mb-3 text-small text-ink-700" aria-live="polite">
              {blocked ??
                (gaps.length
                  ? `${gaps.length === 1 ? "One answer is" : `${gaps.length} answers are`} still needed before you can approve.`
                  : riskWaits
                    ? "The clinical lead checks the reported risk before they can be approved."
                    : !answered
                      ? asked
                        ? "Record that they agree to being managed, under Patient portal."
                        : "Say who the email belongs to, under Patient portal."
                      : "Once approved, they move to Matching for a therapist.")}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {index > 0 && (
              <Button onClick={() => toStep(steps[index - 1]?.id ?? step)}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back
              </Button>
            )}
            {step === "review" && decisions && (
              <Menu label="Other decisions" up items={decisions} />
            )}
            <span className="ml-auto flex flex-wrap gap-2">
              {onCancel && (
                <Button variant="ghost" onClick={onCancel}>
                  Cancel
                </Button>
              )}
              <Button
                variant={!accepting && !next ? "primary" : "secondary"}
                loading={busy === "keep"}
                disabled={!!busy}
                onClick={() => void save("keep")}
              >
                {adding ? "Save for later" : "Save changes"}
              </Button>
              {next && (
                <Button variant="primary" disabled={!!busy} onClick={() => toStep(next.id)}>
                  Next: {next.label}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              )}
              {accepting && step === "review" && (
                <Button
                  variant="primary"
                  loading={busy === "approve"}
                  disabled={!!busy || !!blocked || gaps.length > 0 || !answered}
                  onClick={() => void save("approve")}
                >
                  {approveLabel}
                </Button>
              )}
            </span>
          </div>
        </footer>
      </div>
      {(step === "review" || !accepting) && aside}
    </div>
  );
}

/** A part of a step, with room for a "same as" tick beside it. */
function Heading({
  children,
  aside,
  rule,
  part,
}: {
  children: ReactNode;
  aside?: ReactNode;
  rule?: boolean;
  /** Where Edit on the review lands. */
  part?: PartId | "safety";
}) {
  return (
    <div
      data-field={part && `part-${part}`}
      className={cn(
        "mb-3 flex scroll-mt-[calc(var(--topbar-h)+16px)] flex-wrap items-center justify-between gap-3",
        rule && "mt-6 border-t border-border pt-5",
      )}
    >
      <h3 className="flex items-center gap-2.5 text-section font-semibold text-ink-900">
        {part && <PartIcon part={part} />}
        <span>{children}</span>
      </h3>
      {aside}
    </div>
  );
}
