import { sectionTemplate } from "@/data/report-template";
import { sampleReport, sampleTherapyOf, type SampleReportContent } from "@/data/sample-report";
import type { AssessDto } from "./assess";
import { practitioner, type Discipline } from "./catalogue";
import { usesItems } from "./ot-flow";

/**
 * The assessment report laid out as the sample report, worked out once for the page and the PDF:
 * the header and details table filled from the record, then each included section with its
 * standing paragraph, what the therapist wrote, and (until it is signed) the prompts for empty ones.
 */
export type PaperSection = {
  key: string;
  heading: string;
  /** The standing italic paragraph; none for sections the therapist added. */
  intro: string | null;
  /** What the therapist wrote (or the record filled in). */
  body: string;
  /** Shown in red while the section is empty and the report isn't signed. */
  prompts: readonly string[];
};

export type ReportPaper = {
  sample: SampleReportContent;
  /** Value for each label of the details table. */
  values: Record<string, string>;
  /** Show the red note: some section still shows its prompts. */
  prompting: boolean;
  sections: PaperSection[];
  /** The numbered layout for reports built from measured results. */
  clinical?: ClinicalPaper;
};

export type ClinicalPaper = {
  organisation: readonly string[];
  title: string;
  /** Four cells a row: label, value, label, value. */
  details: readonly (readonly [string, string, string, string])[];
  signature: { name: string; role: string; body: string; number: string; signed: string };
  footnote: string;
};

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));

function clinicalPaper(a: AssessDto, sample: SampleReportContent): ClinicalPaper {
  const p = a.profile;
  const assessed = a.visits[0]?.date ?? a.startedAt ?? a.createdAt;
  const role = practitioner[a.discipline as Discipline] ?? "Therapist";
  const visit = a.ot?.visitType || (a.mode === "Home" ? "Home visit" : a.mode);
  return {
    organisation: [
      "Medisense Allied Health",
      sample.address.slice(0, 2).join(", "),
      [sample.address[2], sample.website.href.replace(/^https?:\/\//, "")]
        .filter(Boolean)
        .join(" · "),
    ],
    title: `${a.discipline} assessment report`,
    details: [
      ["Name", a.participant, "MRN", a.participantId],
      [
        "Date of birth",
        p.dateOfBirth
          ? `${shortDate(p.dateOfBirth).replace(/^\w+,? /, "")}${p.age !== null ? ` (${p.age} years)` : ""}`
          : "",
        "Program",
        p.program,
      ],
      [
        "Assessment date",
        shortDate(assessed),
        "Setting",
        [visit, p.suburb].filter(Boolean).join(" · "),
      ],
      [
        "Assessment",
        `${a.purpose} · ${a.ref}`,
        "Report date",
        shortDate(a.signed?.at ?? new Date().toISOString()),
      ],
    ],
    signature: {
      name: a.signed?.by ?? a.clinician,
      role,
      body: a.registration?.body || "Ahpra",
      number: (a.signed ? a.signed.registration : a.registration?.number) || "Not recorded",
      signed: a.signed ? shortDate(a.signed.at) : "Not signed yet",
    },
    footnote:
      "This report contains confidential health information. Share only with the people named in the consent above.",
  };
}

type Section = { key: string; heading: string; body: string; included: boolean; custom?: boolean };

const fullDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));

/** "26 years 3 months" from the date of birth, falling back to the stored age in years. */
function chronologicalAge(dob: string | null, age: number | null, on: Date) {
  if (dob) {
    const b = new Date(dob);
    let months = (on.getFullYear() - b.getFullYear()) * 12 + (on.getMonth() - b.getMonth());
    if (on.getDate() < b.getDate()) months -= 1;
    const y = Math.floor(months / 12);
    const m = months % 12;
    return `${y} ${y === 1 ? "year" : "years"} ${m} ${m === 1 ? "month" : "months"}`;
  }
  return age !== null ? `${age} years` : "";
}

/**
 * @param sections every report section, in order (left-out ones are skipped here)
 * @param tables which sections have a table drawn under them, so they don't count as empty
 */
export function reportPaper(a: AssessDto, sections: Section[], tables: Set<string>): ReportPaper {
  const therapy = sampleTherapyOf(a.discipline);
  const sample = sampleReport(therapy);
  const reportOn = a.signed ? new Date(a.signed.at) : new Date();
  const tested = [...new Set(a.visits.map((v) => fullDate(v.date)))];
  if (!tested.length && a.startedAt) tested.push(fullDate(a.startedAt));

  const clinical = a.ot && usesItems(a.ot) ? clinicalPaper(a, sample) : undefined;
  const shown = sections
    .filter((s) => s.included)
    // Only filled sections print; a required one stays on the draft until it is written.
    .filter(
      (s) =>
        !clinical ||
        s.body.trim() ||
        tables.has(s.key) ||
        (!a.signed && s.key === "interpretation"),
    )
    .map((s): PaperSection => {
      const t = s.custom || clinical ? null : sectionTemplate(s.key, therapy);
      const empty = !s.body.trim() && !tables.has(s.key);
      return {
        key: s.key,
        heading: s.heading,
        intro: t?.intro ?? null,
        body: s.body.trim(),
        prompts: empty && t && !a.signed ? t.prompts : [],
      };
    });

  return {
    sample,
    values: {
      Name: a.participant,
      "Birth Date": a.profile.dateOfBirth ? fullDate(a.profile.dateOfBirth) : "",
      "Chronological Age": chronologicalAge(a.profile.dateOfBirth, a.profile.age, reportOn),
      "Report Date": fullDate(reportOn.toISOString()),
      "Testing Date(s)": tested.join(", "),
    },
    prompting: shown.some((s) => s.prompts.length > 0),
    sections: shown,
    clinical,
  };
}
