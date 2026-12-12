import { sampleReport, sampleTherapyOf, type SampleReportContent } from "@/data/sample-report";
import type { AssessDto } from "./assess";
import { interventionGroups, type OtFlow } from "./ot-flow";
import type { PaperSection } from "./report-paper";
import type { GoalDto, PlanFullDto, PlanSessionRow } from "./tplan";

/**
 * What the therapist writes at the review. The record has one comments field for it, so each part
 * is a headed line at the top of that text and the recommendations follow. It reads as plain notes
 * wherever the comments are shown (the plan's review history, for one).
 */
export type ReviewNotes = { reason: string; partly: string; tell: string[]; advice: string };

const REASON = "Reason for discharge: ";
const PARTLY = "Goals not fully met: ";
const TELL = "Report is for: ";
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();

export function readNotes(comments: string): ReviewNotes {
  const out: ReviewNotes = { reason: "", partly: "", tell: [], advice: "" };
  const lines = comments.split("\n");
  // Only headed lines at the very top are ours; anything after them is the therapist's own text.
  for (;;) {
    const line = lines[0] ?? "";
    if (line.startsWith(REASON) && !out.reason) out.reason = line.slice(REASON.length).trim();
    else if (line.startsWith(PARTLY) && !out.partly) out.partly = line.slice(PARTLY.length).trim();
    else if (line.startsWith(TELL) && !out.tell.length)
      out.tell = line.slice(TELL.length).split(", ").filter(Boolean);
    else break;
    lines.shift();
  }
  return { ...out, advice: lines.join("\n").replace(/^\n+/, "") };
}

export function writeNotes(n: ReviewNotes) {
  const head = [
    n.reason && REASON + n.reason,
    oneLine(n.partly) && PARTLY + oneLine(n.partly),
    n.tell.length > 0 && TELL + n.tell.join(", "),
  ].filter(Boolean);
  return [...head, ...(head.length && n.advice ? [""] : []), ...(n.advice ? [n.advice] : [])].join(
    "\n",
  );
}

export const reviewGoals = (p: PlanFullDto) =>
  p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

export type GoalOutcome = "Met" | "Partly met" | "Not met" | "Scored" | "Not scored";

/** The final score against the goal's own numbers. Arithmetic only, never a clinical judgement. */
export function goalOutcome(
  g: Pick<GoalDto, "unit" | "baseline" | "target">,
  score: number | undefined,
): GoalOutcome {
  if (score === undefined) return "Not scored";
  // Scores are out of 10, so they can't be compared with a goal in minutes or metres.
  if (g.unit !== "/10" || !g.target) return "Scored";
  if (score >= Number(g.target)) return "Met";
  return g.baseline && score > Number(g.baseline) ? "Partly met" : "Not met";
}

const came = (s: PlanSessionRow) => ["Completed", "Partially Completed"].includes(s.attendance);

/** The equipment and home changes the plan's goals called for. */
export function equipmentOf(p: PlanFullDto) {
  const kinds = [
    ...(interventionGroups.Equipment ?? []),
    ...(interventionGroups["Change the environment"] ?? []),
  ];
  return p.interventions.filter((x) => kinds.includes(x.name));
}

export const reviewName = (r: OtFlow["review"]) =>
  r.outcome === "Discharge" ? "Discharge report" : "Progress review report";

/** What the sessions add up to, for the summary card and the report. */
export function episodeFacts(p: PlanFullDto, sessions: PlanSessionRow[]) {
  const attended = sessions.filter(came);
  const last = attended.at(-1);
  return {
    attended: attended.length,
    planned: p.ot.sessions ?? sessions.length,
    missed: sessions.filter((s) => s.attendance === "No Show").length,
    recorded: sessions.filter((s) => s.recording === "Available").length,
    unsigned: attended.filter((s) => !["Signed", "Amended"].includes(s.record)).length,
    first: attended[0] ?? null,
    last: last ? { visit: last, n: sessions.indexOf(last) + 1 } : null,
  };
}

const fullDate = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat("en-AU", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso))
    : "";

export type ReviewPaper = {
  sample: SampleReportContent;
  values: Record<string, string>;
  prompting: boolean;
  sections: PaperSection[];
  /** One row per goal: goal, baseline, target, final, satisfaction, outcome. */
  results: string[][];
};

export const resultHeads = ["Goal", "Baseline", "Target", "Final", "Satisfaction", "Outcome"];

/**
 * The review laid out like the assessment report: what was decided, the sessions, the final result
 * for each goal, what the patient keeps using and what comes next. Until the review is signed it
 * shows what is still to write.
 */
export function reviewPaper(
  a: AssessDto,
  p: PlanFullDto,
  sessions: PlanSessionRow[],
  review: OtFlow["review"],
): ReviewPaper {
  const therapy = sampleTherapyOf(p.discipline);
  const base = sampleReport(therapy);
  const lower = therapy.toLowerCase();
  const first = p.participant.split(" ")[0] ?? p.participant;
  const notes = readNotes(review.comments);
  const leaving = review.outcome === "Discharge";
  const facts = episodeFacts(p, sessions);
  const goals = reviewGoals(p);
  const kind = leaving ? "discharge report" : "progress review report";

  const section = (
    key: string,
    heading: string,
    intro: string,
    body: (string | false)[],
    prompts: string[] = [],
    filled = body.some(Boolean),
  ): PaperSection => ({
    key,
    heading,
    intro: intro || null,
    body: body.filter(Boolean).join("\n"),
    prompts: !review.signed && !filled ? prompts : [],
  });

  const amount = (v: string, unit: string) =>
    v ? (unit === "/10" ? `${v} of 10` : `${v} ${unit}`.trim()) : "–";
  const score = (v: number | undefined) => (v === undefined ? "–" : `${v} of 10`);
  const results = goals.map((g, i) => {
    const r = review.rescore[g.id];
    return [
      `${i + 1}. ${g.title}`,
      amount(g.baseline, g.unit),
      amount(g.target, g.unit),
      score(r?.p),
      score(r?.s),
      goalOutcome(g, r?.p),
    ];
  });

  const kit = equipmentOf(p).map((x) => x.name);
  const sections = [
    section(
      "outcome",
      leaving ? "Reason for Discharge" : "Outcome of the Review",
      leaving
        ? "Why this course of therapy is ending."
        : "What was decided with the participant at this review.",
      [review.outcome && `Outcome: ${review.outcome}.`, notes.reason && `Reason: ${notes.reason}.`],
      ["The outcome of the review", "The reason, if therapy is ending"],
    ),
    section(
      "service",
      "Therapy Provided",
      "The sessions delivered under the treatment plan, counted from the session records.",
      [
        `${facts.attended} of ${facts.planned} planned sessions attended${p.ot.interval ? `, ${p.ot.interval.toLowerCase()}` : ""}${p.ot.minutes ? `, ${p.ot.minutes} minutes each` : ""}.`,
        facts.first &&
          facts.last &&
          `From ${fullDate(facts.first.start)} to ${fullDate(facts.last.visit.start)}.`,
        facts.missed > 0 && `Did not attend: ${facts.missed}.`,
      ].map((x) => x || false),
    ),
    section(
      "goals",
      "Goals and Final Results",
      "Each goal's starting point and target, with the score the participant gave at this review. Performance and satisfaction are scored from 1 to 10.",
      [notes.partly && `Goals not fully met: ${notes.partly}`],
      ["A final score for every goal"],
      goals.length > 0 && goals.every((g) => review.rescore[g.id]?.p !== undefined),
    ),
    section(
      "home",
      "Equipment and Home Program",
      `What ${first} continues to use and practise at home.`,
      [
        kit.length > 0 && `Equipment and home changes: ${kit.join(", ")}.`,
        p.ot.homeProgram.length > 0 && `Home program: ${p.ot.homeProgram.join(", ")}.`,
      ],
      ["Home program activities", "Equipment supplied"],
    ),
    section(
      "advice",
      leaving ? "Recommendations" : "Comments and Next Steps",
      leaving
        ? "What the treating therapist recommends from here, and when to seek a new referral."
        : "The treating therapist's comments at this review.",
      [notes.advice],
      [leaving ? "Recommendations after discharge" : "Comments from the review"],
    ),
    ...(p.ot.actions.length
      ? [
          section(
            "actions",
            "Follow-up Actions",
            "Actions recorded in the treatment plan, and who looks after each one.",
            p.ot.actions.map((x) => `• ${x.text} (${x.owner || "not assigned"})`),
          ),
        ]
      : []),
    ...(notes.tell.length
      ? [section("tell", "Who This Report Is For", "", [notes.tell.join(", ")])]
      : []),
  ];

  return {
    sample: {
      ...base,
      heading: ["Confidential information", `${therapy} ${kind}`],
      details: [
        ["Name", "Plan Reference"],
        ["Birth Date", "Report Date"],
        ["Treating Therapist", "Assessment Reference"],
        ["Sessions Attended", leaving ? "Last Session" : "Outcome"],
      ],
      intro: [
        (base.intro[0] ?? "").replace("assessment report", kind),
        `This report closes the review of the participant's ${lower} plan: the therapy they received, the result for each goal, and what happens next. Scores are the participant's own ratings; the interpretation is the treating therapist's.`,
      ],
    },
    values: {
      Name: p.participant,
      "Plan Reference": `${p.ref} v${p.version}`,
      "Birth Date": a.profile.dateOfBirth ? fullDate(a.profile.dateOfBirth) : "",
      "Report Date": fullDate(review.signed?.at ?? new Date().toISOString()),
      "Treating Therapist": p.clinician,
      "Assessment Reference": a.ref,
      "Sessions Attended": `${facts.attended} of ${facts.planned}`,
      "Last Session": facts.last ? fullDate(facts.last.visit.start) : "",
      Outcome: review.outcome,
    },
    prompting: sections.some((s) => s.prompts.length > 0),
    sections,
    results,
  };
}
