import { sectionTemplate } from "@/data/report-template";
import { sampleReport, sampleTherapyOf, type SampleReportContent } from "@/data/sample-report";
import type { AssessDto } from "./assess";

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
};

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

  const shown = sections
    .filter((s) => s.included)
    .map((s): PaperSection => {
      const t = s.custom ? null : sectionTemplate(s.key, therapy);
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
  };
}
