"use client";

import {
  Baby,
  CircleCheck,
  FileText,
  Info,
  Mail,
  MapPin,
  Minus,
  Upload,
  Users,
  House,
  School,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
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
import { adminsOf } from "@/lib/admin-flow/derive";
import { buildChecks, disciplinesOf, SERVICES } from "@/lib/admin-flow/intake";
import { api } from "@/lib/live/client";
import type { LoginAsk, LoginResult } from "@/lib/live/family-rules";
import type { PortalAccessDto } from "@/lib/live/types";
import { MatchInForm, offerFrom, type FormOffer } from "./match-in-form";
import { LoginDetails, PortalAccessFields, type PortalAccess } from "../portal-access";
import { PatientSearch, type PatientHit } from "./patient-search";
import { act } from "../use-flow";
import { channelIcon } from "../ui";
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
type YesNo = "" | "yes" | "no";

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

function endsAfterToday(date: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date.trim());
  if (!m) return false;
  const key = Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]);
  return key > Number(isoOfDay(0).replaceAll("-", ""));
}

function fromReferral(r: Referral): Form {
  const [street = "", rest = ""] = r.address.split(", ");
  const known = {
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
    behavioursDetail: r.behaviours ?? "",
    riskDetail: r.risk ?? "",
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
 * The one intake form. Blank for someone new, filled in for anybody who is waiting, and still
 * correctable once they have been decided. Approving is the same action whichever way they came.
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
  decisions?: ReactNode;
  aside?: ReactNode;
  onSaved: (id: string | null) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const adding = !editing;
  const editId = editing?.id;
  const accepting =
    adding ||
    editing.stage === "needs-review" ||
    editing.stage === "needs-info" ||
    editing.stage === "waitlisted";
  const [kind, setKind] = useState<"new" | "family" | "existing">(
    startFamily ? "family" : startExisting ? "existing" : "new",
  );
  const [family, setFamily] = useState<string | null>(startFamily ?? null);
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
  const [offer, setOffer] = useState<FormOffer | null>(null);
  const [done, setDone] = useState<LoginResult | null>(null);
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
  const [owner, setOwner] = useState(me);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"approve" | "keep" | null>(null);
  const loaded = useRef(false);
  const newId = useRef<string | null>(null);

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
    setConsentToRefer(true);
    setPlaces(editing.visitsAt.split(" and ").map((p) => p.trim()));
    setBehaviours(editing.behaviours ? "yes" : "no");
    setRisk(editing.risk ? "yes" : "no");
    setPresent(editing.present ? "yes" : "no");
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
    setOwner(editing.owner ?? me);
  }, [editing, me]);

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
  const placesOk =
    places.length > 0 &&
    (!places.includes("Home") || sameAddress || !!v("homeAddress")) &&
    (!places.includes("School") || !!v("schoolName").trim());
  const checks = buildChecks({
    program,
    participant: !!v("first").trim() && !!v("last").trim() && age !== null,
    address: !!v("street").trim() && !!v("suburb").trim() && /^4\d{3}$/.test(v("postcode").trim()),
    duplicate: !!duplicate,
    funding: fundingOk(),
    planManager: planManaged ? !!v("pmCompany").trim() && /@/.test(v("pmEmail")) : null,
    contacts:
      !!v("signWho") &&
      !!v("signName").trim() &&
      /@/.test(v("signEmail")) &&
      !!book.bookName.trim() &&
      !!book.bookPhone.trim(),
    locationAndSafety:
      placesOk &&
      behaviours !== "" &&
      risk !== "" &&
      (behaviours !== "yes" || !!v("behavioursDetail").trim()) &&
      (risk !== "yes" || !!v("riskDetail").trim()),
    supports: ticked.length > 0 && ticked.every((t) => !!often[t]),
    consentSigned,
    fundingConfirmed,
    disciplines,
  });
  const missing = checks.filter((c) => !c.ok);

  const services = disciplines.map((d) => {
    const first = ticked.find((t) => SERVICES.find((s) => s.name === t)?.discipline === d);
    return { discipline: d, freq: (first && often[first]) || "Fortnightly" };
  });
  // Matching reads a referral, so the unsaved answers are shown to it as one.
  const soFar: Referral = {
    id: editing?.id ?? "",
    first: v("first"),
    last: v("last"),
    age: age ?? 0,
    dob: v("dob"),
    suburb: v("suburb").trim(),
    address: "",
    postcode: v("postcode"),
    program,
    channel,
    cameBy: "",
    referrer: { type: "", name: "" },
    receivedD: 0,
    receivedMin: 0,
    stage: "ready",
    owner: null,
    checks: [],
    pills: [],
    diagnosis: v("diagnosis"),
    services: services.map((s) => ({ ...s, places: places[0] ?? "Home", urgency: "Routine" })),
    visitsAt: places.join(" and "),
    signatory: "",
    booksVisits: "",
    bookingContact: { name: "", relation: "", phone: "", method: "text" },
    behaviours: null,
    risk: null,
    present: null,
    activity: [],
    documents: [],
  };
  const riskWaits =
    (behaviours === "yes" || risk === "yes") &&
    !(
      editing?.clinicalCheck &&
      (editing.behaviours ?? "") === (behaviours === "yes" ? v("behavioursDetail") : "") &&
      (editing.risk ?? "") === (risk === "yes" ? v("riskDetail") : "")
    );
  const asked = editing?.request;
  const adult = age === null || age >= 18;
  const answered =
    known || editing?.liveClientId
      ? true
      : asked
        ? asked.origin === "self" || !adult || access.adultConsent
        : !ask ||
          access.account === "connect" ||
          (access.account === "family" &&
            !!access.relationship &&
            (!ask.adult || access.adultConsent));

  const stop = (section: number, why: string) => {
    toast(why, { tone: "error" });
    document.getElementById(`ref-s${section}`)?.scrollIntoView({ behavior: "smooth" });
  };

  /** Approve them, keep them for a later decision, or save corrections to what was sent. */
  const save = async (how: "approve" | "keep") => {
    const approving = how === "approve";
    // Without the consent tick it is kept as a draft, and the referrer isn't told it arrived.
    const draft = !approving && !consentToRefer;
    if (!v("first").trim() || !v("last").trim()) {
      toast("Add the patient's first and last name", { tone: "error" });
      document.getElementById("ref-s2")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (kind === "family" && !family) return stop(0, "Choose the main patient in their family");
    if (kind === "existing" && !known) return stop(0, "Find the patient this is for");
    if (approving && !consentToRefer) {
      toast("The referrer needs to confirm consent or legal authority to refer", { tone: "error" });
      document.getElementById("ref-s1")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (approving) {
      if (age === null) return stop(2, "Add their date of birth as dd/mm/yyyy");
      if (!v("suburb").trim()) return stop(2, "Add the suburb they live in");
      if (behaviours === "yes" && !v("behavioursDetail").trim())
        return stop(8, "Describe the behaviours of concern");
      if (risk === "yes" && !v("riskDetail").trim())
        return stop(8, "Describe the risk to the therapist");
      if (behaviours === "" || risk === "")
        return stop(8, "Answer the behaviour and risk questions");
      if (!disciplines.length) return stop(9, "Choose at least one service we deliver");
      if (!answered)
        return stop(
          10,
          asked ? "Record that they agree to being managed" : "Say who the email belongs to",
        );
      if (offer && !riskWaits && !offerFrom(state, soFar, offer))
        return stop(11, "That therapist no longer fits. Choose again, or match later");
    }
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
        ? { requestId, send: true, offer: offerFrom(state, soFar, offer) ?? undefined, ...access }
        : {}),
      form: {
        ...f,
        ...sc,
        ...book,
        channel,
        program,
        age: age ?? 0,
        owner,
        places: places.join(" and "),
        behaviours: behaviours === "yes" ? v("behavioursDetail") : "",
        risk: risk === "yes" ? v("riskDetail") : "",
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
      document.getElementById("ref-s10")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const id = answer.referralId ?? editing?.id;
    newId.current = id ?? null;
    if (answer.login) setDone(answer.login);
    else onSaved(id ?? null);
  };
  const approveLabel = riskWaits
    ? "Save for clinical check"
    : offer
      ? adding
        ? "Add and send offer"
        : "Approve and send offer"
      : adding
        ? "Add patient"
        : "Approve";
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
    <div className="grid items-start gap-5 @3xl/person:grid-cols-[minmax(0,1fr)_260px]">
      <div className="@container rounded-card border border-border bg-surface">
        {adding && (
          <section id="ref-s0" className="border-b border-border p-5">
            <h2 className="text-section font-semibold text-ink-900">Who is this for?</h2>
            <div
              role="radiogroup"
              aria-label="Who is this for"
              className="mt-3 flex flex-wrap gap-2"
            >
              {(
                [
                  ["new", "Someone new"],
                  ["family", "Family of a patient"],
                  ["existing", "Existing patient, new service"],
                ] as const
              ).map(([id, label]) => (
                <Pick
                  key={id}
                  radio
                  on={kind === id}
                  onClick={() => {
                    setKind(id);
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
              <PatientSearch
                key={kind}
                label={kind === "family" ? "Main patient" : "Find the patient"}
                hint={
                  kind === "family"
                    ? "They manage this person's care from their own account."
                    : "Their details are filled in below, and the service is added to the record they already have."
                }
                chosen={kind === "family" ? (startFamily ?? undefined) : undefined}
                onPick={pickPerson}
              />
            )}
          </section>
        )}
        <Section n={1} title="How it came in">
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => {
              const Icon = channelIcon[c];
              return (
                <Pick key={c} on={channel === c} onClick={() => cameBy(c)}>
                  <Icon className="size-4" aria-hidden="true" />
                  {c}
                </Pick>
              );
            })}
          </div>
          <Grid>
            <Text label="Received" req value={v("received")} onChange={set("received")} />
            <Choose
              label="The referrer is"
              req
              value={v("referrerType")}
              onChange={set("referrerType")}
              options={REFERRER_TYPES}
            />
            <Text
              label="Referrer name"
              req
              value={v("referrerName")}
              onChange={set("referrerName")}
            />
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
          </Grid>
          {(editing?.emailId || editing?.documents.some((d) => d.kind === "email")) && (
            <div className="mt-4 grid gap-3 @md:grid-cols-2">
              <Saved
                icon={Mail}
                title={`${channel === "Fax" ? "Fax" : "Email"}: ${name}`}
                sub="saved with the referral"
              />
            </div>
          )}
          <Tick on={consentToRefer} onChange={setConsentToRefer} className="mt-4">
            {adding
              ? `${v("first") || "This person"}, or whoever decides for them, has agreed to be added`
              : `Referrer confirms they have consent or legal authority to refer ${v("first") || "this person"}`}
          </Tick>
        </Section>

        <Section n={2} title="Patient">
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
            <Text
              label="Patient email"
              value={v("email")}
              onChange={set("email")}
              placeholder="Optional · for the patient app"
              type="email"
            />
            <Text
              label="Patient phone"
              value={v("phone")}
              onChange={set("phone")}
              placeholder="Optional"
              type="tel"
            />
          </Grid>
          <Sub>Current address</Sub>
          <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-[2fr_1.2fr_100px_120px]">
            <Text label="Street address" req value={v("street")} onChange={set("street")} />
            <Text label="Suburb" req value={v("suburb")} onChange={set("suburb")} />
            <Choose label="State" req value="QLD" onChange={() => undefined} options={["QLD"]} />
            <Text
              label="Postcode"
              req
              value={v("postcode")}
              onChange={set("postcode")}
              inputMode="numeric"
            />
          </div>
          {name &&
            (duplicate ? (
              <Note tone="over">Possible duplicate: {duplicate}. Check before saving.</Note>
            ) : (
              <Note tone="healthy">
                Checked for duplicates: no referral or patient matches this name, date of birth and
                address.
              </Note>
            ))}
        </Section>

        <Section n={3} title="Funding">
          <div className="flex flex-wrap gap-2">
            {PROGRAMS.map((p) => (
              <Pick key={p} on={program === p} onClick={() => setProgram(p)}>
                {p}
              </Pick>
            ))}
          </div>
          {(program === "NDIS" || program === "Early Childhood") && (
            <>
              <Grid>
                <Text
                  label="NDIS plan number"
                  req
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
                  req
                  value={v("planEnd")}
                  onChange={set("planEnd")}
                  placeholder="dd/mm/yyyy"
                />
                <Choose
                  label="Plan type"
                  req
                  value={v("planType")}
                  onChange={set("planType")}
                  options={["Plan managed", "Self-managed", "Agency managed"]}
                />
                <Choose
                  label="Funding periods in the plan?"
                  req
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
                  <div className="grid gap-3 @md:grid-cols-2">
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
                req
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
                req
                value={v("dvaGp")}
                onChange={set("dvaGp")}
                placeholder="GP name"
              />
              <Text label="DVA file number" req value={v("dvaFile")} onChange={set("dvaFile")} />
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
              <Text label="Claim number" req value={v("claim")} onChange={set("claim")} />
              <Text label="Insurer" req value={v("insurer")} onChange={set("insurer")} />
              <Text label="Case manager" value={v("caseManager")} onChange={set("caseManager")} />
            </Grid>
          )}
          {program === "DVA" && (
            <Note tone="available">
              DVA covers 12 sessions or until the referral ends, whichever comes first.
            </Note>
          )}
          {program !== "Private" && (
            <Tick on={fundingConfirmed} onChange={setFundingConfirmed} className="mt-4">
              Funding for {disciplines.join(" and ") || "the services"} is confirmed in writing
            </Tick>
          )}
          <Note tone="available">
            Plan manager fields show only for plan-managed plans. Other programs show their own
            fields: <b>Aged Care</b> referral code · <b>DVA</b> GP referral, DVA file number,
            expiry, 12 sessions · <b>Workers Comp</b> claim number, insurer, case manager ·{" "}
            <b>Private</b> nothing extra.
          </Note>
        </Section>

        <Section
          n={4}
          title="Support coordinator"
          aside={
            <Tick small on={sameAsReferrer} onChange={setSameAsReferrer}>
              Same as referrer
            </Tick>
          }
        >
          <Grid>
            <Text
              label="Name"
              value={sc.scName}
              onChange={set("scName")}
              disabled={sameAsReferrer}
            />
            <Text
              label="Email"
              value={sc.scEmail}
              onChange={set("scEmail")}
              disabled={sameAsReferrer}
              type="email"
            />
            <Text
              label="Phone"
              value={sc.scPhone}
              onChange={set("scPhone")}
              disabled={sameAsReferrer}
              type="tel"
            />
          </Grid>
        </Section>

        <Section n={5} title="Service agreement signatory">
          <Grid>
            <Choose
              label="Who signs"
              req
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
            <span className="hidden @3xl:block" />
            <Text label="Name" req value={v("signName")} onChange={set("signName")} />
            <Text
              label="Email"
              req
              value={v("signEmail")}
              onChange={set("signEmail")}
              type="email"
            />
            <Text label="Phone" value={v("signPhone")} onChange={set("signPhone")} type="tel" />
          </Grid>
          <Note tone="available">
            The service agreement goes to this person after the referral is accepted. Options:
            Patient, Guardian or nominee, CSO or OPG, Support coordinator.
          </Note>
        </Section>

        <Section
          n={6}
          title="Booking contact"
          aside={
            <Tick small on={sameAsSignatory} onChange={setSameAsSignatory}>
              Same as signatory
            </Tick>
          }
        >
          <Grid>
            <Choose
              label="Who books visits"
              value={book.bookWho}
              onChange={set("bookWho")}
              options={SIGNERS}
              disabled={sameAsSignatory}
            />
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
            <Text
              label="Name"
              value={book.bookName}
              onChange={set("bookName")}
              disabled={sameAsSignatory}
            />
            <Text
              label="Email"
              value={book.bookEmail}
              onChange={set("bookEmail")}
              disabled={sameAsSignatory}
              type="email"
            />
            <Text
              label="Phone"
              value={book.bookPhone}
              onChange={set("bookPhone")}
              disabled={sameAsSignatory}
              type="tel"
            />
          </Grid>
        </Section>

        <Section n={7} title="Where visits happen">
          <p className="text-caption font-semibold text-ink-700">
            Preferred locations <span className="text-over">*</span> · pick one or more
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
              <div className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-4">
                <Sub flush>Home address</Sub>
                <Tick small on={sameAddress} onChange={setSameAddress}>
                  Same as current address
                </Tick>
              </div>
              {!sameAddress && (
                <Text label="Home address" value={v("homeAddress")} onChange={set("homeAddress")} />
              )}
            </>
          )}
          {places.includes("School") && (
            <>
              <Sub>School</Sub>
              <div className="grid gap-3 @md:grid-cols-2">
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
          {places.some((p) => ["Daycare", "Day program", "Other community place"].includes(p)) && (
            <>
              <Sub>
                {places
                  .filter((p) => ["Daycare", "Day program", "Other community place"].includes(p))
                  .join(", ")}
              </Sub>
              <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
                <Text label="Place name" value={v("placeName")} onChange={set("placeName")} />
                <Text label="Address" value={v("placeAddress")} onChange={set("placeAddress")} />
                <Text
                  label="Contact person"
                  value={v("placeContact")}
                  onChange={set("placeContact")}
                />
              </div>
            </>
          )}
          <Note tone="available">Pick a place to see the details it needs.</Note>
        </Section>

        <Section n={8} title="Health and safety">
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
              label="Details"
              value={v("behavioursDetail")}
              onChange={set("behavioursDetail")}
            />
          )}
          <Question label="Any known risk to the therapist?" req value={risk} onChange={setRisk} />
          {risk === "yes" && (
            <Area label="Details" value={v("riskDetail")} onChange={set("riskDetail")} />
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
        </Section>

        <Section n={9} title="Supports requested">
          <Sub flush>
            Services <span className="text-over">*</span>
          </Sub>
          <div className="mt-2 grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
            {SERVICES.map((s) => {
              const on = ticked.includes(s.name);
              return (
                <label
                  key={s.name}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-small",
                    on
                      ? "border-accent-fill bg-accent-tint font-semibold text-ink-900"
                      : "border-border bg-surface text-ink-900 hover:bg-sunken",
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
                  <div key={t} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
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
                  Podiatry and Other aren&apos;t delivered by our therapists; admin arranges them
                  with the family.
                </Note>
              )}
            </>
          )}
          <Note tone="available">Tick a service to say how often.</Note>
          <div className="mt-4 max-w-sm">
            <Choose
              label="How soon"
              value={v("urgency")}
              onChange={set("urgency")}
              options={["Routine", "Within 2 weeks", "Urgent"]}
            />
          </div>
          <Sub>Goals, comments and files</Sub>
          <div className="grid gap-3 @md:grid-cols-2">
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
                    toast(`${big.map((x) => x.name).join(", ")} is over 5 MB`, { tone: "error" });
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
        </Section>

        {accepting && (
          <>
            <Section n={10} title="Patient portal">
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
            </Section>
            <Section n={11} title="Match a therapist">
              {riskWaits ? (
                <p className="rounded-card bg-watch-bg p-4 text-small text-ink-900">
                  <b className="text-watch">The clinical lead checks this first.</b> A risk is
                  reported, so your answers are saved as a referral. Once it&apos;s checked, accept
                  and match from there.
                </p>
              ) : (
                <MatchInForm state={state} r={soFar} value={offer} onChange={setOffer} />
              )}
            </Section>
          </>
        )}
        <footer className="sticky bottom-0 z-10 rounded-b-card border-t border-border-strong bg-surface px-5 py-3.5">
          {accepting && (
            <p className="mb-2.5 text-small text-ink-700" aria-live="polite">
              {blocked ??
                (riskWaits
                  ? "The clinical lead checks the reported risk before they can be approved."
                  : offer
                    ? `${state.therapists.find((t) => t.id === offer.therapistId)?.name ?? "The therapist"} will be asked, and can say yes or no.`
                    : "No therapist chosen yet. You can approve now and choose later.")}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {decisions}
            <span className="ml-auto flex flex-wrap gap-2">
              {onCancel && <Button onClick={onCancel}>Cancel</Button>}
              <Button loading={busy === "keep"} disabled={!!busy} onClick={() => void save("keep")}>
                {adding ? "Save for later" : "Save changes"}
              </Button>
              {accepting && (
                <Button
                  variant="primary"
                  loading={busy === "approve"}
                  disabled={!!busy || !!blocked}
                  onClick={() => void save("approve")}
                >
                  {approveLabel}
                </Button>
              )}
            </span>
          </div>
        </footer>
      </div>

      <aside className="space-y-5">
        <div className="rounded-card border border-border bg-surface p-5">
          <h2 className="text-section font-semibold text-ink-900">Checks</h2>
          <ul className="mt-3 space-y-2.5">
            {checks.map((c) => (
              <li key={c.label} className="flex items-start gap-2.5 text-small text-ink-900">
                {c.ok ? (
                  <CircleCheck
                    className="size-5 flex-none fill-healthy text-surface"
                    aria-label="Passed"
                  />
                ) : (
                  <span
                    className={cn(
                      "inline-flex size-5 flex-none items-center justify-center rounded-full",
                      c.pending
                        ? "bg-watch-dot text-surface"
                        : "border border-border-strong text-ink-500",
                    )}
                    aria-label={c.pending ? "Pending" : "Missing"}
                  >
                    <Minus className="size-3" aria-hidden="true" />
                  </span>
                )}
                {c.label}
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border pt-4">
            <label className="text-caption font-semibold text-ink-700">
              Owner
              <Select className="mt-1" value={owner} onChange={(e) => setOwner(e.target.value)}>
                {[me, ...adminsOf(state).filter((a) => a !== me)].map((a) => (
                  <option key={a} value={a}>
                    {a}
                    {a === me ? " (me)" : ""}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <p
            className={cn(
              "mt-4 rounded-card p-3 text-small font-semibold",
              missing.length ? "bg-watch-bg text-watch" : "bg-healthy-bg text-healthy",
            )}
          >
            {missing.length
              ? `${missing.length} check${missing.length === 1 ? "" : "s"} still open.${accepting ? " You can still approve." : ""}`
              : "Every check passed."}
          </p>
          {!consentSigned && (
            <Tick small on={consentSigned} onChange={setConsentSigned} className="mt-3">
              Signed consent is attached
            </Tick>
          )}
        </div>
        {aside}
      </aside>
      {done && (
        <LoginDetails
          login={done}
          onClose={() => {
            setDone(null);
            // Someone matched later stays here; otherwise their new record is the next place.
            if (offer) router.push(`/care/${done.clientId}`);
            else onSaved(editing?.id ?? newId.current);
          }}
        />
      )}
    </div>
  );
}

function Section({
  n,
  title,
  aside,
  children,
}: {
  n: number;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={`ref-s${n}`}
      className="scroll-mt-[calc(var(--topbar-h)+16px)] border-t border-border p-5 first:border-t-0"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-section font-semibold text-ink-900">
          <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent-fill text-small font-bold text-on-accent">
            {n}
          </span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const Grid = ({ children }: { children: ReactNode }) => (
  <div className="mt-4 grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">{children}</div>
);

function Sub({ children, flush }: { children: ReactNode; flush?: boolean }) {
  return (
    <p
      className={cn(
        "label-caps text-ink-700",
        !flush && "mt-5 mb-2 border-t border-dashed border-border pt-4",
      )}
    >
      {children}
    </p>
  );
}

function Label({ text, req }: { text: string; req?: boolean }) {
  return (
    <span className="text-caption font-semibold text-ink-700">
      {text}
      {req && <span className="text-over"> *</span>}
    </span>
  );
}

function Text({
  label,
  req,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled,
  suffix,
  inputMode,
}: {
  label: string;
  req?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  suffix?: string;
  inputMode?: "numeric" | "text";
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <Label text={label} req={req} />
      <span className="relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          inputMode={inputMode}
          aria-required={req}
          className={cn(inputClass, suffix && "pr-16")}
        />
        {suffix && (
          <span className="absolute top-1/2 right-3 -translate-y-1/2 text-small font-semibold text-ink-700">
            · {suffix}
          </span>
        )}
      </span>
    </label>
  );
}

function Area({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="mt-3 flex min-w-0 flex-col gap-1">
      <Label text={label} />
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className={cn(inputClass, "h-auto py-2")}
      />
    </label>
  );
}

function Choose({
  label,
  req,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  req?: boolean;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <Label text={label} req={req} />
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-label={label}
      >
        <option value="">Choose</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
    </label>
  );
}

function Pick({
  on,
  onClick,
  children,
  small,
  radio,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  small?: boolean;
  radio?: boolean;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? on : undefined}
      aria-pressed={radio ? undefined : on}
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-control border font-semibold transition-colors",
        small ? "h-8 px-3 text-caption" : "h-10 px-3.5 text-small",
        on
          ? "border-accent-fill bg-accent-tint text-accent"
          : "border-border bg-surface text-ink-900 hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}

function Tick({
  on,
  onChange,
  children,
  small,
  className,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  small?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 font-semibold",
        small
          ? "text-small text-accent"
          : cn(
              "rounded-card px-4 py-3 text-small",
              on ? "bg-healthy-bg text-healthy" : "bg-sunken text-ink-900",
            ),
        className,
      )}
    >
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-(--color-accent-fill)"
      />
      {children}
    </label>
  );
}

function Question({
  label,
  req,
  value,
  onChange,
}: {
  label: string;
  req?: boolean;
  value: YesNo;
  onChange: (v: YesNo) => void;
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-b border-border py-2.5">
      <span className="text-small font-semibold text-ink-900">
        {label}
        {req && <span className="text-over"> *</span>}
      </span>
      <div role="radiogroup" aria-label={label} className="flex gap-2">
        <Pick small radio on={value === "yes"} onClick={() => onChange("yes")}>
          Yes
        </Pick>
        <Pick small radio on={value === "no"} onClick={() => onChange("no")}>
          No
        </Pick>
      </div>
    </div>
  );
}

function Note({
  tone,
  children,
}: {
  tone: "healthy" | "available" | "watch" | "over";
  children: ReactNode;
}) {
  const look = {
    healthy: "bg-healthy-bg text-healthy",
    available: "bg-available-bg text-available",
    watch: "bg-watch-bg text-watch",
    over: "bg-over-bg text-over",
  }[tone];
  const Icon = tone === "healthy" ? CircleCheck : Info;
  return (
    <p className={cn("mt-4 flex gap-2.5 rounded-card px-4 py-3 text-small font-medium", look)}>
      <Icon className="mt-0.5 size-4 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function Saved({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-dashed border-border-strong px-4 py-3">
      <Icon className="size-4 flex-none text-accent" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-small font-semibold text-ink-900">{title}</span>
        <span className="text-caption text-ink-500">{sub}</span>
      </span>
    </div>
  );
}
