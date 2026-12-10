import { sampleReport, sampleTherapyOf, type SampleReportContent } from "@/data/sample-report";
import { gasLevels, intervals, sessionDates, type IntervalName } from "./ot-flow";
import type { PaperSection } from "./report-paper";
import type { PlanFullDto } from "./tplan";

/**
 * The treatment plan laid out like the assessment report (the sample report's paper layout),
 * worked out once for the page and the PDF: the header and details table, the standing
 * paragraphs, then each section with what the therapist set and, until it is signed, the prompts
 * for what is still empty.
 */
export type PlanGoalRow = {
  n: number;
  title: string;
  description: string;
  change: string;
  timeframe: string;
  levels: { level: string; text: string }[];
  interventions: string[];
};

export type PlanPaper = {
  sample: SampleReportContent;
  values: Record<string, string>;
  prompting: boolean;
  sections: PaperSection[];
  goals: PlanGoalRow[];
};

const fullDate = (ymd: string) =>
  ymd
    ? new Intl.DateTimeFormat("en-AU", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      }).format(new Date(ymd.length === 10 ? `${ymd}T00:00:00+10:00` : ymd))
    : "";

const short = (ymd: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Australia/Brisbane",
  }).format(new Date(`${ymd}T00:00:00+10:00`));

const level = (v: number) => (v > 0 ? `+${v}` : String(v));

export function planPaper(p: PlanFullDto, dateOfBirth: string | null): PlanPaper {
  const therapy = sampleTherapyOf(p.discipline);
  const base = sampleReport(therapy);
  const lower = therapy.toLowerCase();
  const draft = !p.signed;
  const first = p.participant.split(" ")[0] ?? p.participant;
  const live = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const every = intervals[p.ot.interval as IntervalName] ?? 7;
  const dates = p.startDate && p.ot.sessions ? sessionDates(p.startDate, p.ot.sessions, every) : [];
  const last = dates.at(-1);
  const review = p.reviewDate || (last ? (sessionDates(last, 2, 7)[1] ?? "") : "");

  const sample: SampleReportContent = {
    ...base,
    heading: ["Confidential information", `${therapy} treatment plan`],
    details: [
      ["Name", "Plan Reference"],
      ["Birth Date", "Plan Date"],
      ["Treating Therapist", "First Session"],
      ["Plan Status", "Review Date"],
    ],
    intro: [
      (base.intro[0] ?? "").replace("assessment report", "treatment plan"),
      `This plan sets out the ${lower} agreed with the participant after their assessment: the goals they are working towards, the sessions recommended to reach them, and how progress will be measured. It is reviewed with the participant at the review date, or sooner if their needs change.`,
    ],
  };

  const goals: PlanGoalRow[] = live.map((g, i) => ({
    n: i + 1,
    title: g.title,
    description: g.description,
    change:
      g.baseline || g.target
        ? `${g.baseline || "–"}${g.unit} now, aiming for ${g.target || "–"}${g.unit}`
        : "",
    timeframe: g.timeframe,
    levels: [...gasLevels]
      .reverse()
      .filter((v) => g.gas[String(v) as keyof typeof g.gas])
      .map((v) => ({ level: level(v), text: g.gas[String(v) as keyof typeof g.gas] })),
    interventions: p.interventions.filter((x) => x.goalIds.includes(g.id)).map((x) => x.name),
  }));

  const sessionsBody = p.ot.sessions
    ? [
        `${p.ot.sessions} session${p.ot.sessions === 1 ? "" : "s"}${p.ot.interval ? `, ${p.ot.interval.toLowerCase()}` : ""}${p.ot.minutes ? `, ${p.ot.minutes} minutes each` : ""}.`,
        p.ot.deliveredBy.length ? `Delivered by: ${p.ot.deliveredBy.join(", ")}.` : "",
        dates.length ? `Planned dates: ${dates.map(short).join(" · ")}.` : "",
        review ? `Review: ${fullDate(review)}.` : "",
        p.booked ? `${p.booked} booked so far.` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const actions = p.ot.actions.map((x) => `${x.text} (${x.owner || "not assigned"})`);
  const actionsBody = [
    actions.length ? `Actions:\n${actions.map((x) => `• ${x}`).join("\n")}` : "",
    p.ot.homeProgram.length ? `Home program: ${p.ot.homeProgram.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const agreed = [
    p.informed === "Agreed"
      ? `${first} agreed to this plan, its goals and the number of sessions.`
      : "",
    p.precautions && p.riskAcknowledged
      ? `The precautions were considered in this plan: ${p.precautions}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const section = (
    key: string,
    heading: string,
    intro: string,
    body: string,
    prompts: string[],
    filled = Boolean(body.trim()),
  ): PaperSection => ({
    key,
    heading,
    intro: intro || null,
    body: body.trim(),
    prompts: draft && !filled ? prompts : [],
  });

  const sections: PaperSection[] = [
    section(
      "reason",
      "Reason for the Plan",
      "Why therapy is recommended, drawn from the clinical interpretation in the assessment report.",
      p.rationale,
      ["The main concern found at the assessment", "Why therapy is recommended now"],
    ),
    section(
      "goals",
      "Goals",
      "Each goal was set with the participant. The goal attainment levels describe what each result looks like, from -2 (worse than at the assessment) to +2 (much better than expected); 0 is the expected outcome.",
      "",
      ["At least one goal agreed with the participant", "Its baseline and target"],
      goals.length > 0,
    ),
    section(
      "sessions",
      "Recommended Sessions",
      "The sessions recommended to work towards these goals. They are booked once the plan is signed.",
      sessionsBody,
      ["Number of sessions", "How often, and how long each runs", "The first session date"],
    ),
    section(
      "actions",
      "Actions and Home Program",
      "What happens between sessions, and who does it.",
      actionsBody,
      ["Actions for the participant, family or other services", "Home program activities"],
    ),
    ...(p.ot.notes.trim() ? [section("notes", "Notes", "", p.ot.notes, [])] : []),
    section(
      "agreement",
      "Agreement",
      "The plan was discussed with the participant, who agreed to it before it was signed.",
      agreed,
      ["Record that the participant agrees to the plan"],
    ),
  ];

  return {
    sample,
    values: {
      Name: p.participant,
      "Plan Reference": `${p.ref} v${p.version}`,
      "Birth Date": dateOfBirth ? fullDate(dateOfBirth) : "",
      "Plan Date": fullDate(p.signed?.at ?? new Date().toISOString()),
      "Treating Therapist": p.clinician,
      "First Session": fullDate(p.startDate),
      "Plan Status": p.state,
      "Review Date": fullDate(review),
    },
    prompting: sections.some((s) => s.prompts.length > 0),
    sections,
    goals,
  };
}
